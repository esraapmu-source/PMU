import { and, eq, gte, lte, or } from "drizzle-orm";
import { DEFAULT_SITE } from "../../shared/site";
import { generateSlots, slotKey } from "../../shared/slots";
import { withDb, withPg } from "../db/client";
import {
	appointments,
	availabilityRules,
	blockedDates,
	services,
} from "../db/schema";
import { publicRef, randomToken, sha256Hex } from "../crypto/tokens";
import { enqueueNotification } from "../notify/outbox";

const STUDIO_LOCATION = {
	cityEn: "Tanta",
	cityAr: "طنطا",
	labelEn: `Esraa PMU Studio — Let's Glow, ${DEFAULT_SITE.location.addressEn}`,
	labelAr: `استوديو إسراء — Let's Glow، ${DEFAULT_SITE.location.addressAr}`,
};

export async function listBookableServices(databaseUrl: string) {
	return withDb(databaseUrl, (db) =>
		db
		.select({
			id: services.id,
			slug: services.slug,
			nameAr: services.nameAr,
			nameEn: services.nameEn,
			currentPricePiasters: services.currentPricePiasters,
			durationMinutes: services.durationMinutes,
			bookingEnabled: services.bookingEnabled,
			includedSessionCount: services.includedSessionCount,
		})
		.from(services)
		.where(and(eq(services.bookingEnabled, true), eq(services.isActive, true))),
	);
}

export async function availableSlots(input: {
	databaseUrl: string;
	serviceId: string;
	dateIso: string;
}): Promise<{ startsAt: string; endsAt: string }[]> {
	return withDb(input.databaseUrl, async (db) => {
	const [service] = await db
		.select()
		.from(services)
		.where(eq(services.id, input.serviceId))
		.limit(1);
	if (!service?.bookingEnabled || !service.durationMinutes) return [];

	const rules = await db.select().from(availabilityRules);
	const day = input.dateIso;
	const blockedDays = await db.select().from(blockedDates);
	if (blockedDays.some((row) => row.startsOn <= day && row.endsOn >= day)) {
		return [];
	}

	const dayStart = new Date(`${day}T00:00:00.000Z`);
	const dayEnd = new Date(`${day}T23:59:59.000Z`);
	const busyRows = await db
		.select()
		.from(appointments)
		.where(
			and(
				gte(appointments.startsAt, dayStart),
				lte(appointments.startsAt, dayEnd),
				or(
					eq(appointments.status, "pending_approval"),
					eq(appointments.status, "confirmed"),
				),
			),
		);

	const slots = generateSlots({
		dateIso: day,
		timezoneOffsetMinutes: 120,
		durationMinutes: service.durationMinutes,
		bufferBeforeMinutes: service.bufferBeforeMinutes,
		bufferAfterMinutes: service.bufferAfterMinutes,
		stepMinutes: 30,
		rules: rules.map((rule) => ({
			weekday: rule.weekday,
			startLocal: String(rule.startLocal).slice(0, 5),
			endLocal: String(rule.endLocal).slice(0, 5),
			isActive: rule.isActive,
		})),
		blocked: busyRows.map((row) => ({ startsAt: row.startsAt, endsAt: row.endsAt })),
	});

	return slots.map((startsAt) => ({
		startsAt: startsAt.toISOString(),
		endsAt: new Date(startsAt.getTime() + service.durationMinutes! * 60_000).toISOString(),
	}));
	});
}

export type CreateBookingInput = {
	databaseUrl: string;
	serviceId: string;
	startsAt: string;
	name: string;
	phone: string;
	email?: string;
	locale: "ar" | "en";
	consentTreatment: boolean;
	consentPolicy: boolean;
	idempotencyKey: string;
	ip?: string;
};

export async function createBooking(input: CreateBookingInput): Promise<{
	publicRef: string;
	manageToken: string;
	appointmentId: string;
	replay: boolean;
}> {
	if (!input.consentTreatment || !input.consentPolicy) {
		throw Object.assign(new Error("consent_required"), { code: "consent_required" });
	}

	return withPg(input.databaseUrl, async (client) => {
	try {
		await client.query("BEGIN");
		const existing = await client.query(
			`select a.id, a.public_ref
			 from idempotency_keys i
			 join appointments a on a.idempotency_key = i.key
			 where i.key = $1
			 limit 1`,
			[input.idempotencyKey],
		);
		if (existing.rows[0]) {
			await client.query("COMMIT");
			return {
				publicRef: existing.rows[0].public_ref as string,
				manageToken: "",
				appointmentId: existing.rows[0].id as string,
				replay: true,
			};
		}

		const recent = await client.query(
			`select count(*)::int as n from appointments a
			 join customers c on c.id = a.customer_id
			 where c.phone = $1 and a.created_at > now() - interval '15 minutes'`,
			[input.phone],
		);
		if ((recent.rows[0]?.n as number) >= 3) {
			throw Object.assign(new Error("rate_limited"), { code: "rate_limited" });
		}

		const serviceRes = await client.query(
			`select * from services where id = $1 and booking_enabled = true for update`,
			[input.serviceId],
		);
		const service = serviceRes.rows[0] as
			| {
					id: string;
					duration_minutes: number | null;
					current_price_piasters: number;
			  }
			| undefined;
		if (!service?.duration_minutes) {
			throw Object.assign(new Error("service_not_bookable"), {
				code: "service_not_bookable",
			});
		}

		const startsAt = new Date(input.startsAt);
		const endsAt = new Date(startsAt.getTime() + service.duration_minutes * 60_000);
		const key = slotKey(startsAt);

		const busy = await client.query(
			`select id from appointments
			 where status in ('pending_approval', 'confirmed')
			 and tstzrange(starts_at, ends_at, '[)') && tstzrange($1::timestamptz, $2::timestamptz, '[)')
			 for update`,
			[startsAt.toISOString(), endsAt.toISOString()],
		);
		if (busy.rows.length > 0) {
			throw Object.assign(new Error("slot_taken"), { code: "slot_taken" });
		}

		const found = await client.query(`select id from customers where phone = $1 limit 1`, [
			input.phone,
		]);
		let customerId = found.rows[0]?.id as string | undefined;
		if (!customerId) {
			const insertedCustomer = await client.query(
				`insert into customers (display_name, phone, email, locale, acquisition_source)
				 values ($1, $2, $3, $4, 'booking')
				 returning id`,
				[input.name, input.phone, input.email ?? null, input.locale],
			);
			customerId = insertedCustomer.rows[0].id as string;
		} else {
			await client.query(
				`update customers set display_name = $2, email = coalesce($3, email), updated_at = now() where id = $1`,
				[customerId, input.name, input.email ?? null],
			);
		}

		const ref = publicRef();
		const token = randomToken();
		const tokenHash = await sha256Hex(token);

		const inserted = await client.query(
			`insert into appointments (
				customer_id, service_id, starts_at, ends_at, status,
				unit_price_piasters, public_ref, slot_key, source, idempotency_key
			) values ($1,$2,$3,$4,'pending_approval',$5,$6,$7,'guest',$8)
			 returning id`,
			[
				customerId,
				service.id,
				startsAt.toISOString(),
				endsAt.toISOString(),
				service.current_price_piasters,
				ref,
				key,
				input.idempotencyKey,
			],
		);
		const appointmentId = inserted.rows[0].id as string;
		await client.query(
			`insert into booking_access_tokens (appointment_id, token_hash, expires_at)
			 values ($1, $2, now() + interval '30 days')`,
			[appointmentId, tokenHash],
		);
		await client.query(
			`insert into consent_forms (customer_id, purpose, signed_at, payload)
			 values ($1, 'treatment', now(), $2::jsonb)`,
			[customerId, JSON.stringify({ policy: true, ip: input.ip ?? null })],
		);
		await client.query(
			`insert into idempotency_keys (key, method, path, request_hash, response_status, response_body)
			 values ($1, 'POST', '/api/public/booking', $2, 201, $3::jsonb)`,
			[
				input.idempotencyKey,
				await sha256Hex(JSON.stringify({ serviceId: input.serviceId, startsAt: input.startsAt })),
				JSON.stringify({ publicRef: ref, appointmentId }),
			],
		);
		await client.query("COMMIT");
		await enqueueNotification(input.databaseUrl, {
			kind: "booking_created",
			channel: "email",
			idempotencyKey: `booking:${appointmentId}:created`,
			payload: { appointmentId, publicRef: ref, email: input.email ?? null },
		});
		return { publicRef: ref, manageToken: token, appointmentId, replay: false };
	} catch (error) {
		try {
			await client.query("ROLLBACK");
		} catch {
			/* already closed */
		}
		throw error;
	}
	});
}

function digitsOnly(value: string) {
	return value.replace(/\D/g, "");
}

export type PublicAppointmentView = {
	publicRef: string;
	status: string;
	startsAt: string;
	endsAt: string;
	serviceNameAr: string;
	serviceNameEn: string;
	customerName: string;
	location: { cityEn: string; cityAr: string; labelEn: string; labelAr: string };
};

export async function lookupBooking(input: {
	databaseUrl: string;
	publicRef: string;
	phone: string;
}): Promise<PublicAppointmentView | null> {
	return withPg(input.databaseUrl, async (client) => {
		const ref = input.publicRef.trim();
		const phoneDigits = digitsOnly(input.phone);
		if (!ref || phoneDigits.length < 8) return null;
		const result = await client.query(
			`select a.public_ref as "publicRef", a.status, a.starts_at as "startsAt", a.ends_at as "endsAt",
				s.name_ar as "serviceNameAr", s.name_en as "serviceNameEn",
				c.display_name as "customerName", c.phone
			 from appointments a
			 join services s on s.id = a.service_id
			 join customers c on c.id = a.customer_id
			 where lower(a.public_ref) = lower($1)
			 limit 1`,
			[ref],
		);
		const row = result.rows[0] as
			| (PublicAppointmentView & { phone: string | null })
			| undefined;
		if (!row?.phone) return null;
		const stored = digitsOnly(row.phone);
		if (!stored.endsWith(phoneDigits.slice(-9)) && stored !== phoneDigits) return null;
		return {
			publicRef: row.publicRef,
			status: row.status,
			startsAt: new Date(row.startsAt).toISOString(),
			endsAt: new Date(row.endsAt).toISOString(),
			serviceNameAr: row.serviceNameAr,
			serviceNameEn: row.serviceNameEn,
			customerName: row.customerName,
			location: STUDIO_LOCATION,
		};
	});
}

export async function bookingStatusByToken(input: {
	databaseUrl: string;
	rawToken: string;
}): Promise<PublicAppointmentView | null> {
	return withPg(input.databaseUrl, async (client) => {
		const hash = await sha256Hex(input.rawToken);
		const result = await client.query(
			`select a.public_ref as "publicRef", a.status, a.starts_at as "startsAt", a.ends_at as "endsAt",
				s.name_ar as "serviceNameAr", s.name_en as "serviceNameEn",
				c.display_name as "customerName"
			 from booking_access_tokens t
			 join appointments a on a.id = t.appointment_id
			 join services s on s.id = a.service_id
			 join customers c on c.id = a.customer_id
			 where t.token_hash = $1 and t.revoked_at is null and t.expires_at > now()
			 limit 1`,
			[hash],
		);
		const row = result.rows[0] as PublicAppointmentView | undefined;
		if (!row) return null;
		return {
			...row,
			startsAt: new Date(row.startsAt).toISOString(),
			endsAt: new Date(row.endsAt).toISOString(),
			location: STUDIO_LOCATION,
		};
	});
}

export async function mutateBooking(input: {
	databaseUrl: string;
	rawToken: string;
	action: "cancel" | "reschedule";
	startsAt?: string;
}): Promise<{ ok: true; status: string }> {
	return withPg(input.databaseUrl, async (client) => {
	try {
		await client.query("BEGIN");
		const hash = await sha256Hex(input.rawToken);
		const tokenRow = await client.query(
			`select t.id, t.appointment_id, t.expires_at, t.revoked_at, a.status, a.service_id
			 from booking_access_tokens t
			 join appointments a on a.id = t.appointment_id
			 where t.token_hash = $1
			 limit 1`,
			[hash],
		);
		const row = tokenRow.rows[0];
		if (!row || row.revoked_at || new Date(row.expires_at as string) < new Date()) {
			throw Object.assign(new Error("token_invalid"), { code: "token_invalid" });
		}
		if (input.action === "cancel") {
			await client.query(
				`update appointments set status = 'cancelled', updated_at = now() where id = $1`,
				[row.appointment_id],
			);
			await client.query(`update booking_access_tokens set revoked_at = now() where id = $1`, [
				row.id,
			]);
			await client.query("COMMIT");
			await enqueueNotification(input.databaseUrl, {
				kind: "booking_cancelled",
				channel: "email",
				idempotencyKey: `booking:${row.appointment_id}:cancelled`,
				payload: { appointmentId: row.appointment_id },
			});
			return { ok: true, status: "cancelled" };
		}
		if (!input.startsAt) {
			throw Object.assign(new Error("starts_required"), { code: "starts_required" });
		}
		const serviceRes = await client.query(`select duration_minutes from services where id = $1`, [
			row.service_id,
		]);
		const duration = serviceRes.rows[0]?.duration_minutes as number | undefined;
		if (!duration) {
			throw Object.assign(new Error("service_not_bookable"), { code: "service_not_bookable" });
		}
		const startsAt = new Date(input.startsAt);
		const endsAt = new Date(startsAt.getTime() + duration * 60_000);
		const busy = await client.query(
			`select id from appointments
			 where id <> $1 and status in ('pending_approval', 'confirmed')
			 and tstzrange(starts_at, ends_at, '[)') && tstzrange($2::timestamptz, $3::timestamptz, '[)')`,
			[row.appointment_id, startsAt.toISOString(), endsAt.toISOString()],
		);
		if (busy.rows.length > 0) {
			throw Object.assign(new Error("slot_taken"), { code: "slot_taken" });
		}
		const prev = await client.query(`select starts_at, notes from appointments where id = $1`, [
			row.appointment_id,
		]);
		const previousStarts = prev.rows[0]?.starts_at
			? new Date(prev.rows[0].starts_at as string).toISOString()
			: "";
		const prevNotes = String(prev.rows[0]?.notes ?? "");
		const marker = `RESCHEDULE_REQUEST|from:${previousStarts}|to:${startsAt.toISOString()}`;
		const nextNotes = prevNotes.includes("RESCHEDULE_REQUEST")
			? prevNotes.replace(/RESCHEDULE_REQUEST\|[^\n]*/g, marker)
			: `${marker}\n${prevNotes}`.trim();
		await client.query(
			`update appointments
			 set starts_at = $2, ends_at = $3, slot_key = $4, status = 'pending_approval', notes = $5, updated_at = now()
			 where id = $1`,
			[
				row.appointment_id,
				startsAt.toISOString(),
				endsAt.toISOString(),
				slotKey(startsAt),
				nextNotes,
			],
		);
		await client.query("COMMIT");
		return { ok: true, status: "pending_approval" };
	} catch (error) {
		try {
			await client.query("ROLLBACK");
		} catch {
			/* ignore */
		}
		throw error;
	}
	});
}

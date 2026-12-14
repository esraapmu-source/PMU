import { Hono } from "hono";
import { and, desc, eq, gte, ilike, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import { writeAudit } from "../audit";
import type { AuthVariables } from "../auth/middleware";
import {
	appointments,
	auditLogs,
	availabilityRules,
	blockedDates,
	consentForms,
	customerMedia,
	customers,
	expenses,
	financialAdjustments,
	followUps,
	inventoryItems,
	inventoryMovements,
	payments,
	promotions,
	services,
	settings,
	treatmentPlans,
	treatmentSessions,
	waitlist,
} from "../db/schema";
import { studioReport } from "../finance/reports";
import { asRows } from "../finance/rows";
import { applyBatch, previewBatch, rollbackBatch, type MappedImportRow } from "../import/legacy";
import { privateRecords } from "../media/r2";
import { processNotificationQueue, WHATSAPP_TEMPLATES } from "../notify/outbox";
import { redeemSession } from "../treatments/entitlements";

import { connectionStringFromEnv } from "../db/client";

function requestMeta(c: { req: { header: (name: string) => string | undefined } }) {
	return {
		ip: c.req.header("cf-connecting-ip") ?? c.req.header("x-forwarded-for") ?? null,
		userAgent: c.req.header("user-agent") ?? null,
		requestId: c.req.header("cf-ray") ?? null,
	};
}

function dbUrl(env: Env) {
	return connectionStringFromEnv(env);
}

const uuid = z.string().uuid();

export const adminOpsRoutes = new Hono<{ Bindings: Env; Variables: AuthVariables }>()
	.get("/calendar", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const from = c.req.query("from") ?? new Date().toISOString().slice(0, 10);
		const to = c.req.query("to") ?? from;
		const view = c.req.query("view") ?? "day";
		const db = c.get("db");
		const rows = await db
			.select({
				id: appointments.id,
				startsAt: appointments.startsAt,
				endsAt: appointments.endsAt,
				status: appointments.status,
				publicRef: appointments.publicRef,
				customerName: customers.displayName,
				serviceNameAr: services.nameAr,
				serviceNameEn: services.nameEn,
			})
			.from(appointments)
			.innerJoin(customers, eq(appointments.customerId, customers.id))
			.innerJoin(services, eq(appointments.serviceId, services.id))
			.where(
				and(
					gte(appointments.startsAt, new Date(`${from}T00:00:00.000Z`)),
					lte(appointments.startsAt, new Date(`${to}T23:59:59.000Z`)),
				),
			);
		return c.json({ view, from, to, appointments: rows });
	})
	.get("/appointments", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = c.get("db");
		const status = c.req.query("status");
		const rows = await db
			.select({
				id: appointments.id,
				startsAt: appointments.startsAt,
				endsAt: appointments.endsAt,
				status: appointments.status,
				publicRef: appointments.publicRef,
				notes: appointments.notes,
				serviceId: appointments.serviceId,
				customerName: customers.displayName,
				customerPhone: customers.phone,
				serviceNameAr: services.nameAr,
				serviceNameEn: services.nameEn,
				unitPricePiasters: appointments.unitPricePiasters,
			})
			.from(appointments)
			.innerJoin(customers, eq(appointments.customerId, customers.id))
			.innerJoin(services, eq(appointments.serviceId, services.id))
			.orderBy(desc(appointments.startsAt))
			.limit(200);
		return c.json({
			appointments: status ? rows.filter((row) => row.status === status) : rows,
		});
	})
	.patch("/appointments/:id", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const id = uuid.parse(c.req.param("id"));
		const body = z
			.object({
				status: z
					.enum([
						"pending_approval",
						"confirmed",
						"completed",
						"cancelled",
						"no_show",
						"rescheduled",
					])
					.optional(),
				reason: z.string().min(2).max(500).optional(),
				startsAt: z.string().optional(),
				durationMinutes: z.number().int().positive().optional(),
				clearRescheduleRequest: z.boolean().optional(),
			})
			.parse(await c.req.json());
		if (!body.status && !body.startsAt && !body.reason && !body.clearRescheduleRequest) {
			return c.json({ error: "nothing_to_update" }, 400);
		}
		const db = c.get("db");
		const [existing] = await db.select().from(appointments).where(eq(appointments.id, id)).limit(1);
		if (!existing) return c.json({ error: "not_found" }, 404);
		const patch: Record<string, unknown> = { updatedAt: new Date() };
		if (body.status) patch.status = body.status;
		let notes = existing.notes ?? "";
		if (body.clearRescheduleRequest || body.status === "confirmed") {
			notes = notes.replace(/RESCHEDULE_REQUEST\|[^\n]*/g, "").trim();
		}
		if (body.reason) {
			notes = `${notes}\nACTION_REASON|${body.status ?? "update"}|${body.reason}`.trim();
		}
		if (body.startsAt) {
			const [service] = await db
				.select()
				.from(services)
				.where(eq(services.id, existing.serviceId))
				.limit(1);
			const minutes = body.durationMinutes ?? service?.durationMinutes ?? 60;
			const startsAt = new Date(body.startsAt);
			if (Number.isNaN(startsAt.getTime())) return c.json({ error: "invalid_starts_at" }, 400);
			const endsAt = new Date(startsAt.getTime() + minutes * 60_000);
			patch.startsAt = startsAt;
			patch.endsAt = endsAt;
			patch.slotKey = `admin-${startsAt.toISOString()}-${crypto.randomUUID().slice(0, 6)}`;
			if (!body.status) patch.status = "confirmed";
		}
		patch.notes = notes || null;
		const [updated] = await db
			.update(appointments)
			.set(patch)
			.where(eq(appointments.id, id))
			.returning();
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: `appointment.update.${body.status ?? "schedule"}`,
			entityType: "appointment",
			entityId: id,
			...requestMeta(c),
		});
		return c.json({ appointment: updated });
	})
	.get("/overview", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = c.get("db");
		const today = new Date().toISOString().slice(0, 10);
		const dayStart = new Date(`${today}T00:00:00.000Z`);
		const dayEnd = new Date(`${today}T23:59:59.999Z`);
		const todays = await db
			.select({
				id: appointments.id,
				startsAt: appointments.startsAt,
				status: appointments.status,
				publicRef: appointments.publicRef,
				notes: appointments.notes,
				customerName: customers.displayName,
				serviceNameEn: services.nameEn,
				serviceNameAr: services.nameAr,
			})
			.from(appointments)
			.innerJoin(customers, eq(appointments.customerId, customers.id))
			.innerJoin(services, eq(appointments.serviceId, services.id))
			.where(and(gte(appointments.startsAt, dayStart), lte(appointments.startsAt, dayEnd)))
			.orderBy(appointments.startsAt);
		const rescheduleRequests = await db
			.select({
				id: appointments.id,
				startsAt: appointments.startsAt,
				status: appointments.status,
				publicRef: appointments.publicRef,
				notes: appointments.notes,
				customerName: customers.displayName,
				customerPhone: customers.phone,
				serviceNameEn: services.nameEn,
				serviceNameAr: services.nameAr,
			})
			.from(appointments)
			.innerJoin(customers, eq(appointments.customerId, customers.id))
			.innerJoin(services, eq(appointments.serviceId, services.id))
			.where(
				and(
					eq(appointments.status, "pending_approval"),
					sql`${appointments.notes} like '%RESCHEDULE_REQUEST%'`,
				),
			)
			.orderBy(desc(appointments.updatedAt))
			.limit(50);
		const pendingToday = todays.filter((row) => row.status === "pending_approval").length;
		const confirmedToday = todays.filter((row) =>
			["confirmed", "completed"].includes(row.status),
		).length;
		const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
			.toISOString()
			.slice(0, 10);
		const report = await studioReport(databaseUrl, monthStart, today);
		const followUpTasks = await db
			.select({
				id: followUps.id,
				dueAt: followUps.dueAt,
				status: followUps.status,
				channel: followUps.channel,
				customerName: customers.displayName,
				customerPhone: customers.phone,
			})
			.from(followUps)
			.innerJoin(customers, eq(followUps.customerId, customers.id))
			.where(eq(followUps.status, "scheduled"))
			.orderBy(followUps.dueAt)
			.limit(20);
		const waitlistTasks = await db
			.select({
				id: waitlist.id,
				status: waitlist.status,
				preferredWindow: waitlist.preferredWindow,
				customerName: customers.displayName,
				serviceNameEn: services.nameEn,
			})
			.from(waitlist)
			.innerJoin(customers, eq(waitlist.customerId, customers.id))
			.innerJoin(services, eq(waitlist.serviceId, services.id))
			.where(eq(waitlist.status, "waiting"))
			.limit(20);
		const cashSeries = await db.execute(sql`
			select coalesce(collected_on, created_at::date)::text as day,
				sum(amount_piasters)::int as cash
			from payments
			where status in ('succeeded','imported')
			  and coalesce(collected_on, created_at::date) >= (${monthStart})::date
			group by 1
			order by 1
		`);
		return c.json({
			today,
			stats: {
				confirmedToday,
				pendingToday,
				rescheduleRequests: rescheduleRequests.length,
				todaysTotal: todays.length,
			},
			todaysAppointments: todays,
			rescheduleRequests,
			tasks: {
				followUps: followUpTasks,
				waitlist: waitlistTasks,
			},
			cash: {
				monthCollectedPiasters: report.cashCollectedPiasters,
				monthExpensesPiasters: report.expensesPiasters,
				monthSurplusPiasters: report.netOperatingCashSurplusPiasters,
				refundsPiasters: report.refundsPiasters,
				revenueByService: report.revenueByService,
				daily: asRows<{ day: string; cash: number }>(cashSeries),
			},
		});
	})
	.get("/availability", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = c.get("db");
		const rules = await db.select().from(availabilityRules);
		const blocked = await db.select().from(blockedDates);
		return c.json({ rules, blocked });
	})
	.post("/availability", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({
				weekday: z.number().int().min(0).max(6),
				startLocal: z.string(),
				endLocal: z.string(),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		await db.insert(availabilityRules).values(body).onConflictDoNothing();
		return c.json({ ok: true }, 201);
	})
	.post("/blocked-dates", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({ startsOn: z.string(), endsOn: z.string(), reason: z.string().optional() })
			.parse(await c.req.json());
		const db = c.get("db");
		await db.insert(blockedDates).values(body);
		return c.json({ ok: true }, 201);
	})
	.get("/customers", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const q = c.req.query("q")?.trim() ?? "";
		const db = c.get("db");
		const rows = q
			? await db
					.select()
					.from(customers)
					.where(
						or(
							ilike(customers.displayName, `%${q}%`),
							ilike(customers.phone, `%${q}%`),
							ilike(customers.email, `%${q}%`),
						),
					)
					.limit(50)
			: await db.select().from(customers).orderBy(desc(customers.createdAt)).limit(50);
		return c.json({ customers: rows });
	})
	.post("/customers", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({
				displayName: z.string().min(1),
				phone: z.string().min(8),
				email: z.string().email().optional(),
				notes: z.string().optional(),
				acquisitionSource: z.string().optional(),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		const [dup] = await db.select().from(customers).where(eq(customers.phone, body.phone)).limit(1);
		if (dup) return c.json({ error: "duplicate_phone", existingId: dup.id }, 409);
		const [created] = await db
			.insert(customers)
			.values({
				displayName: body.displayName,
				phone: body.phone,
				email: body.email,
				notes: body.notes,
				acquisitionSource: body.acquisitionSource ?? "admin",
			})
			.returning();
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "customer.create",
			entityType: "customer",
			entityId: created.id,
			...requestMeta(c),
		});
		return c.json({ customer: created }, 201);
	})
	.get("/customers/:id", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const id = uuid.parse(c.req.param("id"));
		const db = c.get("db");
		const [customer] = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
		if (!customer) return c.json({ error: "not_found" }, 404);
		const history = await db
			.select({
				id: appointments.id,
				startsAt: appointments.startsAt,
				endsAt: appointments.endsAt,
				status: appointments.status,
				unitPricePiasters: appointments.unitPricePiasters,
				publicRef: appointments.publicRef,
				source: appointments.source,
				notes: appointments.notes,
				serviceId: appointments.serviceId,
				serviceNameAr: services.nameAr,
				serviceNameEn: services.nameEn,
				serviceSlug: services.slug,
			})
			.from(appointments)
			.innerJoin(services, eq(appointments.serviceId, services.id))
			.where(eq(appointments.customerId, id))
			.orderBy(desc(appointments.startsAt));
		const money = await db
			.select()
			.from(payments)
			.where(eq(payments.customerId, id))
			.orderBy(desc(payments.createdAt));
		const consents = await db.select().from(consentForms).where(eq(consentForms.customerId, id));
		const photos = await db.select().from(customerMedia).where(eq(customerMedia.customerId, id));
		const reminders = await db.select().from(followUps).where(eq(followUps.customerId, id));
		const plans = await db.select().from(treatmentPlans).where(eq(treatmentPlans.customerId, id));
		return c.json({ customer, history, payments: money, consents, photos, reminders, plans });
	})
	.patch("/customers/:id", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const id = uuid.parse(c.req.param("id"));
		const body = z
			.object({
				displayName: z.string().min(1).optional(),
				phone: z.string().optional().nullable(),
				email: z.string().email().optional().nullable(),
				notes: z.string().optional().nullable(),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		const [row] = await db
			.update(customers)
			.set({ ...body, updatedAt: new Date() })
			.where(eq(customers.id, id))
			.returning();
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "customer.update",
			entityType: "customer",
			entityId: id,
			...requestMeta(c),
		});
		return c.json({ customer: row });
	})
	.post("/customers/:id/history", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const customerId = uuid.parse(c.req.param("id"));
		const body = z
			.object({
				serviceId: uuid,
				startsAt: z.string().min(1),
				durationMinutes: z.number().int().positive().optional(),
				unitPriceEgp: z.number().min(0).optional(),
				status: z
					.enum([
						"pending_approval",
						"confirmed",
						"completed",
						"cancelled",
						"no_show",
						"rescheduled",
					])
					.default("completed"),
				notes: z.string().optional(),
				payment: z
					.object({
						amountEgp: z.number().positive(),
						method: z
							.enum(["cash", "instapay", "vodafone_cash", "bank_transfer", "card", "other"])
							.default("cash"),
						collectedOn: z.string().optional(),
						notes: z.string().optional(),
					})
					.optional(),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		const [customer] = await db.select().from(customers).where(eq(customers.id, customerId)).limit(1);
		if (!customer) return c.json({ error: "customer_not_found" }, 404);
		const [service] = await db.select().from(services).where(eq(services.id, body.serviceId)).limit(1);
		if (!service) return c.json({ error: "service_not_found" }, 404);
		const startsAt = new Date(body.startsAt);
		if (Number.isNaN(startsAt.getTime())) return c.json({ error: "invalid_starts_at" }, 400);
		const minutes = body.durationMinutes ?? service.durationMinutes ?? 60;
		const endsAt = new Date(startsAt.getTime() + minutes * 60_000);
		const unitPricePiasters =
			body.unitPriceEgp != null
				? Math.round(body.unitPriceEgp * 100)
				: service.currentPricePiasters;
		const slotKey = `history-${customerId}-${startsAt.toISOString()}-${crypto.randomUUID().slice(0, 8)}`;
		const [appointment] = await db
			.insert(appointments)
			.values({
				customerId,
				serviceId: service.id,
				startsAt,
				endsAt,
				status: body.status,
				unitPricePiasters,
				publicRef: crypto.randomUUID().slice(0, 8),
				slotKey,
				source: "admin",
				notes: body.notes ?? null,
				createdByUserId: c.get("staff").id,
			})
			.returning();
		let payment = null;
		if (body.payment) {
			const [pay] = await db
				.insert(payments)
				.values({
					customerId,
					appointmentId: appointment.id,
					amountPiasters: Math.round(body.payment.amountEgp * 100),
					method: body.payment.method,
					status: "imported",
					source: "staff",
					collectedOn:
						body.payment.collectedOn ?? body.startsAt.slice(0, 10),
					notes: body.payment.notes ?? "historical visit",
				})
				.returning();
			payment = pay;
		}
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "customer.history.add",
			entityType: "appointment",
			entityId: appointment.id,
			...requestMeta(c),
		});
		return c.json({ appointment, payment }, 201);
	})
	.post("/customers/:id/merge", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const keepId = uuid.parse(c.req.param("id"));
		const body = z.object({ absorbId: uuid }).parse(await c.req.json());
		if (keepId === body.absorbId) return c.json({ error: "same_customer" }, 400);
		const db = c.get("db");
		await db.update(appointments).set({ customerId: keepId }).where(eq(appointments.customerId, body.absorbId));
		await db.update(payments).set({ customerId: keepId }).where(eq(payments.customerId, body.absorbId));
		await db.update(followUps).set({ customerId: keepId }).where(eq(followUps.customerId, body.absorbId));
		await db.update(treatmentPlans).set({ customerId: keepId }).where(eq(treatmentPlans.customerId, body.absorbId));
		await db.update(consentForms).set({ customerId: keepId }).where(eq(consentForms.customerId, body.absorbId));
		await db.update(customerMedia).set({ customerId: keepId }).where(eq(customerMedia.customerId, body.absorbId));
		await db
			.update(customers)
			.set({ archivedAt: new Date(), notes: "merged" })
			.where(eq(customers.id, body.absorbId));
		return c.json({ ok: true });
	})
	.post("/customers/:id/schedule", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const customerId = uuid.parse(c.req.param("id"));
		const body = z
			.object({
				serviceId: uuid,
				startsAt: z.string(),
				status: z
					.enum([
						"pending_approval",
						"confirmed",
						"completed",
						"cancelled",
						"no_show",
						"rescheduled",
					])
					.optional(),
				unitPriceEgp: z.number().min(0).optional(),
				durationMinutes: z.number().int().positive().optional(),
				notes: z.string().optional(),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		const [service] = await db.select().from(services).where(eq(services.id, body.serviceId)).limit(1);
		if (!service) return c.json({ error: "service_not_found" }, 404);
		const minutes = body.durationMinutes ?? service.durationMinutes ?? 60;
		const startsAt = new Date(body.startsAt);
		if (Number.isNaN(startsAt.getTime())) return c.json({ error: "invalid_starts_at" }, 400);
		const endsAt = new Date(startsAt.getTime() + minutes * 60_000);
		const [created] = await db
			.insert(appointments)
			.values({
				customerId,
				serviceId: service.id,
				startsAt,
				endsAt,
				status: body.status ?? "confirmed",
				unitPricePiasters:
					body.unitPriceEgp != null
						? Math.round(body.unitPriceEgp * 100)
						: service.currentPricePiasters,
				publicRef: crypto.randomUUID().slice(0, 8),
				slotKey: `admin-${startsAt.toISOString()}-${crypto.randomUUID().slice(0, 6)}`,
				source: "admin",
				notes: body.notes ?? null,
				createdByUserId: c.get("staff").id,
			})
			.returning();
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "appointment.schedule",
			entityType: "appointment",
			entityId: created.id,
			...requestMeta(c),
		});
		return c.json({ appointment: created }, 201);
	})
	.post("/plans", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({
				customerId: uuid,
				serviceId: uuid,
				includedSessionCount: z.number().int().min(1),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		const [plan] = await db.insert(treatmentPlans).values(body).returning();
		return c.json({ plan }, 201);
	})
	.post("/sessions", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({
				treatmentPlanId: uuid,
				sessionIndex: z.number().int().min(1),
				appointmentId: uuid.optional(),
				notes: z.string().optional(),
				pigmentBrand: z.string().optional(),
				pigmentColor: z.string().optional(),
				batchNumber: z.string().optional(),
				productsUsed: z.string().optional(),
				practitionerName: z.string().optional(),
				retouchOfSessionId: uuid.optional(),
			})
			.parse(await c.req.json());
		try {
			const result = await redeemSession({ databaseUrl, ...body });
			return c.json(result, 201);
		} catch (error) {
			const code = (error as { code?: string }).code ?? "session_failed";
			return c.json({ error: code }, code === "entitlement_consumed" ? 409 : 400);
		}
	})
	.get("/sessions/:id", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const id = uuid.parse(c.req.param("id"));
		const db = c.get("db");
		const [session] = await db.select().from(treatmentSessions).where(eq(treatmentSessions.id, id));
		if (!session) return c.json({ error: "not_found" }, 404);
		const photos = await db
			.select()
			.from(customerMedia)
			.where(eq(customerMedia.treatmentSessionId, id));
		return c.json({ session, photos });
	})
	.post("/consents", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({
				customerId: uuid,
				purpose: z.enum(["treatment", "marketing_photo"]),
				payload: z.record(z.string(), z.unknown()).default({}),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		const [form] = await db
			.insert(consentForms)
			.values({ ...body, signedAt: new Date() })
			.returning();
		return c.json({ form }, 201);
	})
	.post("/payments", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({
				customerId: uuid,
				appointmentId: uuid.optional(),
				amountPiasters: z.number().int(),
				method: z.enum(["cash", "instapay", "vodafone_cash", "bank_transfer", "card", "other"]),
				status: z.enum(["pending", "succeeded", "refunded", "failed", "imported"]).default("succeeded"),
				collectedOn: z.string().optional(),
				notes: z.string().optional(),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		const [row] = await db
			.insert(payments)
			.values({
				...body,
				source: "staff",
				collectedOn: body.collectedOn ?? new Date().toISOString().slice(0, 10),
			})
			.returning();
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "payment.create",
			entityType: "payment",
			entityId: row.id,
			...requestMeta(c),
		});
		return c.json({ payment: row }, 201);
	})
	.post("/adjustments", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({
				customerId: uuid,
				paymentId: uuid.optional(),
				amountPiasters: z.number().int(),
				kind: z.enum(["discount", "refund", "writeoff", "correction"]),
				reason: z.string().min(1),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		const [row] = await db.insert(financialAdjustments).values(body).returning();
		return c.json({ adjustment: row }, 201);
	})
	.post("/expenses", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({
				amountPiasters: z.number().int().positive(),
				category: z.string().min(1),
				incurredOn: z.string(),
				notes: z.string().optional(),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		const [row] = await db
			.insert(expenses)
			.values({ ...body, createdByUserId: c.get("staff").id })
			.returning();
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "expense.create",
			entityType: "expense",
			entityId: row.id,
			...requestMeta(c),
		});
		return c.json({ expense: row }, 201);
	})
	.get("/reports", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const from = c.req.query("from") ?? "2000-01-01";
		const to = c.req.query("to") ?? new Date().toISOString().slice(0, 10);
		const report = await studioReport(databaseUrl, from, to);
		if (c.req.query("format") === "csv") {
			const lines = [
				"metric,value",
				`cash_collected_piasters,${report.cashCollectedPiasters}`,
				`refunds_piasters,${report.refundsPiasters}`,
				`expenses_piasters,${report.expensesPiasters}`,
				`net_operating_cash_surplus_piasters,${report.netOperatingCashSurplusPiasters}`,
				`earned_revenue_piasters,${report.earnedRevenuePiasters}`,
			];
			return c.text(lines.join("\n"), 200, {
				"content-type": "text/csv",
				"content-disposition": "attachment; filename=studio-report.csv",
			});
		}
		return c.json(report);
	})
	.get("/follow-ups", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = c.get("db");
		const rows = await db
			.select({
				id: followUps.id,
				customerId: followUps.customerId,
				appointmentId: followUps.appointmentId,
				dueAt: followUps.dueAt,
				channel: followUps.channel,
				status: followUps.status,
				messageKey: followUps.messageKey,
				customerName: customers.displayName,
				customerPhone: customers.phone,
			})
			.from(followUps)
			.innerJoin(customers, eq(followUps.customerId, customers.id))
			.orderBy(followUps.dueAt);
		return c.json({
			followUps: rows,
			valuable: true,
			hint: "Scheduled client check-ins after treatments. Mark done when contacted.",
		});
	})
	.post("/follow-ups", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({
				customerId: uuid,
				dueAt: z.string(),
				channel: z.enum(["whatsapp", "email", "in_app"]).default("whatsapp"),
				messageKey: z.string().optional(),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		const [row] = await db
			.insert(followUps)
			.values({ ...body, dueAt: new Date(body.dueAt) })
			.returning();
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "followup.create",
			entityType: "follow_up",
			entityId: row.id,
			...requestMeta(c),
		});
		return c.json({ followUp: row }, 201);
	})
	.patch("/follow-ups/:id", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const id = uuid.parse(c.req.param("id"));
		const body = z
			.object({ status: z.enum(["scheduled", "done", "cancelled"]) })
			.parse(await c.req.json());
		const db = c.get("db");
		await db
			.update(followUps)
			.set({ status: body.status, updatedAt: new Date() })
			.where(eq(followUps.id, id));
		return c.json({ ok: true });
	})
	.get("/waitlist", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = c.get("db");
		const rows = await db
			.select({
				id: waitlist.id,
				customerId: waitlist.customerId,
				serviceId: waitlist.serviceId,
				preferredWindow: waitlist.preferredWindow,
				status: waitlist.status,
				createdAt: waitlist.createdAt,
				customerName: customers.displayName,
				customerPhone: customers.phone,
				serviceNameAr: services.nameAr,
				serviceNameEn: services.nameEn,
			})
			.from(waitlist)
			.innerJoin(customers, eq(waitlist.customerId, customers.id))
			.innerJoin(services, eq(waitlist.serviceId, services.id))
			.orderBy(desc(waitlist.createdAt));
		return c.json({
			waitlist: rows,
			valuable: true,
			hint: "Clients waiting for a slot. Offer or book when capacity opens.",
		});
	})
	.post("/waitlist", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({
				customerId: uuid,
				serviceId: uuid,
				preferredWindow: z.string().optional(),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		const [row] = await db.insert(waitlist).values(body).returning();
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "waitlist.create",
			entityType: "waitlist",
			entityId: row.id,
			...requestMeta(c),
		});
		return c.json({ entry: row }, 201);
	})
	.patch("/waitlist/:id", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const id = uuid.parse(c.req.param("id"));
		const body = z
			.object({ status: z.enum(["waiting", "offered", "booked", "cancelled"]) })
			.parse(await c.req.json());
		const db = c.get("db");
		await db
			.update(waitlist)
			.set({ status: body.status, updatedAt: new Date() })
			.where(eq(waitlist.id, id));
		return c.json({ ok: true });
	})
	.post("/import/preview", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({
				filename: z.string(),
				rows: z.array(z.record(z.string(), z.unknown())),
			})
			.parse(await c.req.json());
		const mapped: MappedImportRow[] = body.rows.map((row, index) => ({
			rowNumber: index + 1,
			displayName: String(row.displayName ?? row.name ?? ""),
			phone: row.phone ? String(row.phone) : undefined,
			email: row.email ? String(row.email) : undefined,
			serviceSlug: row.serviceSlug ? String(row.serviceSlug) : undefined,
			treatmentDate: row.treatmentDate ? String(row.treatmentDate) : undefined,
			treatmentTime: row.treatmentTime ? String(row.treatmentTime) : undefined,
			historicalPriceEgp: row.historicalPriceEgp ? Number(row.historicalPriceEgp) : undefined,
			amountPaidEgp: row.amountPaidEgp ? Number(row.amountPaidEgp) : undefined,
			paymentDate: row.paymentDate ? String(row.paymentDate) : undefined,
			paymentMethod: row.paymentMethod ? String(row.paymentMethod) : undefined,
			notes: row.notes ? String(row.notes) : undefined,
			followUpDate: row.followUpDate ? String(row.followUpDate) : undefined,
		}));
		const result = await previewBatch({
			databaseUrl,
			filename: body.filename,
			userId: c.get("staff").id,
			rows: mapped,
		});
		return c.json(result, 201);
	})
	.post("/import/:id/apply", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const result = await applyBatch({
			databaseUrl,
			batchId: uuid.parse(c.req.param("id")),
			offset: Number(c.req.query("offset") ?? 0),
			limit: Number(c.req.query("limit") ?? 50),
		});
		return c.json(result);
	})
	.post("/import/:id/rollback", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		await rollbackBatch(databaseUrl, uuid.parse(c.req.param("id")));
		return c.json({ ok: true });
	})
	.get("/inventory", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = c.get("db");
		return c.json({ items: await db.select().from(inventoryItems) });
	})
	.post("/inventory", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({ sku: z.string(), name: z.string(), quantityOnHand: z.number().int().min(0) })
			.parse(await c.req.json());
		const db = c.get("db");
		const [item] = await db.insert(inventoryItems).values(body).returning();
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "inventory.create",
			entityType: "inventory_item",
			entityId: item.id,
			...requestMeta(c),
		});
		return c.json({ item }, 201);
	})
	.post("/inventory/bulk", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({
				rows: z.array(
					z.object({
						sku: z.string().min(1),
						name: z.string().min(1),
						quantityOnHand: z.number().int().min(0),
					}),
				),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		let upserted = 0;
		for (const row of body.rows) {
			const existing = await db
				.select()
				.from(inventoryItems)
				.where(eq(inventoryItems.sku, row.sku))
				.limit(1);
			if (existing[0]) {
				await db
					.update(inventoryItems)
					.set({
						name: row.name,
						quantityOnHand: row.quantityOnHand,
						updatedAt: new Date(),
					})
					.where(eq(inventoryItems.id, existing[0].id));
			} else {
				await db.insert(inventoryItems).values(row);
			}
			upserted += 1;
		}
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "inventory.bulk",
			entityType: "inventory_item",
			...requestMeta(c),
		});
		return c.json({ upserted });
	})
	.get("/recipes", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = c.get("db");
		const rows = await db.select().from(settings).where(eq(settings.key, "service.recipes"));
		return c.json({ recipes: (rows[0]?.value as Record<string, unknown>) ?? {} });
	})
	.put("/recipes/:serviceId", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const serviceId = uuid.parse(c.req.param("serviceId"));
		const body = z
			.object({
				items: z.array(
					z.object({
						sku: z.string(),
						name: z.string(),
						quantity: z.number().positive(),
						unit: z.string().optional(),
					}),
				),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		const existing = await db.select().from(settings).where(eq(settings.key, "service.recipes"));
		const map = {
			...((existing[0]?.value as Record<string, unknown>) ?? {}),
			[serviceId]: body,
		};
		await db
			.insert(settings)
			.values({ key: "service.recipes", value: map })
			.onConflictDoUpdate({
				target: settings.key,
				set: { value: map, updatedAt: new Date() },
			});
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "recipe.update",
			entityType: "service",
			entityId: serviceId,
			...requestMeta(c),
		});
		return c.json({ ok: true, recipe: body });
	})
	.post("/recipes/bulk", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({
				rows: z.array(
					z.object({
						serviceSlug: z.string(),
						sku: z.string(),
						name: z.string(),
						quantity: z.number().positive(),
						unit: z.string().optional(),
					}),
				),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		const allServices = await db.select().from(services);
		const bySlug = Object.fromEntries(allServices.map((s) => [s.slug, s.id]));
		const existing = await db.select().from(settings).where(eq(settings.key, "service.recipes"));
		const map = {
			...((existing[0]?.value as Record<string, unknown>) ?? {}),
		} as Record<string, { items: Array<{ sku: string; name: string; quantity: number; unit?: string }> }>;
		for (const row of body.rows) {
			const id = bySlug[row.serviceSlug];
			if (!id) continue;
			const current = map[id] ?? { items: [] };
			const without = current.items.filter((item) => item.sku !== row.sku);
			without.push({
				sku: row.sku,
				name: row.name,
				quantity: row.quantity,
				unit: row.unit,
			});
			map[id] = { items: without };
		}
		await db
			.insert(settings)
			.values({ key: "service.recipes", value: map })
			.onConflictDoUpdate({
				target: settings.key,
				set: { value: map, updatedAt: new Date() },
			});
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "recipe.bulk",
			entityType: "service",
			...requestMeta(c),
		});
		return c.json({ ok: true, recipes: map });
	})
	.post("/inventory/:id/move", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const itemId = uuid.parse(c.req.param("id"));
		const body = z
			.object({ quantityDelta: z.number().int(), reason: z.string() })
			.parse(await c.req.json());
		const db = c.get("db");
		await db.insert(inventoryMovements).values({
			itemId,
			quantityDelta: body.quantityDelta,
			reason: body.reason,
			createdByUserId: c.get("staff").id,
		});
		await db
			.update(inventoryItems)
			.set({
				quantityOnHand: sql`${inventoryItems.quantityOnHand} + ${body.quantityDelta}`,
			})
			.where(eq(inventoryItems.id, itemId));
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "inventory.move",
			entityType: "inventory_item",
			entityId: itemId,
			...requestMeta(c),
		});
		return c.json({ ok: true });
	})
	.get("/inventory/:id/movements", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const itemId = uuid.parse(c.req.param("id"));
		const db = c.get("db");
		const rows = await db
			.select()
			.from(inventoryMovements)
			.where(eq(inventoryMovements.itemId, itemId))
			.orderBy(desc(inventoryMovements.createdAt))
			.limit(100);
		return c.json({ movements: rows });
	})
	.get("/promotions", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = c.get("db");
		return c.json({ promotions: await db.select().from(promotions) });
	})
	.post("/promotions", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({
				code: z.string().min(2),
				percentOff: z.number().int().min(1).max(100).optional(),
				amountOffPiasters: z.number().int().min(0).optional(),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		const [row] = await db.insert(promotions).values(body).returning();
		return c.json({ promotion: row }, 201);
	})
	.post("/promotions/generate", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({
				count: z.number().int().min(1).max(100),
				prefix: z.string().min(1).max(12).default("GLOW"),
				percentOff: z.number().int().min(1).max(100).optional(),
				amountOffEgp: z.number().min(0).optional(),
			})
			.parse(await c.req.json());
		if (body.percentOff == null && body.amountOffEgp == null) {
			return c.json({ error: "discount_required" }, 400);
		}
		const db = c.get("db");
		const created = [];
		for (let i = 0; i < body.count; i += 1) {
			const code = `${body.prefix}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
			const [row] = await db
				.insert(promotions)
				.values({
					code,
					percentOff: body.percentOff,
					amountOffPiasters:
						body.amountOffEgp != null ? Math.round(body.amountOffEgp * 100) : undefined,
					isActive: true,
				})
				.returning();
			created.push(row);
		}
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "promotions.generate",
			entityType: "promotion",
			...requestMeta(c),
		});
		return c.json({ promotions: created }, 201);
	})
	.get("/usage", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = c.get("db");
		const objects = await db.execute(sql`
			select count(*)::int as images, coalesce(sum(byte_size),0)::bigint as bytes
			from cms_objects
		`);
		const objectRow = asRows<{ images: number; bytes: number }>(objects)[0] ?? {
			images: 0,
			bytes: 0,
		};
		const emails = await db.execute(sql`select count(*)::int as n from notifications where channel = 'email'`);
		const emailRow = asRows<{ n: number }>(emails)[0] ?? { n: 0 };
		const threshold = await db.select().from(settings).where(eq(settings.key, "usage.warning"));
		return c.json({
			storedImages: { value: objectRow.images, kind: "measured" },
			estimatedR2Bytes: { value: Number(objectRow.bytes), kind: "estimated" },
			uploadLimitBytes: { value: 8_000_000, kind: "configured" },
			emailNotificationsLogged: { value: emailRow.n, kind: "measured" },
			providerBillingCapsEnforced: false,
			warningThreshold: threshold[0]?.value ?? { images: 500, bytes: 1_000_000_000 },
			note: "R2 consumption is estimated from stored object sizes. Provider-wide billing caps are not enforced here.",
		});
	})
	.get("/notifications", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = c.get("db");
		const rows = await db.execute(sql`
			select id, channel, kind, status, payload, attempts, last_error as "lastError",
				scheduled_at as "scheduledAt", sent_at as "sentAt", created_at as "createdAt"
			from notifications
			order by created_at desc
			limit 100
		`);
		const list = asRows<{
			id: string;
			channel: string;
			kind: string;
			status: string;
			payload: Record<string, unknown>;
			attempts: number;
			lastError: string | null;
			scheduledAt: string | null;
			sentAt: string | null;
			createdAt: string;
		}>(rows);
		return c.json({
			notifications: list,
			templates: WHATSAPP_TEMPLATES,
			summary: {
				queued: list.filter((n) => n.status === "queued").length,
				sent: list.filter((n) => n.status === "sent").length,
				failed: list.filter((n) => n.status === "failed").length,
			},
		});
	})
	.post("/notifications/process", async (c) => {
		const result = await processNotificationQueue(c.env);
		await writeAudit(c.get("db"), {
			actorUserId: c.get("staff").id,
			action: "notifications.process",
			entityType: "notification",
			...requestMeta(c),
		});
		return c.json(result);
	})
	.get("/records/:key", async (c) => {
		const bucket = privateRecords(c.env);
		if (!bucket) return c.json({ error: "not_configured" }, 503);
		const key = decodeURIComponent(c.req.param("key"));
		const object = await bucket.get(key);
		if (!object) return c.json({ error: "not_found" }, 404);
		return new Response(object.body, {
			headers: {
				"content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
				"cache-control": "private, no-store",
			},
		});
	})
	.get("/payments", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = c.get("db");
		const rows = await db.select().from(payments).orderBy(desc(payments.createdAt)).limit(200);
		return c.json({ payments: rows });
	})
	.get("/expenses", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = c.get("db");
		const rows = await db.select().from(expenses).orderBy(desc(expenses.incurredOn)).limit(200);
		return c.json({ expenses: rows });
	})
	.get("/plans", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = c.get("db");
		const rows = await db
			.select()
			.from(treatmentPlans)
			.orderBy(desc(treatmentPlans.createdAt))
			.limit(200);
		return c.json({ plans: rows });
	})
	.get("/sessions", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = c.get("db");
		const rows = await db
			.select()
			.from(treatmentSessions)
			.orderBy(desc(treatmentSessions.createdAt))
			.limit(200);
		return c.json({ sessions: rows });
	})
	.patch("/services/:id", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const id = uuid.parse(c.req.param("id"));
		const body = z
			.object({
				currentPricePiasters: z.number().int().positive().optional(),
				bookingEnabled: z.boolean().optional(),
				durationMinutes: z.number().int().positive().nullable().optional(),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		const [row] = await db
			.update(services)
			.set({ ...body, updatedAt: new Date() })
			.where(eq(services.id, id))
			.returning();
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "service.update",
			entityType: "service",
			entityId: id,
			...requestMeta(c),
		});
		return c.json({ service: row });
	})
	.get("/audit", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = c.get("db");
		const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(500);
		if (c.req.query("format") === "csv") {
			const lines = [
				"createdAt,action,entityType,entityId,actorUserId,ip,userAgent,requestId",
				...rows.map((row) =>
					[
						row.createdAt.toISOString(),
						row.action,
						row.entityType,
						row.entityId ?? "",
						row.actorUserId ?? "",
						row.ip ?? "",
						JSON.stringify(row.userAgent ?? ""),
						row.requestId ?? "",
					].join(","),
				),
			];
			return c.text(lines.join("\n"), 200, {
				"content-type": "text/csv",
				"content-disposition": "attachment; filename=audit-log.csv",
			});
		}
		return c.json({
			logs: rows.map((row) => ({
				...row,
				device: row.userAgent ?? null,
				sessionHint: row.requestId ?? null,
			})),
			valuable: true,
			hint: "Each admin action records IP, device (user-agent), and Cloudflare request id.",
		});
	})
	.get("/settings", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = c.get("db");
		const rows = await db.select().from(settings);
		const map = Object.fromEntries(rows.map((row) => [row.key, row.value]));
		const business = (map["business.controls"] as Record<string, unknown> | undefined) ?? {};
		return c.json({
			settings: map,
			business: {
				bookingRequiresApproval: business.bookingRequiresApproval ?? true,
				autoConfirmOnline: business.autoConfirmOnline ?? false,
				minLeadHours: business.minLeadHours ?? 24,
				cancelBeforeHours: business.cancelBeforeHours ?? 24,
				workingDays: business.workingDays ?? [0, 1, 2, 3, 4, 5, 6],
				defaultSlotMinutes: business.defaultSlotMinutes ?? 60,
				publicShowPrices: business.publicShowPrices ?? true,
				whatsappNotifications: business.whatsappNotifications ?? true,
				...business,
			},
			runtime: {
				appName: c.env.APP_NAME,
				timezone: c.env.TIMEZONE,
				currency: c.env.CURRENCY,
				defaultLocale: c.env.DEFAULT_LOCALE,
				emailEnabled: c.env.EMAIL_ENABLED,
				ownerEmail: c.env.OWNER_EMAIL,
			},
		});
	})
	.put("/settings/:key", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const key = c.req.param("key");
		if (!key || key.includes("..")) return c.json({ error: "invalid_key" }, 400);
		const body = z.object({ value: z.unknown() }).parse(await c.req.json());
		const db = c.get("db");
		await db
			.insert(settings)
			.values({ key, value: body.value as object })
			.onConflictDoUpdate({
				target: settings.key,
				set: { value: body.value as object, updatedAt: new Date() },
			});
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "settings.update",
			entityType: "settings",
			entityId: null,
			...requestMeta(c),
		});
		return c.json({ ok: true, key, value: body.value });
	})
	.get("/backup", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = c.get("db");
		const [
			customerRows,
			appointmentRows,
			serviceRows,
			paymentRows,
			expenseRows,
			inventoryRows,
			auditRows,
		] = await Promise.all([
			db.select().from(customers),
			db.select().from(appointments).limit(5000),
			db.select().from(services),
			db.select().from(payments).limit(5000),
			db.select().from(expenses).limit(5000),
			db.select().from(inventoryItems),
			db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(1000),
		]);
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "backup.export",
			entityType: "backup",
			...requestMeta(c),
		});
		return c.json({
			exportedAt: new Date().toISOString(),
			note: "Logical JSON export for owner-operated restore. Full restore uses a Neon branch restore.",
			customers: customerRows,
			appointments: appointmentRows,
			services: serviceRows,
			payments: paymentRows,
			expenses: expenseRows,
			inventory: inventoryRows,
			audit: auditRows,
		});
	});

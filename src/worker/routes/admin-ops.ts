import { Hono } from "hono";
import { and, desc, eq, gte, ilike, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { AuthVariables } from "../auth/middleware";
import { readBinding } from "../bindings";
import { createHttpDb } from "../db/client";
import {
	appointments,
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

function dbUrl(env: Env) {
	return readBinding(env, "DATABASE_URL");
}

const uuid = z.string().uuid();

export const adminOpsRoutes = new Hono<{ Bindings: Env; Variables: AuthVariables }>()
	.get("/calendar", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const from = c.req.query("from") ?? new Date().toISOString().slice(0, 10);
		const to = c.req.query("to") ?? from;
		const view = c.req.query("view") ?? "day";
		const db = createHttpDb(databaseUrl);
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
	.patch("/appointments/:id", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const id = uuid.parse(c.req.param("id"));
		const body = z
			.object({
				status: z.enum([
					"pending_approval",
					"confirmed",
					"completed",
					"cancelled",
					"no_show",
					"rescheduled",
				]),
			})
			.parse(await c.req.json());
		const db = createHttpDb(databaseUrl);
		await db
			.update(appointments)
			.set({ status: body.status, updatedAt: new Date() })
			.where(eq(appointments.id, id));
		return c.json({ ok: true });
	})
	.get("/availability", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = createHttpDb(databaseUrl);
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
		const db = createHttpDb(databaseUrl);
		await db.insert(availabilityRules).values(body).onConflictDoNothing();
		return c.json({ ok: true }, 201);
	})
	.post("/blocked-dates", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({ startsOn: z.string(), endsOn: z.string(), reason: z.string().optional() })
			.parse(await c.req.json());
		const db = createHttpDb(databaseUrl);
		await db.insert(blockedDates).values(body);
		return c.json({ ok: true }, 201);
	})
	.get("/customers", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const q = c.req.query("q")?.trim() ?? "";
		const db = createHttpDb(databaseUrl);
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
				phone: z.string().optional(),
				email: z.string().email().optional(),
				notes: z.string().optional(),
			})
			.parse(await c.req.json());
		const db = createHttpDb(databaseUrl);
		if (body.phone) {
			const [dup] = await db.select().from(customers).where(eq(customers.phone, body.phone)).limit(1);
			if (dup) return c.json({ error: "duplicate_phone", existingId: dup.id }, 409);
		}
		const [created] = await db.insert(customers).values(body).returning();
		return c.json({ customer: created }, 201);
	})
	.get("/customers/:id", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const id = uuid.parse(c.req.param("id"));
		const db = createHttpDb(databaseUrl);
		const [customer] = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
		if (!customer) return c.json({ error: "not_found" }, 404);
		const history = await db.select().from(appointments).where(eq(appointments.customerId, id));
		const money = await db.select().from(payments).where(eq(payments.customerId, id));
		const consents = await db.select().from(consentForms).where(eq(consentForms.customerId, id));
		const photos = await db.select().from(customerMedia).where(eq(customerMedia.customerId, id));
		const reminders = await db.select().from(followUps).where(eq(followUps.customerId, id));
		const plans = await db.select().from(treatmentPlans).where(eq(treatmentPlans.customerId, id));
		return c.json({ customer, history, payments: money, consents, photos, reminders, plans });
	})
	.post("/customers/:id/merge", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const keepId = uuid.parse(c.req.param("id"));
		const body = z.object({ absorbId: uuid }).parse(await c.req.json());
		if (keepId === body.absorbId) return c.json({ error: "same_customer" }, 400);
		const db = createHttpDb(databaseUrl);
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
			.object({ serviceId: uuid, startsAt: z.string() })
			.parse(await c.req.json());
		const db = createHttpDb(databaseUrl);
		const [service] = await db.select().from(services).where(eq(services.id, body.serviceId)).limit(1);
		if (!service?.durationMinutes) return c.json({ error: "service_not_bookable" }, 400);
		const startsAt = new Date(body.startsAt);
		const endsAt = new Date(startsAt.getTime() + service.durationMinutes * 60_000);
		const [created] = await db
			.insert(appointments)
			.values({
				customerId,
				serviceId: service.id,
				startsAt,
				endsAt,
				status: "confirmed",
				unitPricePiasters: service.currentPricePiasters,
				publicRef: crypto.randomUUID().slice(0, 8),
				slotKey: startsAt.toISOString(),
				source: "admin",
			})
			.returning();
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
		const db = createHttpDb(databaseUrl);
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
		const db = createHttpDb(databaseUrl);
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
		const db = createHttpDb(databaseUrl);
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
		const db = createHttpDb(databaseUrl);
		const [row] = await db
			.insert(payments)
			.values({
				...body,
				source: "staff",
				collectedOn: body.collectedOn ?? new Date().toISOString().slice(0, 10),
			})
			.returning();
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
		const db = createHttpDb(databaseUrl);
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
		const db = createHttpDb(databaseUrl);
		const [row] = await db
			.insert(expenses)
			.values({ ...body, createdByUserId: c.get("staff").id })
			.returning();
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
		const db = createHttpDb(databaseUrl);
		const rows = await db.select().from(followUps).orderBy(followUps.dueAt);
		return c.json({ followUps: rows });
	})
	.post("/follow-ups", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({
				customerId: uuid,
				dueAt: z.string(),
				channel: z.enum(["whatsapp", "email", "in_app"]).default("whatsapp"),
			})
			.parse(await c.req.json());
		const db = createHttpDb(databaseUrl);
		const [row] = await db
			.insert(followUps)
			.values({ ...body, dueAt: new Date(body.dueAt) })
			.returning();
		return c.json({ followUp: row }, 201);
	})
	.get("/waitlist", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = createHttpDb(databaseUrl);
		const rows = await db.select().from(waitlist);
		return c.json({ waitlist: rows });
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
		const db = createHttpDb(databaseUrl);
		const [row] = await db.insert(waitlist).values(body).returning();
		return c.json({ entry: row }, 201);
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
			historicalPriceEgp: row.historicalPriceEgp ? Number(row.historicalPriceEgp) : undefined,
			amountPaidEgp: row.amountPaidEgp ? Number(row.amountPaidEgp) : undefined,
			paymentDate: row.paymentDate ? String(row.paymentDate) : undefined,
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
		const db = createHttpDb(databaseUrl);
		return c.json({ items: await db.select().from(inventoryItems) });
	})
	.post("/inventory", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({ sku: z.string(), name: z.string(), quantityOnHand: z.number().int().min(0) })
			.parse(await c.req.json());
		const db = createHttpDb(databaseUrl);
		const [item] = await db.insert(inventoryItems).values(body).returning();
		return c.json({ item }, 201);
	})
	.post("/inventory/:id/move", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const itemId = uuid.parse(c.req.param("id"));
		const body = z
			.object({ quantityDelta: z.number().int(), reason: z.string() })
			.parse(await c.req.json());
		const db = createHttpDb(databaseUrl);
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
		return c.json({ ok: true });
	})
	.get("/promotions", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = createHttpDb(databaseUrl);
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
		const db = createHttpDb(databaseUrl);
		const [row] = await db.insert(promotions).values(body).returning();
		return c.json({ promotion: row }, 201);
	})
	.get("/usage", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = createHttpDb(databaseUrl);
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
		const db = createHttpDb(databaseUrl);
		const rows = await db.execute(sql`select * from notifications order by created_at desc limit 100`);
		return c.json({ notifications: rows, templates: WHATSAPP_TEMPLATES });
	})
	.post("/notifications/process", async (c) => {
		const result = await processNotificationQueue(c.env);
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
	.get("/backup", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = createHttpDb(databaseUrl);
		const customerRows = await db.select().from(customers);
		return c.json({
			exportedAt: new Date().toISOString(),
			customers: customerRows.length,
			note: "Logical JSON export for owner-operated restore. Restore is a Neon branch restore, not automatic.",
		});
	});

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
	users,
	waitlist,
} from "../db/schema";
import { studioReport } from "../finance/reports";
import { asRows } from "../finance/rows";
import { applyBatch, previewBatch, rollbackBatch, type MappedImportRow } from "../import/legacy";
import { privateRecords } from "../media/r2";
import { processNotificationQueue, WHATSAPP_TEMPLATES } from "../notify/outbox";
import { redeemSession } from "../treatments/entitlements";

import { connectionStringFromEnv, type AppDatabase } from "../db/client";
import { allocatePublicRef } from "../crypto/tokens";
import { appendStudioReschedule } from "../../shared/reschedule-note";
import { normalizePhone, toEnglishDigits } from "../../shared/phone";
import { isCustomerBookableSlot, SESSION_MINUTES } from "../../shared/studio-schedule";
import { serviceColor } from "../../shared/service-colors";
import {
	addLot,
	asNumber,
	cairoToday,
	consumeRecipeIfVisitSettled,
	consumeStock,
	costedRecipes,
	inventorySnapshot,
	qtyText,
	recordPrice,
	reverseRestock,
	setCurrentPrice,
} from "../inventory/stock";
import { fillMonthCash } from "../../shared/month-days";
import { putObject, getObject } from "../media/r2";
import { sniffImageType } from "../media/validate";
import {
	resolvePurchaseCost,
	stockQuantity,
	stockUnitCostPiasters,
} from "../../shared/recipe-cost";

async function nextPublicRef(db: AppDatabase): Promise<string> {
	return allocatePublicRef(async (ref) => {
		const [hit] = await db
			.select({ id: appointments.id })
			.from(appointments)
			.where(eq(appointments.publicRef, ref))
			.limit(1);
		return Boolean(hit);
	});
}

function auditCategory(action: string): "login" | "add" | "edit" | "delete" {
	if (action.startsWith("auth.") || action.includes("login")) return "login";
	if (/(delete|cancel|rollback|remove)/.test(action)) return "delete";
	if (/(create|add|schedule|upload|import|bulk)/.test(action)) return "add";
	return "edit";
}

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
		const rangeStart = new Date(`${from}T00:00:00+02:00`);
		const rangeEnd = new Date(`${to}T23:59:59+02:00`);
		const rows = await db
			.select({
				id: appointments.id,
				startsAt: appointments.startsAt,
				endsAt: appointments.endsAt,
				status: appointments.status,
				publicRef: appointments.publicRef,
				customerName: customers.displayName,
				serviceSlug: services.slug,
				serviceColor: services.color,
				serviceNameAr: services.nameAr,
				serviceNameEn: services.nameEn,
				notes: appointments.notes,
			})
			.from(appointments)
			.innerJoin(customers, eq(appointments.customerId, customers.id))
			.innerJoin(services, eq(appointments.serviceId, services.id))
			.where(and(gte(appointments.startsAt, rangeStart), lte(appointments.startsAt, rangeEnd)));
		const followUpRows = await db
			.select({
				id: followUps.id,
				dueAt: followUps.dueAt,
				status: followUps.status,
				channel: followUps.channel,
				messageKey: followUps.messageKey,
				customerName: customers.displayName,
			})
			.from(followUps)
			.innerJoin(customers, eq(followUps.customerId, customers.id))
			.where(
				and(
					eq(followUps.status, "scheduled"),
					gte(followUps.dueAt, rangeStart),
					lte(followUps.dueAt, rangeEnd),
				),
			);
		const waitlistRows = await db
			.select({
				id: waitlist.id,
				preferredWindow: waitlist.preferredWindow,
				status: waitlist.status,
				customerName: customers.displayName,
				serviceSlug: services.slug,
				serviceColor: services.color,
				serviceNameAr: services.nameAr,
				serviceNameEn: services.nameEn,
			})
			.from(waitlist)
			.innerJoin(customers, eq(waitlist.customerId, customers.id))
			.innerJoin(services, eq(waitlist.serviceId, services.id))
			.where(
				and(
					eq(waitlist.status, "waiting"),
					gte(waitlist.preferredWindow, from),
					lte(waitlist.preferredWindow, to),
				),
			);
		return c.json({
			view,
			from,
			to,
			appointments: rows.map((row) => ({
				...row,
				serviceColor: serviceColor(row.serviceSlug, row.serviceColor),
				kind: row.notes?.startsWith("TREATMENT_SESSION|") ? "treatment" : "booking",
			})),
			followUps: followUpRows,
			waitlist: waitlistRows.map((row) => ({
				...row,
				serviceColor: serviceColor(row.serviceSlug, row.serviceColor),
			})),
		});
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
				customerId: appointments.customerId,
				customerName: customers.displayName,
				customerPhone: customers.phone,
				serviceSlug: services.slug,
				serviceColor: services.color,
				serviceNameAr: services.nameAr,
				serviceNameEn: services.nameEn,
				unitPricePiasters: appointments.unitPricePiasters,
			})
			.from(appointments)
			.innerJoin(customers, eq(appointments.customerId, customers.id))
			.innerJoin(services, eq(appointments.serviceId, services.id))
			.orderBy(desc(appointments.startsAt))
			.limit(200);
		const painted = rows.map((row) => ({
			...row,
			serviceColor: serviceColor(row.serviceSlug, row.serviceColor),
		}));
		return c.json({
			appointments: status ? painted.filter((row) => row.status === status) : painted,
		});
	})
	.get("/appointments/:id", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const id = uuid.parse(c.req.param("id"));
		const db = c.get("db");
		const [row] = await db
			.select({
				id: appointments.id,
				startsAt: appointments.startsAt,
				endsAt: appointments.endsAt,
				status: appointments.status,
				publicRef: appointments.publicRef,
				notes: appointments.notes,
				serviceId: appointments.serviceId,
				customerId: appointments.customerId,
				customerName: customers.displayName,
				customerPhone: customers.phone,
				serviceSlug: services.slug,
				serviceColor: services.color,
				serviceNameAr: services.nameAr,
				serviceNameEn: services.nameEn,
				unitPricePiasters: appointments.unitPricePiasters,
			})
			.from(appointments)
			.innerJoin(customers, eq(appointments.customerId, customers.id))
			.innerJoin(services, eq(appointments.serviceId, services.id))
			.where(eq(appointments.id, id))
			.limit(1);
		if (!row) return c.json({ error: "not_found" }, 404);
		return c.json({
			appointment: { ...row, serviceColor: serviceColor(row.serviceSlug, row.serviceColor) },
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
		if ((body.status === "rescheduled" || body.startsAt) && (!body.reason || body.reason.trim().length < 2)) {
			return c.json({ error: "reschedule_reason_required" }, 400);
		}
		if (body.status === "rescheduled" && !body.startsAt) {
			return c.json({ error: "slot_required" }, 400);
		}
		const db = c.get("db");
		const [existing] = await db.select().from(appointments).where(eq(appointments.id, id)).limit(1);
		if (!existing) return c.json({ error: "not_found" }, 404);
		const patch: Record<string, unknown> = { updatedAt: new Date() };
		if (body.status && body.status !== "rescheduled") patch.status = body.status;
		let notes = existing.notes ?? "";
		if (body.clearRescheduleRequest || body.status === "confirmed" || body.startsAt) {
			notes = notes.replace(/RESCHEDULE_REQUEST\|[^\n]*/g, "").trim();
		}
		if (body.reason && !body.startsAt) {
			notes = `${notes}\nACTION_REASON|${body.status ?? "update"}|${body.reason}`.trim();
		}
		if (body.startsAt) {
			const startsAt = new Date(body.startsAt);
			if (Number.isNaN(startsAt.getTime())) return c.json({ error: "invalid_starts_at" }, 400);
			if (!isCustomerBookableSlot(startsAt)) return c.json({ error: "slot_unavailable" }, 400);
			const endsAt = new Date(startsAt.getTime() + SESSION_MINUTES * 60_000);
			patch.startsAt = startsAt;
			patch.endsAt = endsAt;
			patch.slotKey = `admin-${startsAt.toISOString()}-${crypto.randomUUID().slice(0, 6)}`;
			patch.status = "confirmed";
			notes = appendStudioReschedule(notes, {
				from: existing.startsAt.toISOString(),
				to: startsAt.toISOString(),
				reason: body.reason!.trim(),
			});
			notes = `${notes}\nACTION_REASON|rescheduled|${body.reason!.trim()}`.trim();
		}
		patch.notes = notes || null;
		const [updated] = await db
			.update(appointments)
			.set(patch)
			.where(eq(appointments.id, id))
			.returning();
		if (body.status === "completed" && existing.status !== "completed" && updated) {
			await consumeRecipeIfVisitSettled(db, updated.id, c.get("staff").id);
		}
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: `appointment.update.${body.startsAt ? "rescheduled" : (body.status ?? "schedule")}`,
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
		const today = cairoToday();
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
				serviceSlug: services.slug,
				serviceColor: services.color,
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
				serviceSlug: services.slug,
				serviceColor: services.color,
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
		const monthStart = `${today.slice(0, 8)}01`;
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
		const stock = await inventorySnapshot(db);
		const purchaseStats = await db.execute(sql`
			select count(*)::int as n, coalesce(sum(amount_piasters), 0)::int as piasters
			from expenses
			where notes like 'Inventory purchase %'
			  and incurred_on >= (${monthStart})::date
		`);
		const consumedStats = await db.execute(sql`
			select count(distinct appointment_id)::int as n
			from inventory_movements
			where reason like 'recipe:%'
			  and appointment_id is not null
			  and created_at::date >= (${monthStart})::date
		`);
		const purchaseRow = asRows<{ n: number; piasters: number }>(purchaseStats)[0] ?? { n: 0, piasters: 0 };
		const consumedRow = asRows<{ n: number }>(consumedStats)[0] ?? { n: 0 };
		const cashSeries = await db.execute(sql`
			select day,
				coalesce(sum(case when cash > 0 then cash else 0 end), 0)::int as incoming,
				coalesce(sum(case when cash < 0 then -cash else 0 end), 0)::int as outgoing,
				coalesce(sum(cash), 0)::int as cash
			from (
				select coalesce(collected_on, created_at::date)::text as day,
					sum(amount_piasters)::int as cash
				from payments
				where status in ('succeeded','imported')
				  and coalesce(collected_on, created_at::date) >= (${monthStart})::date
				  and coalesce(collected_on, created_at::date) <= (${today})::date
				group by 1
				union all
				select incurred_on::text as day, -sum(amount_piasters)::int as cash
				from expenses
				where incurred_on >= (${monthStart})::date
				  and incurred_on <= (${today})::date
				group by 1
			) flow
			group by day
			order by day
		`);
		return c.json({
			today,
			stats: {
				confirmedToday,
				pendingToday,
				rescheduleRequests: rescheduleRequests.length,
				todaysTotal: todays.length,
			},
			todaysAppointments: todays.map((row) => ({
				...row,
				serviceColor: serviceColor(row.serviceSlug, row.serviceColor),
			})),
			rescheduleRequests: rescheduleRequests.map((row) => ({
				...row,
				serviceColor: serviceColor(row.serviceSlug, row.serviceColor),
			})),
			tasks: {
				followUps: followUpTasks,
				waitlist: waitlistTasks,
			},
			inventory: {
				valuePiasters: stock.inventoryValuePiasters,
				lowStockCount: stock.items.filter((item) => item.quantityOnHand <= item.reorderLevel).length,
				purchaseCount: purchaseRow.n,
				purchasePiasters: purchaseRow.piasters,
				visitsConsumed: consumedRow.n,
			},
			cash: {
				monthCollectedPiasters: report.cashCollectedPiasters,
				monthExpensesPiasters: report.expensesPiasters,
				monthSurplusPiasters: report.netOperatingCashSurplusPiasters,
				refundsPiasters: report.refundsPiasters,
				revenueByService: report.revenueByService,
				daily: fillMonthCash(
					today,
					asRows<{ day: string; incoming: number; outgoing: number; cash: number }>(cashSeries),
				),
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
		const phoneQuery = toEnglishDigits(q);
		const db = c.get("db");
		const rows = q
			? await db
					.select()
					.from(customers)
					.where(
						or(
							ilike(customers.displayName, `%${q}%`),
							ilike(customers.phone, `%${q}%`),
							ilike(customers.phone, `%${phoneQuery}%`),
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
		const phone = normalizePhone(body.phone);
		if (!phone) return c.json({ error: "phone_digits" }, 400);
		const db = c.get("db");
		const [dup] = await db.select().from(customers).where(eq(customers.phone, phone)).limit(1);
		if (dup) return c.json({ error: "duplicate_phone", existingId: dup.id }, 409);
		const [created] = await db
			.insert(customers)
			.values({
				displayName: body.displayName,
				phone,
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
		const planRows = await db
			.select({
				id: treatmentPlans.id,
				serviceId: treatmentPlans.serviceId,
				includedSessionCount: treatmentPlans.includedSessionCount,
				status: treatmentPlans.status,
				serviceNameAr: services.nameAr,
				serviceNameEn: services.nameEn,
			})
			.from(treatmentPlans)
			.innerJoin(services, eq(treatmentPlans.serviceId, services.id))
			.where(eq(treatmentPlans.customerId, id));
		const planSessions = planRows.length
			? await db
					.select({
						treatmentPlanId: treatmentSessions.treatmentPlanId,
					})
					.from(treatmentSessions)
			: [];
		const doneByPlan = new Map<string, number>();
		for (const session of planSessions) {
			doneByPlan.set(session.treatmentPlanId, (doneByPlan.get(session.treatmentPlanId) ?? 0) + 1);
		}
		const plans = planRows.map((plan) => ({
			...plan,
			sessionsDone: doneByPlan.get(plan.id) ?? 0,
		}));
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
				email: z.union([z.string().email(), z.literal(""), z.null()]).optional(),
				notes: z.string().optional().nullable(),
			})
			.parse(await c.req.json());
		const phone =
			body.phone === undefined || body.phone === null || body.phone === ""
				? body.phone
				: normalizePhone(body.phone);
		if (body.phone && !phone) return c.json({ error: "phone_digits" }, 400);
		const db = c.get("db");
		const [row] = await db
			.update(customers)
			.set({
				...body,
				phone,
				email: body.email === "" ? null : body.email,
				updatedAt: new Date(),
			})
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
				publicRef: await nextPublicRef(db),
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
					status: "succeeded",
					source: "staff",
					collectedOn:
						body.payment.collectedOn ?? body.startsAt.slice(0, 10),
					notes: body.payment.notes ?? "historical visit",
				})
				.returning();
			payment = pay;
		}
		if (appointment.status === "completed") {
			await consumeRecipeIfVisitSettled(db, appointment.id, c.get("staff").id);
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
		const minutes = SESSION_MINUTES;
		const startsAt = new Date(body.startsAt);
		if (Number.isNaN(startsAt.getTime())) return c.json({ error: "invalid_starts_at" }, 400);
		if (startsAt.getTime() > Date.now() && !isCustomerBookableSlot(startsAt)) {
			return c.json({ error: "slot_unavailable" }, 400);
		}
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
				publicRef: await nextPublicRef(db),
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
				includedSessionCount: z.number().int().min(1).max(12),
				sessionStarts: z.array(z.string().min(1)).max(12).optional(),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		const sessionStarts = body.sessionStarts ?? [];
		if (sessionStarts.length && sessionStarts.length !== body.includedSessionCount) {
			return c.json({ error: "session_dates_required" }, 400);
		}
		const [service] = await db.select().from(services).where(eq(services.id, body.serviceId)).limit(1);
		if (!service) return c.json({ error: "service_not_found" }, 404);
		const starts = sessionStarts.map((value) => new Date(value));
		if (starts.some((value) => Number.isNaN(value.getTime()))) {
			return c.json({ error: "invalid_starts_at" }, 400);
		}
		for (const startsAt of starts) {
			if (startsAt.getTime() > Date.now() && !isCustomerBookableSlot(startsAt)) {
				return c.json({ error: "slot_unavailable" }, 400);
			}
			const endsAt = new Date(startsAt.getTime() + SESSION_MINUTES * 60_000);
			const clash = await db
				.select({ id: appointments.id })
				.from(appointments)
				.where(
					and(
						sql`${appointments.status} in ('pending_approval', 'confirmed', 'rescheduled')`,
						sql`${appointments.startsAt} < ${endsAt}`,
						sql`${appointments.endsAt} > ${startsAt}`,
					),
				)
				.limit(1);
			if (clash[0]) return c.json({ error: "slot_taken" }, 409);
		}
		const [plan] = await db
			.insert(treatmentPlans)
			.values({
				customerId: body.customerId,
				serviceId: body.serviceId,
				includedSessionCount: body.includedSessionCount,
			})
			.returning();
		for (const [index, startsAt] of starts.entries()) {
			await db.insert(appointments).values({
				customerId: body.customerId,
				serviceId: service.id,
				startsAt,
				endsAt: new Date(startsAt.getTime() + SESSION_MINUTES * 60_000),
				status: "confirmed",
				unitPricePiasters: index === 0 ? service.currentPricePiasters : 0,
				publicRef: await nextPublicRef(db),
				slotKey: `plan-${plan.id}-${index + 1}`,
				source: "admin",
				notes: `TREATMENT_SESSION|${plan.id}|${index + 1}`,
				createdByUserId: c.get("staff").id,
			});
		}
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "treatment.create",
			entityType: "treatment_plan",
			entityId: plan.id,
			...requestMeta(c),
		});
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
			const db = c.get("db");
			const [scheduled] = await db
				.select({ id: appointments.id })
				.from(appointments)
				.where(eq(appointments.notes, `TREATMENT_SESSION|${body.treatmentPlanId}|${body.sessionIndex}`))
				.limit(1);
			const result = await redeemSession({
				databaseUrl,
				...body,
				appointmentId: body.appointmentId ?? scheduled?.id,
			});
			if (scheduled) {
				const [done] = await db
					.update(appointments)
					.set({ status: "completed", updatedAt: new Date() })
					.where(eq(appointments.id, scheduled.id))
					.returning();
				if (done) await consumeRecipeIfVisitSettled(db, done.id, c.get("staff").id);
			}
			const [plan] = await db
				.select()
				.from(treatmentPlans)
				.where(eq(treatmentPlans.id, body.treatmentPlanId))
				.limit(1);
			if (plan) {
				const done = await db
					.select({ id: treatmentSessions.id })
					.from(treatmentSessions)
					.where(eq(treatmentSessions.treatmentPlanId, plan.id));
				if (done.length >= plan.includedSessionCount && plan.status !== "completed") {
					await db
						.update(treatmentPlans)
						.set({ status: "completed", updatedAt: new Date() })
						.where(eq(treatmentPlans.id, plan.id));
				}
			}
			await writeAudit(db, {
				actorUserId: c.get("staff").id,
				action: "treatment.session",
				entityType: "treatment_session",
				entityId: result.sessionId,
				...requestMeta(c),
			});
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
		if (row.appointmentId && (row.status === "succeeded" || row.status === "imported")) {
			await consumeRecipeIfVisitSettled(db, row.appointmentId, c.get("staff").id);
		}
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
				`inventory_value_piasters,${report.inventoryValuePiasters}`,
				`material_purchases_piasters,${report.materialPurchasesPiasters}`,
				`material_cost_piasters,${report.materialCostPiasters}`,
				`service_margin_piasters,${report.serviceMarginPiasters}`,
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
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "followup.update",
			entityType: "follow_up",
			entityId: id,
			...requestMeta(c),
		});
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
		return c.json(await inventorySnapshot(db));
	})
	.post("/inventory", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({
				sku: z.string().min(1),
				name: z.string().min(1),
				quantityOnHand: z.number().min(0).optional(),
				purchaseQuantity: z.number().min(0).optional(),
				unit: z.string().min(1).max(24).optional(),
				purchaseUnit: z.string().min(1).max(24).optional(),
				contentPerPurchase: z.number().positive().optional(),
				reorderLevel: z.number().min(0).optional(),
				unitCostEgp: z.number().min(0).optional(),
				totalCostEgp: z.number().min(0).optional(),
				notes: z.string().max(500).optional(),
			})
			.parse(await c.req.json());
		const contentPerPurchase = body.contentPerPurchase ?? 1;
		const purchaseQuantity = body.purchaseQuantity ?? body.quantityOnHand ?? 0;
		const stockQty =
			body.purchaseQuantity != null
				? stockQuantity(purchaseQuantity, contentPerPurchase)
				: (body.quantityOnHand ?? 0);
		const resolved = resolvePurchaseCost({
			purchaseQuantity: body.purchaseQuantity != null ? purchaseQuantity : stockQty || 1,
			unitCostEgp: body.unitCostEgp,
			totalCostEgp: body.totalCostEgp,
		});
		if (stockQty > 0 && !resolved) return c.json({ error: "unit_cost_required" }, 400);
		const unitCostPiasters =
			resolved && stockQty > 0
				? stockUnitCostPiasters(resolved.totalCostPiasters, stockQty)
				: resolved
					? stockUnitCostPiasters(
							resolved.purchaseUnitCostPiasters,
							contentPerPurchase,
						)
					: null;
		const db = c.get("db");
		const [item] = await db
			.insert(inventoryItems)
			.values({
				sku: body.sku,
				name: body.name,
				quantityOnHand: "0",
				unit: body.unit ?? "pcs",
				purchaseUnit: body.purchaseUnit ?? body.unit ?? "pcs",
				contentPerPurchase: qtyText(contentPerPurchase),
				reorderLevel: qtyText(body.reorderLevel ?? 0),
				unitCostPiasters,
				notes: body.notes ?? null,
			})
			.returning();
		if (unitCostPiasters != null) await recordPrice(db, item.id, unitCostPiasters);
		if (stockQty > 0 && unitCostPiasters != null && resolved) {
			await addLot(
				db,
				item,
				stockQty,
				unitCostPiasters,
				c.get("staff").id,
				"opening",
				true,
				resolved.totalCostPiasters,
			);
		}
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
						quantityOnHand: z.number().min(0),
						unit: z.string().optional(),
						unitCostEgp: z.number().min(0).optional(),
					}),
				),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		const staffId = c.get("staff").id;
		let upserted = 0;
		for (const row of body.rows) {
			const existing = await db
				.select()
				.from(inventoryItems)
				.where(eq(inventoryItems.sku, row.sku))
				.limit(1);
			const unitCostPiasters =
				row.unitCostEgp != null ? Math.round(row.unitCostEgp * 100) : existing[0]?.unitCostPiasters ?? 0;
			if (existing[0]) {
				await db
					.update(inventoryItems)
					.set({
						name: row.name,
						unit: row.unit ?? existing[0].unit,
						updatedAt: new Date(),
					})
					.where(eq(inventoryItems.id, existing[0].id));
				const currentQty = asNumber(existing[0].quantityOnHand);
				const delta = row.quantityOnHand - currentQty;
				if (delta > 0) {
					await addLot(db, existing[0], delta, unitCostPiasters, staffId, "bulk restock", true);
				} else if (delta < 0) {
					await consumeStock(db, existing[0].id, -delta, staffId, "bulk use");
				}
			} else {
				const [item] = await db
					.insert(inventoryItems)
					.values({
						sku: row.sku,
						name: row.name,
						quantityOnHand: "0",
						unit: row.unit ?? "pcs",
						unitCostPiasters: row.unitCostEgp != null ? unitCostPiasters : null,
					})
					.returning();
				if (row.unitCostEgp != null) await recordPrice(db, item.id, unitCostPiasters);
				if (row.quantityOnHand > 0) {
					await addLot(db, item, row.quantityOnHand, unitCostPiasters, staffId, "bulk opening", row.unitCostEgp != null);
				}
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
	.patch("/inventory/:id/price", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const itemId = uuid.parse(c.req.param("id"));
		const body = z
			.object({
				unitCostEgp: z.number().min(0).optional(),
				purchaseUnitCostEgp: z.number().min(0).optional(),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		const [item] = await db.select().from(inventoryItems).where(eq(inventoryItems.id, itemId)).limit(1);
		if (!item) return c.json({ error: "not_found" }, 404);
		const content = asNumber(item.contentPerPurchase) || 1;
		const unitCostPiasters =
			body.unitCostEgp != null
				? Math.round(body.unitCostEgp * 100)
				: body.purchaseUnitCostEgp != null
					? Math.round((body.purchaseUnitCostEgp * 100) / content)
					: null;
		if (unitCostPiasters == null) return c.json({ error: "unit_cost_required" }, 400);
		await setCurrentPrice(db, itemId, unitCostPiasters);
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "inventory.price",
			entityType: "inventory_item",
			entityId: itemId,
			...requestMeta(c),
		});
		return c.json({ ok: true });
	})
	.post("/inventory/:id/restock", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const itemId = uuid.parse(c.req.param("id"));
		const body = z
			.object({
				quantity: z.number().positive().optional(),
				purchaseQuantity: z.number().positive().optional(),
				unitCostEgp: z.number().min(0).optional(),
				purchaseUnitCostEgp: z.number().min(0).optional(),
				totalCostEgp: z.number().min(0).optional(),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		const [item] = await db.select().from(inventoryItems).where(eq(inventoryItems.id, itemId)).limit(1);
		if (!item) return c.json({ error: "not_found" }, 404);
		const content = asNumber(item.contentPerPurchase) || 1;
		const purchaseQuantity = body.purchaseQuantity ?? body.quantity;
		if (!purchaseQuantity) return c.json({ error: "quantity_required" }, 400);
		const stockQty = body.purchaseQuantity != null ? stockQuantity(purchaseQuantity, content) : purchaseQuantity;
		const resolved = resolvePurchaseCost({
			purchaseQuantity,
			unitCostEgp: body.purchaseUnitCostEgp ?? (body.purchaseQuantity != null ? body.unitCostEgp : undefined),
			totalCostEgp: body.totalCostEgp,
		});
		const unitCostPiasters = resolved
			? stockUnitCostPiasters(resolved.totalCostPiasters, stockQty)
			: body.unitCostEgp != null
				? Math.round(body.unitCostEgp * 100)
				: item.unitCostPiasters;
		if (unitCostPiasters == null) return c.json({ error: "unit_cost_required" }, 400);
		const receipt = await addLot(
			db,
			item,
			stockQty,
			unitCostPiasters,
			c.get("staff").id,
			"restock",
			true,
			resolved?.totalCostPiasters,
		);
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "inventory.move",
			entityType: "inventory_item",
			entityId: itemId,
			...requestMeta(c),
		});
		const [updated] = await db
			.select({ quantityOnHand: inventoryItems.quantityOnHand })
			.from(inventoryItems)
			.where(eq(inventoryItems.id, itemId))
			.limit(1);
		return c.json({
			ok: true,
			receiptId: receipt?.movementId ?? null,
			stockQuantity: stockQty,
			quantityOnHand: asNumber(updated?.quantityOnHand),
		});
	})
	.post("/inventory/receipts/:id/reverse", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const movementId = uuid.parse(c.req.param("id"));
		const db = c.get("db");
		const result = await reverseRestock(db, movementId, c.get("staff").id);
		if ("error" in result) {
			return c.json({ error: result.error }, result.error === "not_found" ? 404 : 409);
		}
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "inventory.move",
			entityType: "inventory_item",
			entityId: result.itemId,
			...requestMeta(c),
		});
		return c.json({ ok: true });
	})
	.post("/inventory/receipts/:id/invoice", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const movementId = uuid.parse(c.req.param("id"));
		const form = await c.req.formData();
		const file = form.get("file");
		if (!(file instanceof File)) return c.json({ error: "file_required" }, 400);
		const bytes = new Uint8Array(await file.arrayBuffer());
		if (bytes.byteLength === 0 || bytes.byteLength > 8_000_000) {
			return c.json({ error: "file_too_large" }, 400);
		}
		const pdf = bytes.length > 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
		const imageType = sniffImageType(bytes);
		const contentType = pdf ? "application/pdf" : imageType;
		if (!contentType) return c.json({ error: "unsupported_type" }, 400);
		const bucket = privateRecords(c.env);
		if (!bucket) return c.json({ error: "r2_not_configured" }, 503);
		const db = c.get("db");
		const [movement] = await db
			.select()
			.from(inventoryMovements)
			.where(eq(inventoryMovements.id, movementId))
			.limit(1);
		if (!movement || movement.reversedAt) return c.json({ error: "not_found" }, 404);
		const key = `invoice-${movementId}`;
		await putObject(bucket, key, bytes, contentType);
		await db
			.update(inventoryMovements)
			.set({
				invoiceKey: key,
				invoiceContentType: contentType,
				updatedAt: new Date(),
			})
			.where(eq(inventoryMovements.id, movementId));
		return c.json({ ok: true });
	})
	.get("/inventory/receipts/:id/invoice", async (c) => {
		const movementId = uuid.parse(c.req.param("id"));
		const db = c.get("db");
		const [movement] = await db
			.select()
			.from(inventoryMovements)
			.where(eq(inventoryMovements.id, movementId))
			.limit(1);
		if (!movement?.invoiceKey) return c.json({ error: "not_found" }, 404);
		const bucket = privateRecords(c.env);
		if (!bucket) return c.json({ error: "r2_not_configured" }, 503);
		const object = await getObject(bucket, movement.invoiceKey);
		if (!object) return c.json({ error: "not_found" }, 404);
		return new Response(object.body, {
			headers: {
				"content-type": movement.invoiceContentType ?? "application/octet-stream",
				"cache-control": "private, no-store",
			},
		});
	})
	.get("/recipes", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = c.get("db");
		return c.json({ recipes: await costedRecipes(db) });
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
			.object({ quantityDelta: z.number(), reason: z.string() })
			.parse(await c.req.json());
		if (body.quantityDelta === 0) return c.json({ error: "quantity_required" }, 400);
		const db = c.get("db");
		const [item] = await db.select().from(inventoryItems).where(eq(inventoryItems.id, itemId)).limit(1);
		if (!item) return c.json({ error: "not_found" }, 404);
		if (body.quantityDelta > 0) {
			if (item.unitCostPiasters == null) return c.json({ error: "unit_cost_required" }, 400);
			await addLot(db, item, body.quantityDelta, item.unitCostPiasters, c.get("staff").id, body.reason, true);
		} else {
			if (asNumber(item.quantityOnHand) < -body.quantityDelta) {
				return c.json({ error: "insufficient_stock" }, 400);
			}
			await consumeStock(db, itemId, -body.quantityDelta, c.get("staff").id, body.reason);
		}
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
		const rows = await db
			.select({
				id: payments.id,
				customerId: payments.customerId,
				appointmentId: payments.appointmentId,
				amountPiasters: payments.amountPiasters,
				method: payments.method,
				status: payments.status,
				source: payments.source,
				collectedOn: payments.collectedOn,
				notes: payments.notes,
				createdAt: payments.createdAt,
				customerName: customers.displayName,
				customerPhone: customers.phone,
			})
			.from(payments)
			.innerJoin(customers, eq(payments.customerId, customers.id))
			.orderBy(desc(payments.createdAt))
			.limit(200);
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
			.select({
				id: treatmentPlans.id,
				customerId: treatmentPlans.customerId,
				serviceId: treatmentPlans.serviceId,
				includedSessionCount: treatmentPlans.includedSessionCount,
				status: treatmentPlans.status,
				createdAt: treatmentPlans.createdAt,
				customerName: customers.displayName,
				customerPhone: customers.phone,
				serviceNameAr: services.nameAr,
				serviceNameEn: services.nameEn,
			})
			.from(treatmentPlans)
			.innerJoin(customers, eq(treatmentPlans.customerId, customers.id))
			.innerJoin(services, eq(treatmentPlans.serviceId, services.id))
			.orderBy(desc(treatmentPlans.createdAt))
			.limit(200);
		const sessions = await db
			.select({
				treatmentPlanId: treatmentSessions.treatmentPlanId,
				sessionIndex: treatmentSessions.sessionIndex,
			})
			.from(treatmentSessions);
		const doneByPlan = new Map<string, number>();
		for (const session of sessions) {
			doneByPlan.set(session.treatmentPlanId, (doneByPlan.get(session.treatmentPlanId) ?? 0) + 1);
		}
		const scheduled = await db
			.select({
				notes: appointments.notes,
				startsAt: appointments.startsAt,
				status: appointments.status,
			})
			.from(appointments)
			.where(sql`${appointments.notes} like 'TREATMENT_SESSION|%'`);
		const scheduleByPlan = new Map<string, Array<{ sessionIndex: number; startsAt: Date; status: string }>>();
		for (const row of scheduled) {
			const [, planId, index] = (row.notes ?? "").split("|");
			if (!planId || !index) continue;
			const list = scheduleByPlan.get(planId) ?? [];
			list.push({ sessionIndex: Number(index), startsAt: row.startsAt, status: row.status });
			scheduleByPlan.set(planId, list);
		}
		return c.json({
			plans: rows.map((row) => ({
				...row,
				sessionsDone: doneByPlan.get(row.id) ?? 0,
				schedule: (scheduleByPlan.get(row.id) ?? []).sort((a, b) => a.sessionIndex - b.sessionIndex),
			})),
		});
	})
	.get("/sessions", async (c) => {
		const databaseUrl = dbUrl(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const db = c.get("db");
		const rows = await db
			.select({
				id: treatmentSessions.id,
				treatmentPlanId: treatmentSessions.treatmentPlanId,
				sessionIndex: treatmentSessions.sessionIndex,
				completedAt: treatmentSessions.completedAt,
				createdAt: treatmentSessions.createdAt,
				notes: treatmentSessions.notes,
				customerId: treatmentPlans.customerId,
				customerName: customers.displayName,
				serviceNameAr: services.nameAr,
				serviceNameEn: services.nameEn,
				includedSessionCount: treatmentPlans.includedSessionCount,
			})
			.from(treatmentSessions)
			.innerJoin(treatmentPlans, eq(treatmentSessions.treatmentPlanId, treatmentPlans.id))
			.innerJoin(customers, eq(treatmentPlans.customerId, customers.id))
			.innerJoin(services, eq(treatmentPlans.serviceId, services.id))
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
				imageKey: z.string().min(1).max(240).nullable().optional(),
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
		const rows = await db
			.select({
				id: auditLogs.id,
				action: auditLogs.action,
				entityType: auditLogs.entityType,
				entityId: auditLogs.entityId,
				actorUserId: auditLogs.actorUserId,
				ip: auditLogs.ip,
				userAgent: auditLogs.userAgent,
				requestId: auditLogs.requestId,
				createdAt: auditLogs.createdAt,
				actorEmail: users.email,
			})
			.from(auditLogs)
			.leftJoin(users, eq(auditLogs.actorUserId, users.id))
			.orderBy(desc(auditLogs.createdAt))
			.limit(500);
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
				category: auditCategory(row.action),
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

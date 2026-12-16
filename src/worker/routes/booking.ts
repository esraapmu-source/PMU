import { Hono } from "hono";
import { z } from "zod";
import {
	availableSlots,
	bookingStatusByToken,
	createBooking,
	joinWaitlist,
	listBookableServices,
	lookupBooking,
	mutateBooking,
} from "../booking/engine";
import { connectionStringFromEnv } from "../db/client";
import { verifyTurnstile } from "../security/turnstile";
import { WHATSAPP_TEMPLATES } from "../notify/outbox";
import { normalizePhone, phoneDigits, toEnglishDigits } from "../../shared/phone";

const bookingBody = z.object({
	serviceId: z.string().uuid(),
	startsAt: z.string(),
	name: z.string().min(1).max(120),
	phone: z.string().min(8).max(32),
	email: z.string().email().optional(),
	locale: z.enum(["ar", "en"]).default("en"),
	consentTreatment: z.boolean(),
	consentPolicy: z.boolean(),
	turnstileToken: z.string().optional(),
	idempotencyKey: z.string().min(8).max(120),
});

export const bookingRoutes = new Hono<{ Bindings: Env }>()
	.get("/services", async (c) => {
		const databaseUrl = connectionStringFromEnv(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const services = await listBookableServices(databaseUrl);
		return c.json({ services });
	})
	.get("/slots", async (c) => {
		const databaseUrl = connectionStringFromEnv(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const serviceId = c.req.query("serviceId");
		const dateIso = c.req.query("date");
		if (!serviceId || !dateIso) return c.json({ error: "invalid_query" }, 400);
		const day = await availableSlots({ databaseUrl, serviceId, dateIso });
		return c.json(day);
	})
	.post("/waitlist", async (c) => {
		const databaseUrl = connectionStringFromEnv(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const parsed = z
			.object({
				serviceId: z.string().uuid(),
				dateIso: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
				name: z.string().min(1).max(120),
				phone: z.string().min(8).max(32),
				email: z.string().email().optional(),
				locale: z.enum(["ar", "en"]).default("en"),
				turnstileToken: z.string().optional(),
			})
			.safeParse(await c.req.json());
		if (!parsed.success) return c.json({ error: "invalid_body" }, 400);
		const phone = normalizePhone(parsed.data.phone);
		if (!phone) return c.json({ error: "phone_digits" }, 400);
		const ip = c.req.header("cf-connecting-ip") ?? c.req.header("x-forwarded-for") ?? null;
		const turnstileOk = await verifyTurnstile(c.env, parsed.data.turnstileToken, ip);
		if (!turnstileOk) return c.json({ error: "turnstile_failed" }, 403);
		try {
			const result = await joinWaitlist({ databaseUrl, ...parsed.data, phone });
			return c.json(result, result.already ? 200 : 201);
		} catch (error) {
			const code = (error as { code?: string }).code ?? "waitlist_failed";
			return c.json({ error: code }, code === "day_not_full" ? 409 : 400);
		}
	})
	.get("/templates/whatsapp", (c) => c.json({ templates: WHATSAPP_TEMPLATES }))
	.post("/lookup", async (c) => {
		const databaseUrl = connectionStringFromEnv(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({
				publicRef: z.string().min(4).max(32),
				phone: z.string().min(8).max(32),
			})
			.safeParse(await c.req.json());
		if (!body.success) return c.json({ error: "invalid_body" }, 400);
		const phone = normalizePhone(body.data.phone);
		if (!phone) return c.json({ error: "phone_digits" }, 400);
		const publicRef = toEnglishDigits(body.data.publicRef).trim();
		const appointment = await lookupBooking({
			databaseUrl,
			publicRef: /^\d+$/.test(phoneDigits(publicRef)) ? phoneDigits(publicRef) : publicRef,
			phone,
		});
		if (!appointment) return c.json({ error: "not_found" }, 404);
		return c.json({ appointment });
	})
	.get("/status", async (c) => {
		const databaseUrl = connectionStringFromEnv(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const token = c.req.query("token");
		if (!token || token.length < 16) return c.json({ error: "invalid_token" }, 400);
		const appointment = await bookingStatusByToken({ databaseUrl, rawToken: token });
		if (!appointment) return c.json({ error: "not_found" }, 404);
		return c.json({ appointment });
	})
	.post("/", async (c) => {
		const databaseUrl = connectionStringFromEnv(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const parsed = bookingBody.safeParse(await c.req.json());
		if (!parsed.success) return c.json({ error: "invalid_body" }, 400);
		const phone = normalizePhone(parsed.data.phone);
		if (!phone) return c.json({ error: "phone_digits" }, 400);
		const ip = c.req.header("cf-connecting-ip") ?? c.req.header("x-forwarded-for") ?? null;
		const turnstileOk = await verifyTurnstile(c.env, parsed.data.turnstileToken, ip);
		if (!turnstileOk) return c.json({ error: "turnstile_failed" }, 403);
		try {
			const result = await createBooking({
				databaseUrl,
				...parsed.data,
				phone,
				ip: ip ?? undefined,
			});
			return c.json(result, result.replay ? 200 : 201);
		} catch (error) {
			const code = (error as { code?: string }).code ?? "booking_failed";
			const status =
				code === "slot_taken" ? 409 : code === "rate_limited" ? 429 : code === "consent_required" ? 400 : 400;
			return c.json({ error: code }, status);
		}
	})
	.post("/manage", async (c) => {
		const databaseUrl = connectionStringFromEnv(c.env);
		if (!databaseUrl) return c.json({ error: "database_not_configured" }, 503);
		const body = z
			.object({
				token: z.string().min(16),
				action: z.enum(["cancel", "reschedule"]),
				startsAt: z.string().optional(),
			})
			.safeParse(await c.req.json());
		if (!body.success) return c.json({ error: "invalid_body" }, 400);
		try {
			const result = await mutateBooking({
				databaseUrl,
				rawToken: body.data.token,
				action: body.data.action,
				startsAt: body.data.startsAt,
			});
			return c.json(result);
		} catch (error) {
			const code = (error as { code?: string }).code ?? "manage_failed";
			return c.json({ error: code }, code === "token_invalid" ? 401 : 400);
		}
	});

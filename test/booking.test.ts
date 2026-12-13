import { env, SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { readBinding } from "../src/worker/bindings";
import { createBooking } from "../src/worker/booking/engine";
import { sha256Hex } from "../src/worker/crypto/tokens";
import { publicConfigSchema } from "../src/worker/routes/public";

describe("public booking API", () => {
	it("does not trust frontend-only availability: missing consent is rejected", async () => {
		const response = await SELF.fetch("https://example.com/api/public/booking", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				serviceId: "11111111-1111-1111-1111-111111111111",
				startsAt: "2099-01-01T10:00:00.000Z",
				name: "Test",
				phone: "01000000000",
				locale: "ar",
				consentTreatment: false,
				consentPolicy: true,
				turnstileToken: "XXXX.DUMMY.TOKEN",
				idempotencyKey: "abc12345",
			}),
		});
		expect([400, 503]).toContain(response.status);
	});

	it("keeps DATABASE_URL out of public config", () => {
		const parsed = publicConfigSchema.parse({
			clerkPublishableKey: null,
			defaultLocale: "en",
			timezone: "Africa/Cairo",
			currency: "EGP",
			ownerEmail: "Esraapmu@gmail.com",
			adminRegistration: "disabled",
		});
		expect(JSON.stringify(parsed)).not.toMatch(/DATABASE_URL|postgres/i);
	});
});

describe("concurrent booking (Neon test branch)", () => {
	it("allows only one overlapping appointment through the transaction", async () => {
		const testUrl = readBinding(env, "DATABASE_URL_TEST");
		if (!testUrl) return;

		const { withPg } = await import("../src/worker/db/client");
		const serviceId = await withPg(testUrl, async (sql) => {
			const services = await sql.query(
				`select id from services where slug = 'microblading' and booking_enabled = true limit 1`,
			);
			return services.rows[0]?.id as string | undefined;
		});
		if (!serviceId) return;

		const startsAt = `2099-06-01T12:00:00.000Z`;
		await withPg(testUrl, async (sql) => {
			await sql.query(`delete from appointments where starts_at = $1::timestamptz`, [startsAt]);
		});

		const attempts = await Promise.allSettled([
			createBooking({
				databaseUrl: testUrl,
				serviceId,
				startsAt,
				name: "A",
				phone: "01111111111",
				locale: "ar",
				consentTreatment: true,
				consentPolicy: true,
				idempotencyKey: crypto.randomUUID(),
			}),
			createBooking({
				databaseUrl: testUrl,
				serviceId,
				startsAt,
				name: "B",
				phone: "01222222222",
				locale: "ar",
				consentTreatment: true,
				consentPolicy: true,
				idempotencyKey: crypto.randomUUID(),
			}),
		]);
		const ok = attempts.filter((item) => item.status === "fulfilled").length;
		const conflict = attempts.filter(
			(item) =>
				item.status === "rejected" &&
				(item.reason as { code?: string })?.code === "slot_taken",
		).length;
		expect(ok).toBe(1);
		expect(conflict).toBeGreaterThanOrEqual(1);
	});

	it("replays the same idempotency key instead of inserting twice", async () => {
		const testUrl = readBinding(env, "DATABASE_URL_TEST");
		if (!testUrl) return;
		const { withPg } = await import("../src/worker/db/client");
		const serviceId = await withPg(testUrl, async (sql) => {
			const services = await sql.query(`select id from services where slug = 'correction' limit 1`);
			return services.rows[0]?.id as string | undefined;
		});
		if (!serviceId) return;
		const key = crypto.randomUUID();
		const startsAt = `2099-08-${String(10 + Math.floor(Math.random() * 18)).padStart(2, "0")}T12:00:00.000Z`;
		const first = await createBooking({
			databaseUrl: testUrl,
			serviceId,
			startsAt,
			name: "Idem",
			phone: "01333333333",
			locale: "en",
			consentTreatment: true,
			consentPolicy: true,
			idempotencyKey: key,
		});
		const second = await createBooking({
			databaseUrl: testUrl,
			serviceId,
			startsAt,
			name: "Idem",
			phone: "01333333333",
			locale: "en",
			consentTreatment: true,
			consentPolicy: true,
			idempotencyKey: key,
		});
		expect(second.replay).toBe(true);
		expect(second.appointmentId).toBe(first.appointmentId);
	});
});

describe("token hashing", () => {
	it("stores 64-character hex hashes", async () => {
		const hash = await sha256Hex("secret-token");
		expect(hash).toHaveLength(64);
		expect(hash).not.toBe("secret-token");
	});
});

import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

describe("authorization and injection surfaces", () => {
	it("blocks private admin ops without Clerk", async () => {
		for (const path of [
			"/api/admin/customers",
			"/api/admin/reports",
			"/api/admin/calendar",
			"/api/admin/usage",
			"/api/admin/records/secret.jpg",
		]) {
			const response = await SELF.fetch(`https://example.com${path}`);
			expect([401, 403, 503]).toContain(response.status);
		}
	});

	it("does not execute SQL from booking JSON", async () => {
		const response = await SELF.fetch("https://example.com/api/public/booking", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				serviceId: "11111111-1111-1111-1111-111111111111",
				startsAt: "2099-01-01T10:00:00.000Z",
				name: "Robert'); DROP TABLE appointments;--",
				phone: "01000000001",
				locale: "ar",
				consentTreatment: true,
				consentPolicy: true,
				turnstileToken: "XXXX.DUMMY.TOKEN",
				idempotencyKey: "injection-test-key",
			}),
		});
		expect(response.status).not.toBe(500);
		const health = await SELF.fetch("https://example.com/api/health");
		expect(health.status).toBe(200);
	});

	it("keeps private media off the public CDN", async () => {
		const response = await SELF.fetch("https://example.com/cdn/private/x");
		expect(response.status).toBe(404);
	});

	it("serves booking HTML without leaking tokens in markup", async () => {
		const response = await SELF.fetch("https://example.com/book");
		const html = await response.text();
		expect(html.toLowerCase()).not.toContain("sk_live");
		expect(html).not.toMatch(/DATABASE_URL/);
	});
});

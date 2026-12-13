import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { decideStaffAccess } from "../src/worker/auth/access";
import { publicConfigSchema } from "../src/worker/routes/public";

describe("authorization decisions", () => {
	it("never grants owner from a client-submitted email or role", () => {
		const decision = decideStaffAccess({
			clerkUserId: "user_stranger",
			ownerClerkUserId: "user_owner_test",
			existing: null,
		});
		expect(decision.type).toBe("forbidden");
	});

	it("bootstraps only when the verified Clerk user ID matches the provisioned owner id", () => {
		const decision = decideStaffAccess({
			clerkUserId: "user_owner_test",
			ownerClerkUserId: "user_owner_test",
			existing: null,
		});
		expect(decision.type).toBe("bootstrap-owner");
	});

	it("allows an existing active system owner", () => {
		const decision = decideStaffAccess({
			clerkUserId: "user_owner_test",
			ownerClerkUserId: "user_owner_test",
			existing: {
				id: "11111111-1111-1111-1111-111111111111",
				clerkUserId: "user_owner_test",
				roleSlug: "owner",
				isActive: true,
				isSystemOwner: true,
				email: "esraapmu@gmail.com",
			},
		});
		expect(decision.type).toBe("allow");
	});

	it("rejects staff even if they send owner as a UI role", () => {
		const decision = decideStaffAccess({
			clerkUserId: "user_staff",
			ownerClerkUserId: "user_owner_test",
			existing: {
				id: "22222222-2222-2222-2222-222222222222",
				clerkUserId: "user_staff",
				roleSlug: "staff",
				isActive: true,
				isSystemOwner: false,
				email: "staff@example.com",
			},
		});
		expect(decision).toEqual({ type: "forbidden", reason: "not_owner" });
	});
});

describe("private API authentication", () => {
	it("rejects /api/admin/me without a verified Clerk identity", async () => {
		const response = await SELF.fetch("https://example.com/api/admin/me");
		expect([401, 503]).toContain(response.status);
		const body = (await response.json()) as { error?: string };
		expect(body.error).not.toBe("ok");
	});

	it("ignores client-submitted email and role on private APIs", async () => {
		const response = await SELF.fetch("https://example.com/api/admin/me", {
			method: "GET",
			headers: {
				"Content-Type": "application/json",
				"X-Role": "owner",
				"X-Email": "Esraapmu@gmail.com",
			},
		});
		expect(response.status).not.toBe(200);
	});

	it("bootstraps the owner only from the provisioned Clerk user ID", async () => {
		const response = await SELF.fetch("https://example.com/api/admin/me", {
			headers: {
				"x-test-clerk-user-id": "user_owner_test",
				"x-test-clerk-email": "Esraapmu@gmail.com",
			},
		});
		expect([200, 503]).toContain(response.status);
		if (response.status === 200) {
			const body = (await response.json()) as {
				role?: string;
				isSystemOwner?: boolean;
			};
			expect(body.role).toBe("owner");
			expect(body.isSystemOwner).toBe(true);
		}
	});

	it("does not offer public admin registration", async () => {
		const response = await SELF.fetch("https://example.com/api/admin/register", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				email: "Esraapmu@gmail.com",
				role: "owner",
			}),
		});
		expect(response.status).toBe(403);
		const body = (await response.json()) as { error?: string };
		expect(body.error).toBe("admin_registration_disabled");
	});
});

describe("public config", () => {
	it("never exposes DATABASE_URL to the browser", async () => {
		const response = await SELF.fetch("https://example.com/api/public/config");
		expect(response.status).toBe(200);
		const json: unknown = await response.json();
		const parsed = publicConfigSchema.parse(json);
		expect(parsed.adminRegistration).toBe("disabled");
		expect(JSON.stringify(json)).not.toMatch(/DATABASE_URL/i);
		expect(json).not.toHaveProperty("databaseUrl");
	});
});

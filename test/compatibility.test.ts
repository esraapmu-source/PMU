import { env } from "cloudflare:test";
import { createClerkClient } from "@clerk/backend";
import { clerkMiddleware } from "@clerk/hono";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { readBinding } from "../src/worker/bindings";
import { services } from "../src/worker/db/schema";

describe("Neon + Drizzle Workers compatibility", () => {
	it("loads the Cloudflare-compatible serverless driver and Drizzle schema", () => {
		expect(typeof neon).toBe("function");
		expect(services).toBeDefined();
		expect(services.id.name).toBe("id");
	});

	it("runs SELECT 1 when DATABASE_URL is configured", async () => {
		const databaseUrl = readBinding(env, "DATABASE_URL");
		if (!databaseUrl) {
			return;
		}

		const client = neon(databaseUrl);
		const db = drizzle(client);
		const rows = await db.execute(sql`select 1 as ok`);
		const first = Array.isArray(rows) ? rows[0] : rows.rows[0];
		expect(first).toBeTruthy();
	});
});

describe("Clerk Workers compatibility", () => {
	it("loads @clerk/backend and @clerk/hono in the Workers runtime", () => {
		expect(typeof createClerkClient).toBe("function");
		expect(typeof clerkMiddleware).toBe("function");
	});

	it("constructs a backend client when Clerk secrets are configured", () => {
		const secretKey = readBinding(env, "CLERK_SECRET_KEY");
		const publishableKey = readBinding(env, "CLERK_PUBLISHABLE_KEY");
		if (!secretKey || !publishableKey) {
			return;
		}

		const client = createClerkClient({
			secretKey,
			publishableKey,
		});
		expect(client.users).toBeDefined();
	});
});

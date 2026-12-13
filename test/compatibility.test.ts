import { env } from "cloudflare:test";
import { createClerkClient } from "@clerk/backend";
import { clerkMiddleware } from "@clerk/hono";
import { Client } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { readBinding } from "../src/worker/bindings";
import { connectionStringFromEnv, withPg } from "../src/worker/db/client";
import { services } from "../src/worker/db/schema";

describe("Hyperdrive + Drizzle Workers compatibility", () => {
	it("loads node-postgres and the Drizzle schema", () => {
		expect(typeof Client).toBe("function");
		expect(services).toBeDefined();
		expect(services.id.name).toBe("id");
	});

	it("runs SELECT 1 when a database URL or Hyperdrive binding is configured", async () => {
		const databaseUrl = connectionStringFromEnv(env) ?? readBinding(env, "DATABASE_URL_TEST");
		if (!databaseUrl) {
			return;
		}

		await withPg(databaseUrl, async (client) => {
			const db = drizzle(client);
			const rows = await db.execute(sql`select 1 as ok`);
			const first = Array.isArray(rows) ? rows[0] : rows.rows[0];
			expect(first).toBeTruthy();
		});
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

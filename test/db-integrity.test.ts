import { env } from "cloudflare:test";
import { drizzle } from "drizzle-orm/node-postgres";
import { getTableName, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { INITIAL_SERVICES, REQUIRED_TABLES } from "../src/shared/catalog";
import { readBinding } from "../src/worker/bindings";
import { schema } from "../src/worker/db/schema";
import { seedCatalog } from "../src/worker/db/seed";

describe("Drizzle schema coverage", () => {
	it("declares every required relation", () => {
		const names = Object.values(schema).map((table) => getTableName(table));
		for (const table of REQUIRED_TABLES) {
			expect(names).toContain(table);
		}
	});

	it("seeds exactly ten services and two Lip Blush entitlements in catalog data", () => {
		expect(INITIAL_SERVICES).toHaveLength(10);
		const lip = INITIAL_SERVICES.find((service) => service.slug === "lip-blush");
		expect(lip?.includedSessionCount).toBe(2);
		expect(lip?.priceEgp).toBe(2000);
	});
});

describe("Neon database integrity (test branch only)", () => {
	it("refuses to use DATABASE_URL when DATABASE_URL_TEST is missing", () => {
		if (readBinding(env, "DATABASE_URL") && !readBinding(env, "DATABASE_URL_TEST")) {
			throw new Error(
				"DATABASE_URL is set without DATABASE_URL_TEST. Refusing live integrity tests against a possibly production database.",
			);
		}
		expect(true).toBe(true);
	});

	it("seeds idempotently and rejects negative catalog prices", { timeout: 20_000 }, async () => {
		const testUrl = readBinding(env, "DATABASE_URL_TEST");
		if (!testUrl) {
			return;
		}

		const { withPg } = await import("../src/worker/db/client");
		await withPg(testUrl, async (client) => {
		const db = drizzle(client, { schema });
		const existing = await db.execute(sql`
			select to_regclass('public.services') as services
		`);
		const row = (Array.isArray(existing) ? existing[0] : existing.rows[0]) as
			| { services: string | null }
			| undefined;
		if (!row?.services) {
			return;
		}

		const first = await seedCatalog(db);
		const second = await seedCatalog(db);
		expect(first.services).toBe(10);
		expect(second.services).toBe(10);

		await expect(
			db.execute(sql`insert into services (
				category_id, slug, name_ar, name_en, current_price_piasters
			) values (
				(select id from service_categories limit 1),
				'negative-price',
				'x',
				'x',
				-1
			)`),
		).rejects.toBeTruthy();
		});
	});
});

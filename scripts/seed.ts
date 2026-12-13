import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { schema } from "../src/worker/db/schema";
import { seedCatalog } from "../src/worker/db/seed";

function parseDevVars(raw: string) {
	const values: Record<string, string> = {};
	for (const line of raw.split(/\r?\n/)) {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith("#")) continue;
		const eq = trimmed.indexOf("=");
		if (eq === -1) continue;
		values[trimmed.slice(0, eq)] = trimmed.slice(eq + 1);
	}
	return values;
}

async function loadEnvFile() {
	try {
		return parseDevVars(await readFile(".dev.vars", "utf8"));
	} catch {
		return {};
	}
}

const targetArg = process.argv.find((arg) => arg.startsWith("--target="));
const target = targetArg ? targetArg.slice("--target=".length) : "test";
const merged = { ...(await loadEnvFile()), ...process.env };

if (!["test", "development", "production"].includes(target)) {
	console.error(`Unknown seed target ${target}.`);
	process.exit(1);
}

if (target === "production") {
	if (merged.ALLOW_PRODUCTION_MIGRATE !== "I_UNDERSTAND") {
		console.error(
			"Production seed is disabled without ALLOW_PRODUCTION_MIGRATE=I_UNDERSTAND.",
		);
		process.exit(1);
	}
	if (merged.OWNER_APPROVE_PRODUCTION !== "I_APPROVE") {
		console.error(
			"Production seed requires OWNER_APPROVE_PRODUCTION=I_APPROVE from Esraapmu@gmail.com.",
		);
		process.exit(1);
	}
}

const databaseUrl =
	target === "test"
		? merged.DATABASE_URL_TEST
		: target === "development"
			? merged.DATABASE_URL_DEV
			: merged.DATABASE_URL;
if (!databaseUrl) {
	console.error(
		target === "test"
			? "DATABASE_URL_TEST is required for seeding the test branch."
			: target === "development"
				? "DATABASE_URL_DEV is required for development seed."
				: "DATABASE_URL is required for production seed.",
	);
	process.exit(1);
}

const db = drizzle(neon(databaseUrl), { schema });
const first = await seedCatalog(db);
const second = await seedCatalog(db);
if (first.services !== 10 || second.services !== 10) {
	console.error("Idempotent seed failed", first, second);
	process.exit(1);
}
console.log(`Seeded ${target}:`, second);

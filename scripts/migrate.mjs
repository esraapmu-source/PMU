import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

const DESTRUCTIVE =
	/\b(drop\s+table|drop\s+schema|truncate\s+table|drop\s+database)\b/i;

function parseDevVars(raw) {
	const values = {};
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
		const raw = await readFile(".dev.vars", "utf8");
		return parseDevVars(raw);
	} catch {
		return {};
	}
}

function splitSql(sql) {
	return sql
		.split("--> statement-breakpoint")
		.map((part) => part.trim())
		.filter(Boolean);
}

const targetArg = process.argv.find((arg) => arg.startsWith("--target="));
const target = targetArg ? targetArg.slice("--target=".length) : "test";
const fileEnv = await loadEnvFile();
const merged = { ...fileEnv, ...process.env };

const allowed = ["test", "development", "production"];
if (!allowed.includes(target)) {
	console.error(`Unknown migrate target ${target}. Use test, development, or production.`);
	process.exit(1);
}

let databaseUrl;
if (target === "test") {
	databaseUrl = merged.DATABASE_URL_TEST;
	if (!databaseUrl) {
		console.error(
			"DATABASE_URL_TEST is required. Create a Neon branch and put its URL in .dev.vars. Refusing DATABASE_URL to avoid production writes.",
		);
		process.exit(1);
	}
} else if (target === "development") {
	databaseUrl = merged.DATABASE_URL_DEV;
	if (!databaseUrl) {
		console.error(
			"DATABASE_URL_DEV is required for --target=development. Use a non-production Neon branch.",
		);
		process.exit(1);
	}
} else {
	if (merged.ALLOW_PRODUCTION_MIGRATE !== "I_UNDERSTAND") {
		console.error(
			"Production migrations are disabled. Set ALLOW_PRODUCTION_MIGRATE=I_UNDERSTAND only when the owner has approved production work.",
		);
		process.exit(1);
	}
	if (merged.OWNER_APPROVE_PRODUCTION !== "I_APPROVE") {
		console.error(
			"Production migrations also require OWNER_APPROVE_PRODUCTION=I_APPROVE from Esraapmu@gmail.com.",
		);
		process.exit(1);
	}
	databaseUrl = merged.DATABASE_URL;
	if (!databaseUrl) {
		console.error("DATABASE_URL is required for --target=production.");
		process.exit(1);
	}
}

const drizzleDir = path.resolve("drizzle");
const files = (await readdir(drizzleDir))
	.filter((name) => name.endsWith(".sql"))
	.sort();

const sql = neon(databaseUrl);

await sql.query(
	`CREATE TABLE IF NOT EXISTS schema_migrations (
		filename text PRIMARY KEY,
		applied_at timestamptz NOT NULL DEFAULT now()
	)`,
	[],
);

for (const file of files) {
	const contents = await readFile(path.join(drizzleDir, file), "utf8");
	if (DESTRUCTIVE.test(contents)) {
		console.error(`Refusing ${file}: contains destructive SQL.`);
		process.exit(1);
	}
	const applied = await sql.query(
		"SELECT filename FROM schema_migrations WHERE filename = $1",
		[file],
	);
	if (Array.isArray(applied) && applied.length > 0) {
		console.log(`Skipping ${file} (already applied).`);
		continue;
	}
	const statements = splitSql(contents);
	for (const statement of statements) {
		await sql.query(statement, []);
	}
	await sql.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [file]);
	console.log(`Applied ${file} (${statements.length} statements) to ${target}.`);
}

import { readFile, writeFile } from "node:fs/promises";

function parseEnv(raw) {
	const values = {};
	for (const line of raw.split(/\r?\n/)) {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith("#")) continue;
		const eq = trimmed.indexOf("=");
		if (eq === -1) continue;
		let value = trimmed.slice(eq + 1).trim();
		if (
			(value.startsWith('"') && value.endsWith('"')) ||
			(value.startsWith("'") && value.endsWith("'"))
		) {
			value = value.slice(1, -1);
		}
		values[trimmed.slice(0, eq)] = value;
	}
	return values;
}

const mode = process.argv[2];
if (!["production", "test", "development"].includes(mode)) {
	console.error("Usage: node scripts/sync-dev-vars-from-neon.mjs <production|test|development>");
	process.exit(1);
}

const neonEnv = parseEnv(await readFile(".env.local", "utf8"));
const url = neonEnv.DATABASE_URL;
if (!url) {
	console.error("DATABASE_URL missing from .env.local");
	process.exit(1);
}

let existing = {};
try {
	existing = parseEnv(await readFile(".dev.vars", "utf8"));
} catch {
	existing = parseEnv(await readFile(".dev.vars.example", "utf8"));
}

if (mode === "production") {
	existing.DATABASE_URL = url;
} else if (mode === "test") {
	existing.DATABASE_URL_TEST = url;
} else {
	existing.DATABASE_URL_DEV = url;
	existing.DATABASE_URL = url;
	existing.CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE = url;
}

const lines = Object.entries(existing).map(([key, value]) => `${key}=${value}`);
await writeFile(".dev.vars", `${lines.join("\n")}\n`, "utf8");
console.log(`Synced ${mode} database URL into .dev.vars (value not printed).`);

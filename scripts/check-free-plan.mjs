import { readFile } from "node:fs/promises";

const PAID_OR_UNWANTED_KEYS = [
	"ai",
	"browser",
	"containers",
	"dispatch_namespaces",
	"durable_objects",
	"queues",
	"vectorize",
	"workflows",
	"analytics_engine",
];

const raw = await readFile("wrangler.jsonc", "utf8");
const json = JSON.parse(raw.replace(/^\s*\/\/.*$/gm, "").replace(/,(\s*[}\]])/g, "$1"));

const hits = PAID_OR_UNWANTED_KEYS.filter((key) => key in json);
if (hits.length > 0) {
	console.error(`Wrangler config contains paid or unused Cloudflare products: ${hits.join(", ")}`);
	process.exit(1);
}

if (!json.r2_buckets || json.r2_buckets.length !== 2) {
	console.error("Expected two R2 buckets: R2_PUBLIC and R2_PRIVATE.");
	process.exit(1);
}
const r2Bindings = json.r2_buckets.map((bucket) => bucket.binding).sort();
if (r2Bindings.join(",") !== "R2_PRIVATE,R2_PUBLIC") {
	console.error("R2 bindings must be R2_PUBLIC and R2_PRIVATE.");
	process.exit(1);
}
// Hyperdrive is optional for free-tier deploys; Worker falls back to DATABASE_URL secret.
if (json.hyperdrive?.length) {
	console.log("Hyperdrive binding present (Workers Paid path).");
} else {
	console.log("Hyperdrive omitted — using DATABASE_URL secret fallback.");
}

if (json.vars?.EMAIL_ENABLED === "true") {
	console.error("EMAIL_ENABLED must remain false until Resend is configured.");
	process.exit(1);
}

const development = json.env?.development;
if (development) {
	if (development.vars?.EMAIL_ENABLED === "true") {
		console.error("Development EMAIL_ENABLED must remain false until Resend is configured.");
		process.exit(1);
	}
	if (!development.r2_buckets || development.r2_buckets.length !== 2) {
		console.error("Development env must declare two R2 buckets.");
		process.exit(1);
	}
}

console.log("Wrangler compatibility check passed (Hyperdrive + two R2 buckets; EMAIL_ENABLED false).");
console.log(`Worker name=${json.name} compatibility_date=${json.compatibility_date}`);

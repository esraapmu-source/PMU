import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const REQUIRED_TABLES = [
	"users",
	"roles",
	"customers",
	"service_categories",
	"services",
	"appointments",
	"availability_rules",
	"blocked_dates",
	"booking_access_tokens",
	"treatment_plans",
	"treatment_sessions",
	"session_entitlements",
	"customer_media",
	"consent_forms",
	"payments",
	"financial_adjustments",
	"expenses",
	"follow_ups",
	"waitlist",
	"notifications",
	"reviews",
	"gallery",
	"promotions",
	"inventory_items",
	"inventory_movements",
	"inventory_lots",
	"inventory_price_history",
	"website_content",
	"settings",
	"import_batches",
	"import_rows",
	"audit_logs",
	"idempotency_keys",
	"cms_objects",
];

const files = (await readdir("drizzle"))
	.filter((name) => name.endsWith(".sql"))
	.sort();
const sql = (
	await Promise.all(files.map((name) => readFile(path.join("drizzle", name), "utf8")))
).join("\n");

if (/\b(drop\s+table|truncate\s+table|drop\s+schema)\b/i.test(sql)) {
	console.error("Migration contains destructive SQL.");
	process.exit(1);
}

for (const table of REQUIRED_TABLES) {
		const created =
			sql.includes(`CREATE TABLE "${table}"`) ||
			sql.includes(`CREATE TABLE IF NOT EXISTS "${table}"`) ||
			sql.includes(`CREATE TABLE ${table}`) ||
			sql.includes(`CREATE TABLE IF NOT EXISTS ${table}`);
	if (!created && table !== "cms_objects") {
		console.error(`Missing table ${table}`);
		process.exit(1);
	}
}

if (
	!sql.includes('CREATE TABLE "cms_objects"') &&
	!sql.includes('CREATE TABLE IF NOT EXISTS "cms_objects"')
) {
	console.error("Missing cms_objects table");
	process.exit(1);
}

for (const token of [
	"FOREIGN KEY",
	"appointments_no_overlap",
	"content_status",
	"storage_kind",
]) {
	if (!sql.includes(token)) {
		console.error(`Missing constraint token: ${token}`);
		process.exit(1);
	}
}

console.log(`Migration OK (${files.length} files, ${REQUIRED_TABLES.length} tables).`);

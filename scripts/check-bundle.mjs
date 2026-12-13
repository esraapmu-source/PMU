import { gzipSync } from "node:zlib";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

const DIST = path.resolve("dist");
const MAX_UNCOMPRESSED = 2_000_000;
const MAX_GZIP = 700_000;
const HARD_WORKER_LIMIT = 64 * 1024 * 1024;

async function walk(dir) {
	const entries = await readdir(dir, { withFileTypes: true });
	const files = [];
	for (const entry of entries) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			files.push(...(await walk(full)));
		} else {
			files.push(full);
		}
	}
	return files;
}

function isWorkerBundle(file) {
	const rel = path.relative(DIST, file).replaceAll("\\", "/");
	if (rel.startsWith("client/")) return false;
	return rel.endsWith(".js") && !rel.endsWith(".map.js");
}

const files = (await walk(DIST)).filter(isWorkerBundle);
if (files.length === 0) {
	console.error("No Worker JavaScript bundle found under dist/ (excluding dist/client).");
	process.exit(1);
}

let failed = false;
for (const file of files) {
	const bytes = await readFile(file);
	const gzip = gzipSync(bytes);
	const info = await stat(file);
	const rel = path.relative(DIST, file);
	console.log(
		`${rel}: uncompressed=${bytes.length} gzip=${gzip.length} mtime=${info.mtime.toISOString()}`,
	);
	if (bytes.length > HARD_WORKER_LIMIT) {
		console.error(`Exceeds Cloudflare Worker size limit of 64 MiB: ${rel}`);
		failed = true;
	}
	if (bytes.length > MAX_UNCOMPRESSED || gzip.length > MAX_GZIP) {
		console.error(
			`Phase 2 budget exceeded for ${rel} (uncompressed <= ${MAX_UNCOMPRESSED}, gzip <= ${MAX_GZIP}).`,
		);
		failed = true;
	}
}

if (failed) process.exit(1);
console.log("Worker bundle within Phase 2 and free-plan size budgets.");

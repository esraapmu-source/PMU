import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const hyperdriveLocalEnv = "CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE";

function applyLocalHyperdriveEnv() {
	if (process.env[hyperdriveLocalEnv]) return;
	try {
		const values: Record<string, string> = {};
		for (const line of readFileSync(path.join(rootDir, ".dev.vars"), "utf8").split(/\r?\n/)) {
			const trimmed = line.trim();
			if (!trimmed || trimmed.startsWith("#")) continue;
			const eq = trimmed.indexOf("=");
			if (eq === -1) continue;
			values[trimmed.slice(0, eq)] = trimmed.slice(eq + 1);
		}
		const url =
			values[hyperdriveLocalEnv] ||
			values.DATABASE_URL_DEV ||
			values.DATABASE_URL_TEST ||
			values.DATABASE_URL;
		if (url) process.env[hyperdriveLocalEnv] = url;
	} catch {
		/* .dev.vars is optional until secrets are present */
	}
}

applyLocalHyperdriveEnv();

export default defineConfig({
	plugins: [react(), tailwindcss(), cloudflare()],
	resolve: {
		alias: {
			"@": path.resolve(rootDir, "./src/react-app"),
		},
	},
});

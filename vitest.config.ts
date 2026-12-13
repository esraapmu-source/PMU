import { readFileSync } from "node:fs";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

function readDevVars() {
	try {
		const values: Record<string, string> = {};
		for (const line of readFileSync(".dev.vars", "utf8").split(/\r?\n/)) {
			const trimmed = line.trim();
			if (!trimmed || trimmed.startsWith("#")) continue;
			const eq = trimmed.indexOf("=");
			if (eq === -1) continue;
			values[trimmed.slice(0, eq)] = trimmed.slice(eq + 1);
		}
		return values;
	} catch {
		return {};
	}
}

const devVars = readDevVars();
const testDatabaseUrl = devVars.DATABASE_URL_TEST ?? "";
const hyperdriveLocal =
	devVars.CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE ??
	testDatabaseUrl ??
	devVars.DATABASE_URL ??
	"postgres://unused:unused@127.0.0.1:5432/unused";
if (!process.env.CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE) {
	process.env.CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE = hyperdriveLocal;
}

export default defineConfig({
	plugins: [
		cloudflareTest({
			wrangler: { configPath: "./wrangler.jsonc" },
			miniflare: {
				bindings: {
					APP_ENV: "test",
					ALLOW_TEST_AUTH: "true",
					OWNER_CLERK_USER_ID: "user_owner_test",
					DATABASE_URL: testDatabaseUrl,
					DATABASE_URL_TEST: testDatabaseUrl,
				},
			},
		}),
	],
	test: {
		include: ["test/**/*.test.ts"],
	},
});

import { defineConfig } from "drizzle-kit";

export default defineConfig({
	schema: "./src/worker/db/schema.ts",
	out: "./drizzle",
	dialect: "postgresql",
	strict: true,
	verbose: true,
});

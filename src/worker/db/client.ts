import { neon, Pool } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import { readBinding } from "../bindings";
import { schema } from "./schema";

export type AppDatabase = NeonHttpDatabase<typeof schema>;

export function requireDatabaseUrl(env: Env, key = "DATABASE_URL"): string {
	const url = readBinding(env, key);
	if (!url) {
		throw new Error(`${key} is not configured`);
	}
	return url;
}

export function createHttpDb(databaseUrl: string): AppDatabase {
	return drizzle(neon(databaseUrl), { schema });
}

export function createRequestPool(databaseUrl: string): Pool {
	return new Pool({ connectionString: databaseUrl });
}

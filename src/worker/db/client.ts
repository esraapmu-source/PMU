import { Client } from "pg";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { schema } from "./schema";

export type AppDatabase = NodePgDatabase<typeof schema>;

export function connectionStringFromEnv(env: {
	HYPERDRIVE?: Hyperdrive;
	DATABASE_URL?: string;
}): string | undefined {
	if (env.HYPERDRIVE?.connectionString) return env.HYPERDRIVE.connectionString;
	return typeof env.DATABASE_URL === "string" && env.DATABASE_URL.length > 0
		? env.DATABASE_URL
		: undefined;
}

export function databaseConfigured(env: Env): boolean {
	return Boolean(connectionStringFromEnv(env));
}

export function requireConnectionString(env: Env): string {
	const url = connectionStringFromEnv(env);
	if (!url) {
		throw new Error("DATABASE_URL is not configured");
	}
	return url;
}

export async function withPg<T>(
	connectionString: string,
	work: (client: Client) => Promise<T>,
): Promise<T> {
	const client = new Client({ connectionString });
	client.on("error", () => {
		/* Hyperdrive/local sockets emit after end(); ignore. */
	});
	await client.connect();
	try {
		return await work(client);
	} finally {
		await client.end();
	}
}

export async function withDb<T>(
	connectionString: string,
	work: (db: AppDatabase) => Promise<T>,
): Promise<T> {
	return withPg(connectionString, async (client) => {
		const db = drizzle(client, { schema });
		return work(db);
	});
}

import { neonConfig, Pool } from "@neondatabase/serverless";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import { schema } from "./schema";

export type TxDatabase = NeonDatabase<typeof schema>;

export async function withBookingTransaction<T>(
	databaseUrl: string,
	work: (tx: TxDatabase) => Promise<T>,
): Promise<T> {
	neonConfig.webSocketConstructor = WebSocket;
	const pool = new Pool({ connectionString: databaseUrl });
	try {
		const db = drizzle(pool, { schema });
		return await db.transaction(async (tx) => work(tx as unknown as TxDatabase));
	} finally {
		await pool.end();
	}
}

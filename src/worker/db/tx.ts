import { drizzle } from "drizzle-orm/node-postgres";
import { schema } from "./schema";
import { withPg, type AppDatabase } from "./client";

export type TxDatabase = AppDatabase;

export async function withBookingTransaction<T>(
	databaseUrl: string,
	work: (tx: TxDatabase) => Promise<T>,
): Promise<T> {
	return withPg(databaseUrl, async (client) => {
		const db = drizzle(client, { schema });
		return db.transaction(async (tx) => work(tx as unknown as TxDatabase));
	});
}

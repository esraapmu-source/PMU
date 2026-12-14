import type { AppDatabase } from "./db/client";
import { auditLogs } from "./db/schema";

export async function writeAudit(
	db: AppDatabase,
	input: {
		actorUserId?: string | null;
		action: string;
		entityType: string;
		entityId?: string | null;
		ip?: string | null;
		userAgent?: string | null;
		requestId?: string | null;
	},
) {
	await db.insert(auditLogs).values({
		actorUserId: input.actorUserId ?? null,
		action: input.action,
		entityType: input.entityType,
		entityId: input.entityId ?? null,
		ip: input.ip ?? null,
		userAgent: input.userAgent ?? null,
		requestId: input.requestId ?? null,
	});
}

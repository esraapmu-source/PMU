import { connectionStringFromEnv, withPg } from "./db/client";
import { enqueueNotification, processNotificationQueue } from "./notify/outbox";

export async function handleScheduled(env: Env): Promise<void> {
	const databaseUrl = connectionStringFromEnv(env);
	if (!databaseUrl) return;
	await withPg(databaseUrl, async (client) => {
		const upcoming = await client.query(
			`select a.id, c.email
			 from appointments a
			 join customers c on c.id = a.customer_id
			 where a.status in ('pending_approval','confirmed')
			   and a.starts_at between now() + interval '20 hours' and now() + interval '28 hours'`,
		);
		for (const row of upcoming.rows as Array<{ id: string; email: string | null }>) {
			await enqueueNotification(databaseUrl, {
				kind: "appointment_reminder",
				channel: "email",
				idempotencyKey: `booking:${row.id}:reminder`,
				payload: { appointmentId: row.id, email: row.email },
			});
		}
		const overdue = await client.query(
			`select id, customer_id from follow_ups
			 where status = 'scheduled' and due_at < now()
			 limit 50`,
		);
		for (const row of overdue.rows as Array<{ id: string; customer_id: string }>) {
			await enqueueNotification(databaseUrl, {
				kind: "follow_up_overdue",
				channel: "email",
				idempotencyKey: `followup:${row.id}:overdue`,
				payload: { followUpId: row.id, customerId: row.customer_id },
			});
		}
	});
	await processNotificationQueue(env);
}

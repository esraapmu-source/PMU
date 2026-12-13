import { neon } from "@neondatabase/serverless";
import { readBinding } from "./bindings";
import { enqueueNotification, processNotificationQueue } from "./notify/outbox";

export async function handleScheduled(env: Env): Promise<void> {
	const databaseUrl = readBinding(env, "DATABASE_URL");
	if (!databaseUrl) return;
	const sql = neon(databaseUrl);
	const upcoming = await sql.query(
		`select a.id, c.email
		 from appointments a
		 join customers c on c.id = a.customer_id
		 where a.status in ('pending_approval','confirmed')
		   and a.starts_at between now() + interval '20 hours' and now() + interval '28 hours'`,
		[],
	);
	const rows = Array.isArray(upcoming) ? upcoming : [];
	for (const row of rows as Array<{ id: string; email: string | null }>) {
		await enqueueNotification(databaseUrl, {
			kind: "appointment_reminder",
			channel: "email",
			idempotencyKey: `booking:${row.id}:reminder`,
			payload: { appointmentId: row.id, email: row.email },
		});
	}
	const overdue = await sql.query(
		`select id, customer_id from follow_ups
		 where status = 'scheduled' and due_at < now()
		 limit 50`,
		[],
	);
	const followRows = Array.isArray(overdue) ? overdue : [];
	for (const row of followRows as Array<{ id: string; customer_id: string }>) {
		await enqueueNotification(databaseUrl, {
			kind: "follow_up_overdue",
			channel: "email",
			idempotencyKey: `followup:${row.id}:overdue`,
			payload: { followUpId: row.id, customerId: row.customer_id },
		});
	}
	await processNotificationQueue(env);
}

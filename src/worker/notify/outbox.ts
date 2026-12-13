import { isEmailEnabled, readBinding } from "../bindings";
import { connectionStringFromEnv, withPg } from "../db/client";

const MAX_ATTEMPTS = 5;

export async function enqueueNotification(
	databaseUrl: string,
	input: {
		kind: string;
		channel: "email" | "whatsapp" | "in_app";
		idempotencyKey: string;
		payload: Record<string, unknown>;
		scheduledAt?: Date;
	},
): Promise<void> {
	await withPg(databaseUrl, async (client) => {
		await client.query(
			`insert into notifications (channel, kind, status, payload, idempotency_key, scheduled_at)
			 values ($1, $2, 'queued', $3::jsonb, $4, $5)
			 on conflict (idempotency_key) do nothing`,
			[
				input.channel,
				input.kind,
				JSON.stringify(input.payload),
				input.idempotencyKey,
				input.scheduledAt?.toISOString() ?? null,
			],
		);
	});
}

export async function processNotificationQueue(env: Env): Promise<{ processed: number }> {
	const databaseUrl = connectionStringFromEnv(env);
	if (!databaseUrl) return { processed: 0 };
	return withPg(databaseUrl, async (client) => {
		const queued = await client.query(
			`select id, channel, kind, payload, attempts, idempotency_key
			 from notifications
			 where status = 'queued' and (scheduled_at is null or scheduled_at <= now())
			 order by created_at
			 limit 20`,
		);
		const rows = queued.rows as Array<{
			id: string;
			channel: string;
			kind: string;
			payload: unknown;
			attempts: number;
			idempotency_key: string;
		}>;
		let processed = 0;
		for (const row of rows) {
			if (row.channel === "email" && !isEmailEnabled(env)) {
				await client.query(
					`update notifications set status = 'skipped', last_error = 'email_disabled', updated_at = now() where id = $1`,
					[row.id],
				);
				processed += 1;
				continue;
			}
			if (row.channel !== "email") {
				await client.query(
					`update notifications set status = 'skipped', last_error = 'manual_channel', updated_at = now() where id = $1`,
					[row.id],
				);
				processed += 1;
				continue;
			}
			const apiKey = readBinding(env, "RESEND_API_KEY");
			if (!apiKey) {
				await client.query(
					`update notifications set status = 'failed', last_error = 'missing_resend_key', attempts = attempts + 1, updated_at = now() where id = $1`,
					[row.id],
				);
				processed += 1;
				continue;
			}
			try {
				const payload = row.payload as { email?: string | null };
				if (!payload.email) {
					await client.query(
						`update notifications set status = 'skipped', last_error = 'no_email', updated_at = now() where id = $1`,
						[row.id],
					);
					processed += 1;
					continue;
				}
				const response = await fetch("https://api.resend.com/emails", {
					method: "POST",
					headers: {
						Authorization: `Bearer ${apiKey}`,
						"content-type": "application/json",
					},
					body: JSON.stringify({
						from: "Esraa PMU Studio <booking@localhost>",
						to: [payload.email],
						subject: `Esraa PMU — ${row.kind}`,
						text: JSON.stringify(payload),
					}),
				});
				if (!response.ok) throw new Error(`resend_${response.status}`);
				await client.query(
					`update notifications set status = 'sent', sent_at = now(), attempts = attempts + 1, updated_at = now() where id = $1`,
					[row.id],
				);
			} catch (error) {
				const attempts = row.attempts + 1;
				const status = attempts >= MAX_ATTEMPTS ? "failed" : "queued";
				await client.query(
					`update notifications set status = $2, attempts = $3, last_error = $4, updated_at = now() where id = $1`,
					[row.id, status, attempts, error instanceof Error ? error.message : "send_failed"],
				);
			}
			processed += 1;
		}
		return { processed };
	});
}

export const WHATSAPP_TEMPLATES = [
	{
		key: "booking_pending",
		ar: "مرحباً {{name}}، استلمنا طلب حجزك {{ref}} وهو بانتظار التأكيد.",
		en: "Hello {{name}}, we received booking {{ref}} and it is pending approval.",
	},
	{
		key: "booking_confirmed",
		ar: "تم تأكيد موعدك {{ref}} يوم {{date}}.",
		en: "Your appointment {{ref}} is confirmed for {{date}}.",
	},
	{
		key: "reminder",
		ar: "تذكير بموعدك غداً {{ref}}.",
		en: "Reminder: appointment {{ref}} is tomorrow.",
	},
	{
		key: "follow_up",
		ar: "نود الاطمئنان بعد جلستك. ردّي عند الاستعداد للمتابعة.",
		en: "Checking in after your session. Reply when you are ready for follow-up.",
	},
];

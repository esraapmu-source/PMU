import { neonConfig, Pool } from "@neondatabase/serverless";
import { lipBlushSecondSessionIsNotASale } from "../../shared/finance";

export async function redeemSession(input: {
	databaseUrl: string;
	treatmentPlanId: string;
	sessionIndex: number;
	appointmentId?: string;
	notes?: string;
	pigmentBrand?: string;
	pigmentColor?: string;
	batchNumber?: string;
	productsUsed?: string;
	practitionerName?: string;
	retouchOfSessionId?: string;
}): Promise<{ sessionId: string; includedInPackage: boolean }> {
	neonConfig.webSocketConstructor = WebSocket;
	const pool = new Pool({ connectionString: input.databaseUrl });
	const client = await pool.connect();
	try {
		await client.query("BEGIN");
		const plan = await client.query(
			`select p.id, p.included_session_count, s.slug
			 from treatment_plans p
			 join services s on s.id = p.service_id
			 where p.id = $1
			 for update`,
			[input.treatmentPlanId],
		);
		const row = plan.rows[0] as
			| { id: string; included_session_count: number; slug: string }
			| undefined;
		if (!row) throw Object.assign(new Error("plan_missing"), { code: "plan_missing" });
		if (input.sessionIndex < 1) {
			throw Object.assign(new Error("invalid_index"), { code: "invalid_index" });
		}

		const existing = await client.query(
			`select consumed_at from session_entitlements
			 where treatment_plan_id = $1 and session_index = $2
			 for update`,
			[input.treatmentPlanId, input.sessionIndex],
		);
		if (existing.rows[0]?.consumed_at) {
			throw Object.assign(new Error("entitlement_consumed"), {
				code: "entitlement_consumed",
			});
		}

		const sessionInsert = await client.query(
			`insert into treatment_sessions (
				treatment_plan_id, appointment_id, session_index, completed_at, notes,
				pigment_brand, pigment_color, batch_number, products_used, practitioner_name,
				retouch_of_session_id
			) values ($1,$2,$3,now(),$4,$5,$6,$7,$8,$9,$10)
			 returning id`,
			[
				input.treatmentPlanId,
				input.appointmentId ?? null,
				input.sessionIndex,
				input.notes ?? null,
				input.pigmentBrand ?? null,
				input.pigmentColor ?? null,
				input.batchNumber ?? null,
				input.productsUsed ?? null,
				input.practitionerName ?? null,
				input.retouchOfSessionId ?? null,
			],
		);
		const sessionId = sessionInsert.rows[0].id as string;
		await client.query(
			`insert into session_entitlements (
				treatment_plan_id, session_index, consumed_at, consumed_by_session_id
			) values ($1,$2,now(),$3)
			 on conflict (treatment_plan_id, session_index) do update
			 set consumed_at = now(), consumed_by_session_id = excluded.consumed_by_session_id
			 where session_entitlements.consumed_at is null`,
			[input.treatmentPlanId, input.sessionIndex, sessionId],
		);
		const claimed = await client.query(
			`select consumed_by_session_id from session_entitlements
			 where treatment_plan_id = $1 and session_index = $2`,
			[input.treatmentPlanId, input.sessionIndex],
		);
		if (claimed.rows[0]?.consumed_by_session_id !== sessionId) {
			throw Object.assign(new Error("entitlement_consumed"), {
				code: "entitlement_consumed",
			});
		}
		await client.query("COMMIT");
		return {
			sessionId,
			includedInPackage: lipBlushSecondSessionIsNotASale({
				serviceSlug: row.slug,
				sessionIndex: input.sessionIndex,
				includedSessionCount: row.included_session_count,
			}),
		};
	} catch (error) {
		try {
			await client.query("ROLLBACK");
		} catch {
			/* ignore */
		}
		throw error;
	} finally {
		client.release();
		await pool.end();
	}
}

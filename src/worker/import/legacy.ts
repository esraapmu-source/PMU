import { withPg } from "../db/client";
import { sha256Hex } from "../crypto/tokens";
import { egpToPiasters } from "../../shared/catalog";
import { phoneDigits } from "../../shared/phone";

export type MappedImportRow = {
	rowNumber: number;
	displayName: string;
	phone?: string;
	email?: string;
	serviceSlug?: string;
	treatmentDate?: string;
	/** Local Africa/Cairo time HH:mm — defaults to 10:00 when omitted. */
	treatmentTime?: string;
	historicalPriceEgp?: number;
	amountPaidEgp?: number;
	paymentDate?: string;
	paymentMethod?: string;
	notes?: string;
	followUpDate?: string;
};

function cairoStartsAt(date: string, time?: string): Date {
	const hhmm = time && /^\d{1,2}:\d{2}$/.test(time) ? time.padStart(5, "0") : "10:00";
	return new Date(`${date}T${hhmm}:00+02:00`);
}

export async function fingerprintRow(row: MappedImportRow): Promise<string> {
	return sha256Hex(
		JSON.stringify({
			displayName: row.displayName.trim().toLowerCase(),
			phone: phoneDigits(row.phone ?? ""),
			serviceSlug: row.serviceSlug ?? "",
			treatmentDate: row.treatmentDate ?? "",
			treatmentTime: row.treatmentTime ?? "",
			historicalPriceEgp: row.historicalPriceEgp ?? null,
			amountPaidEgp: row.amountPaidEgp ?? null,
			paymentDate: row.paymentDate ?? "",
		}),
	);
}

export function validateMappedRow(row: MappedImportRow): string | null {
	if (!row.displayName?.trim()) return "name_required";
	if (row.historicalPriceEgp != null && row.historicalPriceEgp < 0) return "price_negative";
	if (row.amountPaidEgp != null && row.amountPaidEgp < 0) return "paid_negative";
	return null;
}

export async function previewBatch(input: {
	databaseUrl: string;
	filename: string;
	userId?: string;
	rows: MappedImportRow[];
}): Promise<{ batchId: string; duplicates: number; errors: number }> {
	return withPg(input.databaseUrl, async (client) => {
	try {
		await client.query("BEGIN");
		const batch = await client.query(
			`insert into import_batches (filename, status, row_count, created_by_user_id)
			 values ($1, 'preview', $2, $3) returning id`,
			[input.filename, input.rows.length, input.userId ?? null],
		);
		const batchId = batch.rows[0].id as string;
		let duplicates = 0;
		let errors = 0;
		for (const row of input.rows) {
			const error = validateMappedRow(row);
			const fp = await fingerprintRow(row);
			const existing = await client.query(
				`select id from import_rows where fingerprint = $1`,
				[fp],
			);
			if (existing.rows[0]) {
				duplicates += 1;
				await client.query(
					`insert into import_rows (batch_id, row_number, payload, fingerprint, status, error)
					 values ($1,$2,$3::jsonb,$4,'duplicate','already_imported')`,
					[batchId, row.rowNumber, JSON.stringify(row), `${fp}:${batchId}:${row.rowNumber}`],
				);
				continue;
			}
			if (error) errors += 1;
			await client.query(
				`insert into import_rows (batch_id, row_number, payload, fingerprint, status, error)
				 values ($1,$2,$3::jsonb,$4,$5,$6)`,
				[
					batchId,
					row.rowNumber,
					JSON.stringify(row),
					fp,
					error ? "invalid" : "preview",
					error,
				],
			);
		}
		await client.query("COMMIT");
		return { batchId, duplicates, errors };
	} catch (error) {
		await client.query("ROLLBACK");
		throw error;
	}
	});
}

export async function applyBatch(input: {
	databaseUrl: string;
	batchId: string;
	offset?: number;
	limit?: number;
}): Promise<{ applied: number; skipped: number; done: boolean }> {
	return withPg(input.databaseUrl, async (client) => {
	const offset = input.offset ?? 0;
	const limit = input.limit ?? 50;
	try {
		await client.query("BEGIN");
		const rows = await client.query(
			`select id, payload, fingerprint, status from import_rows
			 where batch_id = $1 and status = 'preview'
			 order by row_number
			 offset $2 limit $3
			 for update skip locked`,
			[input.batchId, offset, limit],
		);
		let applied = 0;
		let skipped = 0;
		for (const item of rows.rows as Array<{
			id: string;
			payload: MappedImportRow;
			fingerprint: string;
			status: string;
		}>) {
			const row = item.payload;
			const prior = await client.query(
				`select id from import_rows where fingerprint = $1 and status = 'applied'`,
				[item.fingerprint],
			);
			if (prior.rows[0]) {
				skipped += 1;
				await client.query(
					`update import_rows set status = 'duplicate', error = 'already_imported', updated_at = now() where id = $1`,
					[item.id],
				);
				continue;
			}
			const importedPhone = row.phone ? phoneDigits(row.phone) : null;
			const customer = await client.query(`select id from customers where phone = $1 limit 1`, [
				importedPhone,
			]);
			let customerId = customer.rows[0]?.id as string | undefined;
			if (!customerId) {
				const created = await client.query(
					`insert into customers (display_name, phone, email, locale, notes, acquisition_source)
					 values ($1,$2,$3,'ar',$4,'import') returning id`,
					[row.displayName, importedPhone, row.email ?? null, row.notes ?? null],
				);
				customerId = created.rows[0].id as string;
			}
			let serviceId: string | null = null;
			if (row.serviceSlug) {
				const service = await client.query(`select id from services where slug = $1`, [
					row.serviceSlug,
				]);
				serviceId = (service.rows[0]?.id as string | undefined) ?? null;
			}
			let appointmentId: string | null = null;
			if (serviceId && row.treatmentDate) {
				const starts = cairoStartsAt(row.treatmentDate, row.treatmentTime);
				const price = egpToPiasters(row.historicalPriceEgp ?? 0);
				const createdAppt = await client.query(
					`insert into appointments (
						customer_id, service_id, starts_at, ends_at, status, unit_price_piasters,
						public_ref, slot_key, source, notes
					) values ($1,$2,$3,$4,'completed',$5, encode(gen_random_bytes(8),'hex'), concat('import-',$6::text),'import',$7)
					 returning id`,
					[
						customerId,
						serviceId,
						starts.toISOString(),
						new Date(starts.getTime() + 60 * 60_000).toISOString(),
						price,
						item.id,
						row.notes ?? null,
					],
				);
				appointmentId = createdAppt.rows[0].id as string;
			}
			if (row.amountPaidEgp && row.amountPaidEgp > 0) {
				const method = [
					"cash",
					"instapay",
					"vodafone_cash",
					"bank_transfer",
					"card",
					"other",
				].includes(row.paymentMethod ?? "")
					? row.paymentMethod
					: "cash";
				await client.query(
					`insert into payments (
						customer_id, appointment_id, amount_piasters, method, status, source, collected_on, notes
					) values ($1,$2,$3,$4,'imported','import',$5,$6)`,
					[
						customerId,
						appointmentId,
						egpToPiasters(row.amountPaidEgp),
						method,
						row.paymentDate ?? row.treatmentDate ?? null,
						"historical import",
					],
				);
			}
			if (row.followUpDate) {
				await client.query(
					`insert into follow_ups (customer_id, appointment_id, due_at, channel, status)
					 values ($1,$2,$3::timestamptz,'whatsapp','scheduled')`,
					[customerId, appointmentId, `${row.followUpDate}T09:00:00.000Z`],
				);
			}
			await client.query(
				`update import_rows set status = 'applied', updated_at = now() where id = $1`,
				[item.id],
			);
			applied += 1;
		}
		const remaining = await client.query(
			`select count(*)::int as n from import_rows where batch_id = $1 and status = 'preview'`,
			[input.batchId],
		);
		const done = remaining.rows[0].n === 0;
		if (done) {
			await client.query(
				`update import_batches set status = 'applied', updated_at = now() where id = $1`,
				[input.batchId],
			);
		}
		await client.query("COMMIT");
		return { applied, skipped, done };
	} catch (error) {
		await client.query("ROLLBACK");
		throw error;
	}
	});
}

export async function rollbackBatch(databaseUrl: string, batchId: string): Promise<void> {
	return withPg(databaseUrl, async (client) => {
	try {
		await client.query("BEGIN");
		await client.query(
			`delete from payments where source = 'import' and notes = 'historical import'
			 and appointment_id in (
				select a.id from appointments a
				join import_rows r on a.slot_key = concat('import-', r.id::text)
				where r.batch_id = $1
			 )`,
			[batchId],
		);
		await client.query(
			`delete from follow_ups where appointment_id in (
				select a.id from appointments a
				join import_rows r on a.slot_key = concat('import-', r.id::text)
				where r.batch_id = $1
			 )`,
			[batchId],
		);
		await client.query(
			`delete from appointments where source = 'import' and slot_key in (
				select concat('import-', id::text) from import_rows where batch_id = $1
			 )`,
			[batchId],
		);
		await client.query(
			`update import_rows set status = 'rolled_back', updated_at = now() where batch_id = $1 and status = 'applied'`,
			[batchId],
		);
		await client.query(
			`update import_batches set status = 'rolled_back', updated_at = now() where id = $1`,
			[batchId],
		);
		await client.query("COMMIT");
	} catch (error) {
		await client.query("ROLLBACK");
		throw error;
	}
	});
}

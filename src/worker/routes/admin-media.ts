import { eq } from "drizzle-orm";
import { Hono } from "hono";
import type { AuthVariables } from "../auth/middleware";
import { requireOwner } from "../auth/middleware";
import { readBinding } from "../bindings";
import { loadSiteDocument } from "../cms/load";
import { createHttpDb } from "../db/client";
import { cmsObjects, settings } from "../db/schema";
import {
	getObject,
	privateRecords,
	publicAssets,
	putObject,
} from "../media/r2";
import { validateUploadBytes } from "../media/validate";

type Usage = { publicBytes: number; privateBytes: number; files: number };

export const adminMediaRoutes = new Hono<{
	Bindings: Env;
	Variables: AuthVariables;
}>()
	.use("*", requireOwner)
	.get("/usage", async (c) => {
		const site = await loadSiteDocument(c.env, "draft");
		const db = createHttpDb(readBinding(c.env, "DATABASE_URL")!);
		const [row] = await db
			.select()
			.from(settings)
			.where(eq(settings.key, "storage.usage"))
			.limit(1);
		const usage = (row?.value as Usage | undefined) ?? {
			publicBytes: 0,
			privateBytes: 0,
			files: 0,
		};
		return c.json({ usage, quotas: site.quotas });
	})
	.get("/objects", async (c) => {
		const db = createHttpDb(readBinding(c.env, "DATABASE_URL")!);
		const rows = await db.select().from(cmsObjects);
		return c.json({
			objects: rows.map((row) => ({
				...row,
				url:
					row.storage === "public"
						? `/cdn/public/${row.objectKey}`
						: `/api/admin/records/${row.objectKey}`,
			})),
		});
	})
	.post("/upload", async (c) => {
		const form = await c.req.formData();
		const file = form.get("file");
		const thumb = form.get("thumb");
		const storage = String(form.get("storage") ?? "public");
		const purpose = String(form.get("purpose") ?? "other");
		if (!(file instanceof File)) {
			return c.json({ error: "file_required" }, 400);
		}
		if (storage !== "public" && storage !== "private") {
			return c.json({ error: "invalid_storage" }, 400);
		}
		const site = await loadSiteDocument(c.env, "draft");
		const bytes = new Uint8Array(await file.arrayBuffer());
		const validated = validateUploadBytes(
			bytes,
			file.type,
			site.quotas.maxFileBytes,
		);
		if (!validated.ok) {
			return c.json({ error: validated.error }, 400);
		}

		const bucket =
			storage === "public" ? publicAssets(c.env) : privateRecords(c.env);
		if (!bucket) return c.json({ error: "r2_not_configured" }, 503);

		const db = createHttpDb(readBinding(c.env, "DATABASE_URL")!);
		const [usageRow] = await db
			.select()
			.from(settings)
			.where(eq(settings.key, "storage.usage"))
			.limit(1);
		const usage = (usageRow?.value as Usage | undefined) ?? {
			publicBytes: 0,
			privateBytes: 0,
			files: 0,
		};
		const nextPublic =
			storage === "public" ? usage.publicBytes + bytes.byteLength : usage.publicBytes;
		const nextPrivate =
			storage === "private"
				? usage.privateBytes + bytes.byteLength
				: usage.privateBytes;
		if (nextPublic > site.quotas.maxPublicBytes) {
			return c.json({ error: "public_quota_exceeded" }, 413);
		}
		if (nextPrivate > site.quotas.maxPrivateBytes) {
			return c.json({ error: "private_quota_exceeded" }, 413);
		}

		const id = crypto.randomUUID();
		const key = `${storage}/${purpose}/${id}`;
		await putObject(bucket, key, bytes, validated.contentType);

		let thumbKey: string | undefined;
		if (thumb instanceof File) {
			const thumbBytes = new Uint8Array(await thumb.arrayBuffer());
			const thumbCheck = validateUploadBytes(
				thumbBytes,
				thumb.type,
				site.quotas.maxFileBytes,
			);
			if (thumbCheck.ok) {
				thumbKey = `${key}-thumb`;
				await putObject(bucket, thumbKey, thumbBytes, thumbCheck.contentType);
			}
		}

		await db.insert(cmsObjects).values({
			storage,
			objectKey: key,
			thumbKey,
			contentType: validated.contentType,
			byteSize: bytes.byteLength,
			purpose,
			exifStripped: true,
			createdByUserId: c.get("staff").id,
		});
		const nextUsage: Usage = {
			publicBytes: nextPublic,
			privateBytes: nextPrivate,
			files: usage.files + 1,
		};
		await db
			.insert(settings)
			.values({ key: "storage.usage", value: nextUsage })
			.onConflictDoUpdate({
				target: settings.key,
				set: { value: nextUsage, updatedAt: new Date() },
			});

		return c.json({
			key,
			thumbKey: thumbKey ?? null,
			storage,
			url:
				storage === "public"
					? `/cdn/public/${key}`
					: `/api/admin/records/${key}`,
		});
	})
	.get("/records/:key", async (c) => {
		const key = c.req.param("key");
		if (key.startsWith("public/")) {
			return c.json({ error: "use_public_cdn" }, 400);
		}
		const bucket = privateRecords(c.env);
		if (!bucket) return c.json({ error: "r2_not_configured" }, 503);
		const object = await getObject(bucket, key);
		if (!object) return c.json({ error: "not_found" }, 404);
		return new Response(object.body, {
			headers: {
				"content-type":
					object.httpMetadata?.contentType ?? "application/octet-stream",
				"cache-control": "private, no-store",
				"x-robots-tag": "noindex",
			},
		});
	});

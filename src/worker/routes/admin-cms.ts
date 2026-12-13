import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import type { AuthVariables } from "../auth/middleware";
import { requireOwner } from "../auth/middleware";
import { loadSiteDocument, loadSnapshot } from "../cms/load";
import { readBinding } from "../bindings";
import { createHttpDb } from "../db/client";
import { services, settings, websiteContent } from "../db/schema";
import { DEFAULT_PAGES, PUBLIC_PAGE_SLUGS, siteDocumentSchema } from "../../shared/site";

const pageBodySchema = z.object({
	locale: z.enum(["ar", "en"]),
	title: z.string().min(1),
	body: z.string(),
	excerpt: z.string(),
	status: z.enum(["draft", "preview", "published"]),
});

const serviceUpdateSchema = z.object({
	nameAr: z.string().min(1).optional(),
	nameEn: z.string().min(1).optional(),
	descriptionAr: z.string().optional(),
	descriptionEn: z.string().optional(),
	currentPricePiasters: z.number().int().nonnegative().optional(),
	imageKey: z.string().nullable().optional(),
	isListed: z.boolean().optional(),
});

export const adminCmsRoutes = new Hono<{
	Bindings: Env;
	Variables: AuthVariables;
}>()
	.use("*", requireOwner)
	.get("/site", async (c) => {
		const draft = await loadSiteDocument(c.env, "draft");
		const published = await loadSiteDocument(c.env, "published");
		return c.json({ draft, published });
	})
	.put("/site", async (c) => {
		const body = siteDocumentSchema.parse(await c.req.json());
		const db = createHttpDb(readBinding(c.env, "DATABASE_URL")!);
		await db
			.insert(settings)
			.values({ key: "site.draft", value: body })
			.onConflictDoUpdate({
				target: settings.key,
				set: { value: body, updatedAt: new Date() },
			});
		return c.json({ ok: true, status: "draft" });
	})
	.post("/publish", async (c) => {
		const db = createHttpDb(readBinding(c.env, "DATABASE_URL")!);
		const draft = await loadSiteDocument(c.env, "draft");
		await db
			.insert(settings)
			.values({ key: "site.published", value: draft })
			.onConflictDoUpdate({
				target: settings.key,
				set: { value: draft, updatedAt: new Date() },
			});
		await db
			.update(websiteContent)
			.set({
				isPublished: true,
				status: "published",
				publishedAt: new Date(),
			})
			.where(eq(websiteContent.status, "preview"));
		return c.json({ ok: true, status: "published" });
	})
	.get("/preview", async (c) => {
		const locale = c.req.query("lang") === "en" ? "en" : "ar";
		const snapshot = await loadSnapshot(c.env, locale, "draft");
		return c.json(snapshot);
	})
	.get("/pages", async (c) => {
		const db = createHttpDb(readBinding(c.env, "DATABASE_URL")!);
		const rows = await db.select().from(websiteContent);
		return c.json({ pages: rows, slugs: PUBLIC_PAGE_SLUGS, defaults: DEFAULT_PAGES });
	})
	.put("/pages/:slug", async (c) => {
		const slug = c.req.param("slug");
		if (!PUBLIC_PAGE_SLUGS.includes(slug as (typeof PUBLIC_PAGE_SLUGS)[number])) {
			return c.json({ error: "unknown_page" }, 400);
		}
		const body = pageBodySchema.parse(await c.req.json());
		const db = createHttpDb(readBinding(c.env, "DATABASE_URL")!);
		const published = body.status === "published";
		await db
			.insert(websiteContent)
			.values({
				slug,
				locale: body.locale,
				title: body.title,
				body: body.body,
				excerpt: body.excerpt,
				status: body.status,
				isPublished: published,
				publishedAt: published ? new Date() : null,
			})
			.onConflictDoUpdate({
				target: [websiteContent.slug, websiteContent.locale],
				set: {
					title: body.title,
					body: body.body,
					excerpt: body.excerpt,
					status: body.status,
					isPublished: published,
					publishedAt: published ? new Date() : null,
					updatedAt: new Date(),
				},
			});
		return c.json({ ok: true, slug, status: body.status });
	})
	.put("/catalog/:slug", async (c) => {
		const body = serviceUpdateSchema.parse(await c.req.json());
		const db = createHttpDb(readBinding(c.env, "DATABASE_URL")!);
		const [existing] = await db
			.select()
			.from(services)
			.where(eq(services.slug, c.req.param("slug")))
			.limit(1);
		if (!existing) return c.json({ error: "not_found" }, 404);
		const [updated] = await db
			.update(services)
			.set({
				...body,
				updatedAt: new Date(),
			})
			.where(and(eq(services.id, existing.id)))
			.returning();
		return c.json({ service: updated });
	});

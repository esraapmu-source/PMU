import { eq } from "drizzle-orm";
import {
	DEFAULT_SITE,
	siteDocumentSchema,
	type SiteDocument,
} from "../../shared/site";
import { readBinding } from "../bindings";
import { createHttpDb } from "../db/client";
import { reviews, services, settings, websiteContent } from "../db/schema";
import { defaultSnapshot, type SiteSnapshot } from "./html";

export async function loadSiteDocument(
	env: Env,
	which: "draft" | "published",
): Promise<SiteDocument> {
	const url = readBinding(env, "DATABASE_URL");
	if (!url) return DEFAULT_SITE;
	const db = createHttpDb(url);
	const [row] = await db
		.select()
		.from(settings)
		.where(eq(settings.key, which === "draft" ? "site.draft" : "site.published"))
		.limit(1);
	if (!row) return DEFAULT_SITE;
	const parsed = siteDocumentSchema.safeParse(row.value);
	return parsed.success ? parsed.data : DEFAULT_SITE;
}

export async function loadSnapshot(
	env: Env,
	locale: "ar" | "en",
	which: "draft" | "published" = "published",
): Promise<SiteSnapshot> {
	const fallback = defaultSnapshot(locale);
	const url = readBinding(env, "DATABASE_URL");
	if (!url) return fallback;
	try {
		const db = createHttpDb(url);
		const site = await loadSiteDocument(env, which);
		const pagesRows = await db.select().from(websiteContent);
		const pages = { ...fallback.pages };
		for (const row of pagesRows) {
			if (row.locale !== locale) continue;
			if (which === "published" && !(row.isPublished || row.status === "published")) {
				continue;
			}
			pages[row.slug] = {
				title: row.title,
				body: row.body,
				excerpt: row.excerpt,
			};
		}
		const serviceRows = await db
			.select()
			.from(services)
			.where(eq(services.isListed, true));
		const publicServices = serviceRows.map((row) => ({
			slug: row.slug,
			nameAr: row.nameAr,
			nameEn: row.nameEn,
			priceEgp: Math.round(row.currentPricePiasters / 100),
			descriptionAr: row.descriptionAr,
			descriptionEn: row.descriptionEn,
			imageKey: row.imageKey,
		}));
		const [reviewRow] = await db
			.select({ id: reviews.id })
			.from(reviews)
			.where(eq(reviews.moderationStatus, "approved"))
			.limit(1);
		return {
			site,
			pages,
			services: publicServices.length ? publicServices : fallback.services,
			galleryCount: 0,
			reviewCount: reviewRow ? 1 : 0,
			locale,
		};
	} catch {
		return fallback;
	}
}

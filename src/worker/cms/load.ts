import { eq } from "drizzle-orm";
import {
	DEFAULT_SITE,
	siteDocumentSchema,
	type SiteDocument,
} from "../../shared/site";
import { connectionStringFromEnv, withDb } from "../db/client";
import { OWNER_GALLERY } from "../../shared/gallery";
import { OWNER_REVIEWS } from "../../shared/reviews";
import { reviews, services, settings, websiteContent } from "../db/schema";
import { defaultSnapshot, type SiteSnapshot } from "./html";

export async function loadSiteDocument(
	env: Env,
	which: "draft" | "published",
): Promise<SiteDocument> {
	const url = connectionStringFromEnv(env);
	if (!url) return DEFAULT_SITE;
	return withDb(url, async (db) => {
		const [row] = await db
			.select()
			.from(settings)
			.where(eq(settings.key, which === "draft" ? "site.draft" : "site.published"))
			.limit(1);
		if (!row) return DEFAULT_SITE;
		const parsed = siteDocumentSchema.safeParse(row.value);
		if (!parsed.success) return DEFAULT_SITE;
		return {
			...parsed.data,
			social: {
				instagram: parsed.data.social.instagram || DEFAULT_SITE.social.instagram,
				facebook: parsed.data.social.facebook || DEFAULT_SITE.social.facebook,
				tiktok: parsed.data.social.tiktok || DEFAULT_SITE.social.tiktok,
				whatsappE164:
					parsed.data.social.whatsappE164 || DEFAULT_SITE.social.whatsappE164,
			},
			location: {
				addressAr:
					parsed.data.location?.addressAr || DEFAULT_SITE.location.addressAr,
				addressEn:
					parsed.data.location?.addressEn || DEFAULT_SITE.location.addressEn,
				mapsUrl: parsed.data.location?.mapsUrl || DEFAULT_SITE.location.mapsUrl,
			},
		};
	});
}

export async function loadSnapshot(
	env: Env,
	locale: "ar" | "en",
	which: "draft" | "published" = "published",
): Promise<SiteSnapshot> {
	const fallback = defaultSnapshot(locale);
	const url = connectionStringFromEnv(env);
	if (!url) return fallback;
	try {
		return await withDb(url, async (db) => {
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
			galleryCount: OWNER_GALLERY.length,
			reviewCount: Math.max(OWNER_REVIEWS.length, reviewRow ? 1 : 0),
			locale,
		};
		});
	} catch {
		return fallback;
	}
}

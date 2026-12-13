import { DEFAULT_PAGES, DEFAULT_SITE } from "../../shared/site";
import type { AppDatabase } from "./client";
import { settings, websiteContent } from "./schema";

export async function seedCms(db: AppDatabase): Promise<void> {
	const pages = Object.entries(DEFAULT_PAGES).flatMap(([slug, page]) => [
		{
			slug,
			locale: "ar" as const,
			title: page.titleAr,
			body: page.bodyAr,
			excerpt: page.excerptAr,
			status: "published" as const,
			isPublished: true,
			publishedAt: new Date(),
		},
		{
			slug,
			locale: "en" as const,
			title: page.titleEn,
			body: page.bodyEn,
			excerpt: page.excerptEn,
			status: "published" as const,
			isPublished: true,
			publishedAt: new Date(),
		},
	]);

	await db.insert(websiteContent).values(pages).onConflictDoNothing();
	await db
		.insert(settings)
		.values([
			{ key: "site.draft", value: DEFAULT_SITE },
			{ key: "site.published", value: DEFAULT_SITE },
			{
				key: "storage.usage",
				value: { publicBytes: 0, privateBytes: 0, files: 0 },
			},
		])
		.onConflictDoNothing();
}

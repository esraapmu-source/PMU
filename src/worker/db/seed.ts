import { eq } from "drizzle-orm";
import {
	egpToPiasters,
	INITIAL_SERVICES,
	SERVICE_CATEGORIES,
} from "../../shared/catalog";
import { serviceColor } from "../../shared/service-colors";
import type { AppDatabase } from "./client";
import { seedCms } from "./seed-cms";
import {
	availabilityRules,
	roles,
	serviceCategories,
	services,
	settings,
} from "./schema";

export async function seedCatalog(db: AppDatabase): Promise<{
	categories: number;
	services: number;
	roles: number;
}> {
	await db
		.insert(roles)
		.values([
			{ slug: "owner", name: "Owner" },
			{ slug: "staff", name: "Staff" },
		])
		.onConflictDoNothing();

	await db
		.insert(serviceCategories)
		.values(
			SERVICE_CATEGORIES.map((category) => ({
				slug: category.slug,
				nameAr: category.nameAr,
				nameEn: category.nameEn,
				sortOrder: category.sortOrder,
			})),
		)
		.onConflictDoNothing();

	const categoryRows = await db.select().from(serviceCategories);
	const categoryIdBySlug = new Map(categoryRows.map((row) => [row.slug, row.id]));

	const serviceValues = INITIAL_SERVICES.map((service) => {
		const categoryId = categoryIdBySlug.get(service.categorySlug);
		if (!categoryId) {
			throw new Error(`Missing category ${service.categorySlug}`);
		}
		return {
			categoryId,
			slug: service.slug,
			nameAr: service.nameAr,
			nameEn: service.nameEn,
			color: serviceColor(service.slug),
			currentPricePiasters: egpToPiasters(service.priceEgp),
			includedSessionCount: service.includedSessionCount,
			bookingEnabled: true,
			durationMinutes: 60,
			bufferBeforeMinutes: 0,
			bufferAfterMinutes: 0,
			retouchAfterDays: service.slug.includes("retouch") ? null : 45,
			sortOrder: service.sortOrder,
		};
	});

	await db.insert(services).values(serviceValues).onConflictDoNothing();

	for (const service of serviceValues) {
		await db
			.update(services)
			.set({
				bookingEnabled: true,
				durationMinutes: 60,
				bufferBeforeMinutes: 0,
				bufferAfterMinutes: 0,
			})
			.where(eq(services.slug, service.slug));
		await db
			.update(services)
			.set({ color: serviceColor(service.slug) })
			.where(eq(services.slug, service.slug));
	}

	await db
		.insert(availabilityRules)
		.values(
			[0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
				weekday,
				startLocal: "15:00:00",
				endLocal: "21:00:00",
				timezone: "Africa/Cairo",
				isActive: true,
			})),
		)
		.onConflictDoNothing();

	await db
		.insert(settings)
		.values({
			key: "catalog.seed",
			value: {
				version: 1,
				serviceCount: INITIAL_SERVICES.length,
			},
		})
		.onConflictDoNothing();

	await seedCms(db);

	const seededRoles = await db.select({ slug: roles.slug }).from(roles);
	const seededCategories = await db
		.select({ slug: serviceCategories.slug })
		.from(serviceCategories);
	const seededServices = await db.select({ slug: services.slug }).from(services);

	return {
		roles: seededRoles.length,
		categories: seededCategories.length,
		services: seededServices.length,
	};
}

export async function countServicesBySlug(
	db: AppDatabase,
	slug: string,
): Promise<number> {
	const rows = await db.select({ slug: services.slug }).from(services).where(eq(services.slug, slug));
	return rows.length;
}

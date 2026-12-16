/** Service photos named to match catalog slugs. */
export const SERVICE_IMAGE_BY_SLUG: Record<string, string> = {
	microblading: "/services/microblading.jpg",
	"microblading-retouch": "/services/microblading-retouch.jpg",
	microshading: "/services/microshading.jpg",
	"microshading-retouch": "/services/microshading-retouch.jpg",
	correction: "/services/correction.jpg",
	"correction-retouch": "/services/correction-retouch.jpg",
	"removal-light": "/services/removal-light.jpg",
	"removal-medium": "/services/removal-medium.jpg",
	"removal-high": "/services/removal-high.jpg",
	"lip-blush": "/services/lip-blush.jpg",
};

export function serviceImageSrc(slug: string): string | null {
	return SERVICE_IMAGE_BY_SLUG[slug] ?? null;
}

export function publicServiceImage(imageKey: string | null | undefined, slug: string): string | null {
	if (imageKey?.startsWith("/")) return imageKey;
	if (imageKey) return `/cdn/public/${encodeURIComponent(imageKey)}`;
	return serviceImageSrc(slug);
}

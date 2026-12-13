export type StudioReview = {
	id: string;
	/** Original feedback photo / screenshot — shown as-is. */
	src: string;
	featured?: boolean;
};

/**
 * Customer feedback — original guestbook pages and message screenshots.
 * Display the images unchanged (no translation or reformatting).
 */
export const OWNER_REVIEWS: readonly StudioReview[] = [
	{ id: "08", src: "/reviews/08.jpg", featured: true },
	{ id: "17", src: "/reviews/17.jpg", featured: true },
	{ id: "18", src: "/reviews/18.jpg", featured: true },
	{ id: "16", src: "/reviews/16.jpg", featured: true },
	{ id: "12", src: "/reviews/12.jpg", featured: true },
	{ id: "07", src: "/reviews/07.jpg", featured: true },
	{ id: "02", src: "/reviews/02.jpg", featured: true },
	{ id: "10", src: "/reviews/10.jpg", featured: true },
	{ id: "13", src: "/reviews/13.jpg" },
	{ id: "19", src: "/reviews/19.jpg" },
	{ id: "09", src: "/reviews/09.jpg" },
	{ id: "15", src: "/reviews/15.jpg" },
	{ id: "11", src: "/reviews/11.jpg" },
	{ id: "01", src: "/reviews/01.jpg", featured: true },
	{ id: "03", src: "/reviews/03.jpg" },
	{ id: "04", src: "/reviews/04.jpg" },
	{ id: "06", src: "/reviews/06.jpg", featured: true },
	{ id: "14", src: "/reviews/14.jpg" },
	{ id: "05", src: "/reviews/05.jpg" },
] as const;

export function featuredReviews(limit = 8): StudioReview[] {
	const featured = OWNER_REVIEWS.filter((r) => r.featured);
	if (featured.length >= limit) return featured.slice(0, limit);
	return [...featured, ...OWNER_REVIEWS.filter((r) => !r.featured)].slice(0, limit);
}

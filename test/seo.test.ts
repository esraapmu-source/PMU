import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

describe("Workers HTML for search engines", () => {
	it("serves homepage HTML with studio copy without requiring JavaScript", async () => {
		const response = await SELF.fetch("https://example.com/");
		expect(response.status).toBe(200);
		expect(response.headers.get("content-type")).toMatch(/text\/html/);
		const html = await response.text();
		expect(html).toContain("<h1>");
		expect(html).toMatch(/Esraa|إسراء/);
		expect(html).toMatch(/Microblading|مايكروبليدنج/);
		expect(html).toContain("application/ld+json");
		expect(html).toContain("og:title");
		expect(html).not.toMatch(/Loved my brows|best PMU in the world/i);
	});

	it("publishes owner gallery work from Tanta and keeps reviews empty of fabricated copy", async () => {
		const gallery = await SELF.fetch("https://example.com/gallery");
		const reviews = await SELF.fetch("https://example.com/reviews");
		const galleryHtml = await gallery.text();
		const reviewsHtml = await reviews.text();
		expect(galleryHtml).toMatch(/Tanta|طنطا/);
		expect(galleryHtml).toContain("/gallery/01.jpg");
		expect(reviewsHtml).toMatch(/No approved reviews to display|لا آراء معتمدة/);
		expect(galleryHtml).not.toContain("http://stock-before-after");
		expect(reviewsHtml).not.toMatch(/Loved my brows|best PMU in the world/i);
	});

	it("exposes sitemap and robots", async () => {
		const sitemap = await SELF.fetch("https://example.com/sitemap.xml");
		const robots = await SELF.fetch("https://example.com/robots.txt");
		expect(sitemap.status).toBe(200);
		const xml = await sitemap.text();
		expect(xml).toContain("/services");
		expect(xml).toContain("/services/lip-blush");
		const robotsText = await robots.text();
		expect(robotsText).toContain("Sitemap:");
		expect(robotsText).toContain("Disallow: /admin");
	});
});

describe("private media isolation", () => {
	it("never serves private records on the public CDN", async () => {
		const response = await SELF.fetch(
			"https://example.com/cdn/private/customer/secret.jpg",
		);
		expect(response.status).toBe(404);
		const body = await response.json();
		expect(body).toEqual({ error: "private_media_not_public" });
	});
});

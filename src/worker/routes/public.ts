import { Hono } from "hono";
import { z } from "zod";
import { readBinding } from "../bindings";
import { loadSnapshot } from "../cms/load";
import { renderSearchHtml } from "../cms/html";
import { publicAssets, storageConfigured } from "../media/r2";

export const publicConfigSchema = z.object({
	clerkPublishableKey: z.string().nullable(),
	defaultLocale: z.string(),
	timezone: z.string(),
	currency: z.string(),
	ownerEmail: z.string(),
	adminRegistration: z.literal("disabled"),
});

function localeFromRequest(request: Request): "ar" | "en" {
	const url = new URL(request.url);
	if (url.searchParams.get("lang") === "en") return "en";
	if (request.headers.get("cookie")?.includes("esraa-pmu-lang=en")) return "en";
	return "ar";
}

export const publicRoutes = new Hono<{ Bindings: Env }>()
	.get("/config", (c) => {
		const payload = publicConfigSchema.parse({
			clerkPublishableKey: readBinding(c.env, "CLERK_PUBLISHABLE_KEY") ?? null,
			defaultLocale: c.env.DEFAULT_LOCALE,
			timezone: c.env.TIMEZONE,
			currency: c.env.CURRENCY,
			ownerEmail: c.env.OWNER_EMAIL,
			adminRegistration: "disabled",
		});
		return c.json(payload);
	})
	.get("/site", async (c) => {
		const snapshot = await loadSnapshot(c.env, localeFromRequest(c.req.raw));
		return c.json({
			site: snapshot.site,
			pages: snapshot.pages,
			services: snapshot.services,
			galleryCount: snapshot.galleryCount,
			reviewCount: snapshot.reviewCount,
			locale: snapshot.locale,
			storage: storageConfigured(c.env) ? "configured" : "not_configured",
		});
	})
	.get("/search", async (c) => {
		const q = c.req.query("q") ?? "";
		const snapshot = await loadSnapshot(c.env, localeFromRequest(c.req.raw));
		if (c.req.header("accept")?.includes("text/html")) {
			return c.html(renderSearchHtml(snapshot, q));
		}
		const needle = q.trim().toLowerCase();
		const pages = Object.entries(snapshot.pages)
			.filter(([, page]) =>
				`${page.title} ${page.body} ${page.excerpt}`.toLowerCase().includes(needle),
			)
			.map(([slug, page]) => ({
				href: slug === "home" ? "/" : `/${slug}`,
				title: page.title,
			}));
		const services = snapshot.services
			.filter((service) =>
				`${service.nameAr} ${service.nameEn} ${service.descriptionAr} ${service.descriptionEn}`
					.toLowerCase()
					.includes(needle),
			)
			.map((service) => ({
				href: `/services/${service.slug}`,
				title: snapshot.locale === "en" ? service.nameEn : service.nameAr,
			}));
		return c.json({ query: q, results: [...pages, ...services] });
	});

export async function servePublicObject(env: Env, key: string): Promise<Response> {
	const bucket = publicAssets(env);
	if (!bucket) return new Response("not_configured", { status: 503 });
	const object = await bucket.get(key);
	if (!object) return new Response("not_found", { status: 404 });
	const headers = new Headers();
	headers.set(
		"content-type",
		object.httpMetadata?.contentType ?? "application/octet-stream",
	);
	headers.set("cache-control", "public, max-age=86400");
	return new Response(object.body, { headers });
}

export { localeFromRequest };

import { Hono } from "hono";
import { isEmailEnabled, readBinding } from "./bindings";
import { databaseConfigured } from "./db/client";
import {
	decorateSpaHtml,
	pageFromPath,
	renderDocument,
	sitemapXml,
} from "./cms/html";
import { loadSnapshot } from "./cms/load";
import { healthResponseSchema } from "./health";
import { storageConfigured } from "./media/r2";
import { adminRoutes } from "./routes/admin";
import { adminCmsRoutes } from "./routes/admin-cms";
import { adminMediaRoutes } from "./routes/admin-media";
import { bookingRoutes } from "./routes/booking";
import { localeFromRequest, publicRoutes, servePublicObject } from "./routes/public";
import { handleScheduled } from "./scheduled";

const app = new Hono<{ Bindings: Env }>();

app.get("/api/health", (c) => {
	const emailEnabled = isEmailEnabled(c.env);
	const payload = {
		ok: true as const,
		service: c.env.APP_NAME,
		time: new Date().toISOString(),
		timezone: c.env.TIMEZONE,
		currency: c.env.CURRENCY,
		defaultLocale: c.env.DEFAULT_LOCALE,
		runtime: "cloudflare-workers" as const,
		emailEnabled,
		integrations: {
			database: databaseConfigured(c.env) ? "configured" : "not_configured",
			clerk:
				readBinding(c.env, "CLERK_SECRET_KEY") &&
				readBinding(c.env, "CLERK_PUBLISHABLE_KEY")
					? "configured"
					: "not_configured",
			email: emailEnabled ? ("enabled" as const) : ("disabled" as const),
			r2: storageConfigured(c.env) ? "configured" : "not_configured",
		},
	};

	return c.json(healthResponseSchema.parse(payload));
});

app.route("/api/public/booking", bookingRoutes);
app.route("/api/public", publicRoutes);
app.route("/api/admin/cms", adminCmsRoutes);
app.route("/api/admin/media", adminMediaRoutes);
app.route("/api/admin", adminRoutes);

app.get("/cdn/private/*", (c) =>
	c.json({ error: "private_media_not_public" }, 404),
);

app.get("/cdn/public/*", async (c) => {
	const url = new URL(c.req.url);
	const key = decodeURIComponent(url.pathname.replace(/^\/cdn\/public\//, ""));
	if (!key || key.includes("..")) return c.body(null, 400);
	return servePublicObject(c.env, key);
});

app.get("/robots.txt", (c) =>
	c.text(
		"User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/admin\nDisallow: /cdn/private\nSitemap: /sitemap.xml\n",
	),
);

app.get("/sitemap.xml", async (c) => {
	const origin = new URL(c.req.url).origin;
	const snapshot = await loadSnapshot(c.env, localeFromRequest(c.req.raw));
	return c.body(sitemapXml(origin, snapshot), 200, {
		"content-type": "application/xml; charset=utf-8",
	});
});

app.get("/", (c) => htmlPage(c));
app.get("/services", (c) => htmlPage(c));
app.get("/services/:slug", (c) => htmlPage(c));
app.get("/gallery", (c) => htmlPage(c));
app.get("/about", (c) => htmlPage(c));
app.get("/reviews", (c) => htmlPage(c));
app.get("/faq", (c) => htmlPage(c));
app.get("/contact", (c) => htmlPage(c));
app.get("/book", (c) => htmlPage(c));
app.get("/privacy", (c) => htmlPage(c));
app.get("/booking-policy", (c) => htmlPage(c));
app.get("/search", (c) => htmlPage(c));

app.notFound(async (c) => {
	if (pageFromPath(new URL(c.req.url).pathname)) {
		return htmlPage(c);
	}
	const assets = Reflect.get(c.env, "ASSETS") as Fetcher | undefined;
	if (assets) {
		return assets.fetch(c.req.raw);
	}
	return c.json({ error: "not_found" }, 404);
});

async function htmlPage(c: { env: Env; req: { raw: Request; url: string } }) {
	const url = new URL(c.req.url);
	const locale = localeFromRequest(c.req.raw);
	const snapshot = await loadSnapshot(c.env, locale, "published");
	const assets = Reflect.get(c.env, "ASSETS") as Fetcher | undefined;
	if (assets) {
		const index = await assets.fetch(new Request(new URL("/index.html", url.origin)));
		if (index.ok) {
			return decorateSpaHtml(
				index,
				snapshot,
				url.pathname,
				url.search.slice(1),
			);
		}
	}
	const html = renderDocument(snapshot, url.pathname, url.search.slice(1));
	return new Response(html, {
		headers: {
			"content-type": "text/html; charset=utf-8",
			"cache-control": "public, max-age=60",
		},
	});
}

export default {
	fetch: app.fetch,
	async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
		ctx.waitUntil(handleScheduled(env));
	},
};

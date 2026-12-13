import {
	CATALOG_FOR_SEO,
	DEFAULT_PAGES,
	DEFAULT_SITE,
	type PublicPageSlug,
	type SiteDocument,
} from "../../shared/site";

export type PublicService = {
	slug: string;
	nameAr: string;
	nameEn: string;
	priceEgp: number;
	descriptionAr: string;
	descriptionEn: string;
	imageKey: string | null;
};

export type SiteSnapshot = {
	site: SiteDocument;
	pages: Record<string, { title: string; body: string; excerpt: string }>;
	services: PublicService[];
	galleryCount: number;
	reviewCount: number;
	locale: "ar" | "en";
};

export function defaultSnapshot(locale: "ar" | "en" = "ar"): SiteSnapshot {
	const pages: SiteSnapshot["pages"] = {};
	for (const [slug, page] of Object.entries(DEFAULT_PAGES)) {
		pages[slug] =
			locale === "en"
				? { title: page.titleEn, body: page.bodyEn, excerpt: page.excerptEn }
				: { title: page.titleAr, body: page.bodyAr, excerpt: page.excerptAr };
	}
	return {
		site: DEFAULT_SITE,
		pages,
		services: CATALOG_FOR_SEO.map((service) => ({
			...service,
			descriptionAr: "",
			descriptionEn: "",
			imageKey: null,
		})),
		galleryCount: 0,
		reviewCount: 0,
		locale,
	};
}

export function escapeHtml(value: string): string {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;");
}

function paragraphs(body: string): string {
	return body
		.split(/\n+/)
		.map((part) => part.trim())
		.filter(Boolean)
		.map((part) => `<p>${escapeHtml(part)}</p>`)
		.join("");
}

function publicUrl(key: string | null): string {
	return key ? `/cdn/public/${encodeURIComponent(key)}` : "";
}

export function pageFromPath(pathname: string): {
	slug: PublicPageSlug | "services" | "service";
	serviceSlug?: string;
	search?: string;
} | null {
	const path = pathname.replace(/\/+$/, "") || "/";
	if (path === "/") return { slug: "home" };
	if (path === "/services") return { slug: "services" };
	const service = /^\/services\/([^/]+)$/.exec(path);
	if (service) return { slug: "service", serviceSlug: decodeURIComponent(service[1]) };
	const known: PublicPageSlug[] = [
		"about",
		"faq",
		"contact",
		"gallery",
		"reviews",
		"book",
		"privacy",
		"booking-policy",
	];
	const slug = path.slice(1) as PublicPageSlug;
	if (known.includes(slug)) return { slug };
	return null;
}

export function renderMainHtml(snapshot: SiteSnapshot, pathname: string, query = ""): string {
	const parsed = pageFromPath(pathname);
	const brand =
		snapshot.locale === "en"
			? snapshot.site.branding.nameEn
			: snapshot.site.branding.nameAr;
	const tagline =
		snapshot.locale === "en"
			? snapshot.site.branding.taglineEn
			: snapshot.site.branding.taglineAr;
	const logo = publicUrl(snapshot.site.branding.logoKey);
	const banner = publicUrl(snapshot.site.banner.imageKey);

	if (pathname === "/search" || query.startsWith("q=")) {
		const q = new URLSearchParams(query.startsWith("q=") ? query : query).get("q") ?? "";
		return renderSearchHtml(snapshot, q);
	}

	if (!parsed) {
		return `<article><h1>404</h1></article>`;
	}

	if (parsed.slug === "services") {
		const items = snapshot.services
			.map(
				(service) => `<li>
					<a href="/services/${escapeHtml(service.slug)}">
						<h2>${escapeHtml(snapshot.locale === "en" ? service.nameEn : service.nameAr)}</h2>
						<p>${service.priceEgp} EGP</p>
					</a>
				</li>`,
			)
			.join("");
		return `<article>
			<h1>${escapeHtml(snapshot.locale === "en" ? "Services" : "الخدمات")}</h1>
			<p>${escapeHtml(
				snapshot.locale === "en"
					? "Prices are in EGP. Public booking stays off until duration is configured."
					: "الأسعار بالجنيه المصري. الحجز العام يبقى مغلقًا حتى تُضبط المدة.",
			)}</p>
			<ul>${items}</ul>
		</article>`;
	}

	if (parsed.slug === "service" && parsed.serviceSlug) {
		const service = snapshot.services.find((row) => row.slug === parsed.serviceSlug);
		if (!service) return `<article><h1>404</h1></article>`;
		const name = snapshot.locale === "en" ? service.nameEn : service.nameAr;
		const description =
			snapshot.locale === "en" ? service.descriptionEn : service.descriptionAr;
		const img = publicUrl(service.imageKey);
		return `<article>
			<h1>${escapeHtml(name)}</h1>
			<p>${service.priceEgp} EGP</p>
			${img ? `<img alt="" src="${escapeHtml(img)}" />` : ""}
			${description ? paragraphs(description) : "<p></p>"}
			<p><a href="/book">${escapeHtml(snapshot.locale === "en" ? "Booking entry" : "مدخل الحجز")}</a></p>
		</article>`;
	}

	const page = snapshot.pages[parsed.slug] ?? {
		title: brand,
		body: "",
		excerpt: "",
	};

	if (parsed.slug === "home") {
		return `<article>
			${logo ? `<img alt="${escapeHtml(brand)}" src="${escapeHtml(logo)}" />` : ""}
			<p>${escapeHtml(tagline)}</p>
			<h1>${escapeHtml(page.title)}</h1>
			${banner ? `<img alt="" src="${escapeHtml(banner)}" />` : ""}
			${paragraphs(page.body)}
			<p><a href="/book">${escapeHtml(snapshot.locale === "en" ? "Start booking" : "ابدئي الحجز")}</a></p>
			<section>
				<h2>${escapeHtml(snapshot.locale === "en" ? "Services" : "الخدمات")}</h2>
				<ul>${snapshot.services
					.map(
						(service) =>
							`<li>${escapeHtml(
								snapshot.locale === "en" ? service.nameEn : service.nameAr,
							)} — ${service.priceEgp} EGP</li>`,
					)
					.join("")}</ul>
			</section>
		</article>`;
	}

	if (parsed.slug === "gallery" && snapshot.galleryCount === 0) {
		return `<article><h1>${escapeHtml(page.title)}</h1>${paragraphs(page.body)}</article>`;
	}

	if (parsed.slug === "reviews" && snapshot.reviewCount === 0) {
		return `<article><h1>${escapeHtml(page.title)}</h1>${paragraphs(page.body)}</article>`;
	}

	return `<article>
		<h1>${escapeHtml(page.title)}</h1>
		${paragraphs(page.body)}
	</article>`;
}

export function renderSearchHtml(snapshot: SiteSnapshot, query: string): string {
	const q = query.trim().toLowerCase();
	const hits: { href: string; title: string }[] = [];
	if (q) {
		for (const [slug, page] of Object.entries(snapshot.pages)) {
			const hay = `${page.title} ${page.body} ${page.excerpt}`.toLowerCase();
			if (hay.includes(q)) hits.push({ href: slug === "home" ? "/" : `/${slug}`, title: page.title });
		}
		for (const service of snapshot.services) {
			const hay = `${service.nameAr} ${service.nameEn} ${service.descriptionAr} ${service.descriptionEn}`.toLowerCase();
			if (hay.includes(q)) {
				hits.push({
					href: `/services/${service.slug}`,
					title: snapshot.locale === "en" ? service.nameEn : service.nameAr,
				});
			}
		}
	}
	const items = hits
		.map((hit) => `<li><a href="${escapeHtml(hit.href)}">${escapeHtml(hit.title)}</a></li>`)
		.join("");
	return `<article>
		<h1>${escapeHtml(snapshot.locale === "en" ? "Search" : "بحث")}</h1>
		<form action="/search" method="get"><input name="q" value="${escapeHtml(query)}" /><button type="submit">OK</button></form>
		${hits.length ? `<ul>${items}</ul>` : `<p>${escapeHtml(snapshot.locale === "en" ? "No published matches." : "لا نتائج منشورة.")}</p>`}
	</article>`;
}

export function renderDocument(snapshot: SiteSnapshot, pathname: string, query = ""): string {
	const brand =
		snapshot.locale === "en"
			? snapshot.site.branding.nameEn
			: snapshot.site.branding.nameAr;
	const parsed = pageFromPath(pathname);
	const pageKey = parsed?.slug === "service" ? "home" : parsed?.slug === "services" ? "home" : parsed?.slug ?? "home";
	const page = snapshot.pages[pageKey] ?? { title: brand, body: "", excerpt: "" };
	const title = parsed?.slug === "services" ? `${brand} — Services` : page.title;
	const description = page.excerpt || page.body.slice(0, 160);
	const urlPath = pathname || "/";
	const ogImage = publicUrl(snapshot.site.branding.logoKey);
	const dir = snapshot.locale === "ar" ? "rtl" : "ltr";
	const colors = snapshot.site.branding.colors;
	const jsonLd = {
		"@context": "https://schema.org",
		"@type": "BeautySalon",
		name: brand,
		description,
		url: urlPath,
		address: { "@type": "PostalAddress", addressLocality: "Cairo", addressCountry: "EG" },
	};
	const main = renderMainHtml(snapshot, pathname, query);
	return `<!doctype html>
<html lang="${snapshot.locale}" dir="${dir}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}" />
<meta property="og:title" content="${escapeHtml(title)}" />
<meta property="og:description" content="${escapeHtml(description)}" />
<meta property="og:type" content="website" />
${ogImage ? `<meta property="og:image" content="${escapeHtml(ogImage)}" />` : ""}
<meta name="twitter:card" content="summary_large_image" />
<link rel="canonical" href="${escapeHtml(urlPath)}" />
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
<style>
:root{--ivory:${escapeHtml(colors.ivory)};--nude:${escapeHtml(colors.nude)};--rose:${escapeHtml(colors.roseBrown)};--gold:${escapeHtml(colors.champagne)};--ink:${escapeHtml(colors.deepBrown)};}
body{margin:0;background:var(--ivory);color:var(--ink);font-family:"IBM Plex Sans Arabic",system-ui,sans-serif;}
h1,h2{font-family:"Cormorant Garamond","Noto Naskh Arabic",serif;font-weight:500;}
a{color:var(--ink);}
main{max-width:56rem;margin:0 auto;padding:2rem 1rem;}
</style>
</head>
<body>
<header><a href="/">${escapeHtml(brand)}</a></header>
<main id="root">${main}</main>
<noscript>${main}</noscript>
</body>
</html>`;
}

export function decorateSpaHtml(
	index: Response,
	snapshot: SiteSnapshot,
	pathname: string,
	query = "",
): Response {
	const brand =
		snapshot.locale === "en"
			? snapshot.site.branding.nameEn
			: snapshot.site.branding.nameAr;
	const parsed = pageFromPath(pathname);
	const pageKey =
		parsed?.slug === "service" || parsed?.slug === "services"
			? "home"
			: (parsed?.slug ?? "home");
	const page = snapshot.pages[pageKey] ?? { title: brand, body: "", excerpt: "" };
	const title = parsed?.slug === "services" ? `${brand} — Services` : page.title;
	const description = page.excerpt || page.body.slice(0, 160);
	const main = renderMainHtml(snapshot, pathname, query);
	const dir = snapshot.locale === "ar" ? "rtl" : "ltr";
	return new HTMLRewriter()
		.on("html", {
			element(element) {
				element.setAttribute("lang", snapshot.locale);
				element.setAttribute("dir", dir);
			},
		})
		.on("title", {
			element(element) {
				element.setInnerContent(title);
			},
		})
		.on("#root", {
			element(element) {
				element.setInnerContent(main, { html: true });
			},
		})
		.on("head", {
			element(element) {
				element.append(
					`<meta name="description" content="${escapeHtml(description)}" />
<meta property="og:title" content="${escapeHtml(title)}" />
<meta property="og:description" content="${escapeHtml(description)}" />
<meta property="og:type" content="website" />
<script type="application/ld+json">${JSON.stringify({
						"@context": "https://schema.org",
						"@type": "BeautySalon",
						name: brand,
						description,
					})}</script>
<noscript>${main}</noscript>`,
					{ html: true },
				);
			},
		})
		.transform(index);
}

export function sitemapXml(origin: string, snapshot: SiteSnapshot): string {
	const paths = ["/", "/services", "/gallery", "/about", "/reviews", "/faq", "/contact", "/book", "/privacy", "/booking-policy"];
	for (const service of snapshot.services) {
		paths.push(`/services/${service.slug}`);
	}
	const urls = paths
		.map(
			(path) =>
				`<url><loc>${escapeHtml(origin + path)}</loc><changefreq>weekly</changefreq></url>`,
		)
		.join("");
	return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`;
}

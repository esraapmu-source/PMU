import {
	galleryByArea,
	homePerfectResults,
	OWNER_GALLERY,
	OWNER_LOGO_SRC,
} from "../../shared/gallery";
import { featuredReviews, OWNER_REVIEWS } from "../../shared/reviews";
import { OWNER_VIDEOS } from "../../shared/videos";
import {
	CATALOG_FOR_SEO,
	DEFAULT_PAGES,
	DEFAULT_SITE,
	HOME_HERO,
	type PublicPageSlug,
	type SiteDocument,
} from "../../shared/site";
import { serviceImageSrc } from "../../shared/service-images";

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

export function defaultSnapshot(locale: "ar" | "en" = "en"): SiteSnapshot {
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
		galleryCount: OWNER_GALLERY.length,
		reviewCount: OWNER_REVIEWS.length,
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
	const logo = publicUrl(snapshot.site.branding.logoKey) || OWNER_LOGO_SRC;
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
		const img =
			service.imageKey?.startsWith("/")
				? service.imageKey
				: publicUrl(service.imageKey) || serviceImageSrc(service.slug);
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
		const work = homePerfectResults()
			.map(
				(item) =>
					`<figure><img src="${escapeHtml(item.src)}" alt="${escapeHtml(
						snapshot.locale === "en" ? item.altEn : item.altAr,
					)}" /></figure>`,
			)
			.join("");
		return `<article>
			${logo ? `<img alt="${escapeHtml(brand)}" src="${escapeHtml(logo)}" />` : ""}
			<h1>${escapeHtml(snapshot.locale === "en" ? HOME_HERO.titleEn : HOME_HERO.titleAr)}</h1>
			${banner ? `<img alt="" src="${escapeHtml(banner)}" />` : ""}
			${paragraphs(snapshot.locale === "en" ? HOME_HERO.bodyEn : HOME_HERO.bodyAr)}
			<p><a href="/book">${escapeHtml(snapshot.locale === "en" ? "Start booking" : "ابدئي الحجز")}</a></p>
			<p><a href="/gallery">${escapeHtml(snapshot.locale === "en" ? "See the work" : "شاهدي الأعمال")}</a></p>
			<section>
				<h2>${escapeHtml(
					snapshot.locale === "en"
						? "Common questions about brows & lips"
						: "أسئلة شائعة عن الحواجب والشفايف",
				)}</h2>
				<p>${escapeHtml(
					snapshot.locale === "en"
						? "Israa Maher answers the questions clients ask most often before booking."
						: "إسراء ماهر تجيب عن الأسئلة التي تُطرح أكثر قبل الحجز.",
				)}</p>
				${OWNER_VIDEOS.map(
					(video) =>
						`<figure><video controls playsinline preload="metadata" src="${escapeHtml(video.src)}"></video><figcaption>${escapeHtml(
							snapshot.locale === "en" ? video.titleEn : video.titleAr,
						)} — ${escapeHtml(
							snapshot.locale === "en" ? video.captionEn : video.captionAr,
						)}</figcaption></figure>`,
				).join("")}
			</section>
			<section>
				<h2>${escapeHtml(snapshot.locale === "en" ? "Perfect results" : "نتائج مثالية")}</h2>
				<div>${work}</div>
				<p>${escapeHtml(snapshot.locale === "en" ? HOME_HERO.noteEn : HOME_HERO.noteAr)}</p>
			</section>
			<section>
				<h2>${escapeHtml(
					snapshot.locale === "en" ? "Customers feedback" : "آراء العميلات",
				)}</h2>
				<p>${escapeHtml(
					snapshot.locale === "en"
						? "A studio habit since day one: write your opinion in the book, so it lasts forever."
						: "عادة الاستوديو منذ البداية: اكتبي رأيك في الدفتر ليبقى للأبد.",
				)}</p>
				${featuredReviews(6)
					.map(
						(review) =>
							`<figure><img src="${escapeHtml(review.src)}" alt="" /></figure>`,
					)
					.join("")}
				<p><a href="/reviews">${escapeHtml(
					snapshot.locale === "en"
						? "See all customers feedback"
						: "شاهدي كل آراء العميلات",
				)}</a></p>
			</section>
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

	if (parsed.slug === "gallery") {
		const figureList = (area: "brows" | "lips") =>
			galleryByArea(area)
				.map(
					(item) =>
						`<figure><img src="${escapeHtml(item.src)}" alt="${escapeHtml(
							snapshot.locale === "en" ? item.altEn : item.altAr,
						)}" width="800" height="1000" /></figure>`,
				)
				.join("");
		return `<article>
			<h1>${escapeHtml(page.title)}</h1>
			${paragraphs(page.body)}
			<section>
				<h2>${escapeHtml(snapshot.locale === "en" ? "Brows" : "الحواجب")}</h2>
				<div>${figureList("brows")}</div>
			</section>
			<section>
				<h2>${escapeHtml(snapshot.locale === "en" ? "Lips" : "الشفايف")}</h2>
				<div>${figureList("lips")}</div>
			</section>
		</article>`;
	}

	if (parsed.slug === "reviews") {
		const figures = OWNER_REVIEWS.map(
			(review) =>
				`<figure><img src="${escapeHtml(review.src)}" alt="" /></figure>`,
		).join("");
		return `<article>
			<h1>${escapeHtml(page.title)}</h1>
			${paragraphs(page.body)}
			<p>${escapeHtml(
				snapshot.locale === "en"
					? "A studio habit since day one: write your opinion in the book, so it lasts forever."
					: "عادة الاستوديو منذ البداية: اكتبي رأيك في الدفتر ليبقى للأبد.",
			)}</p>
			<div>${figures}</div>
		</article>`;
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
		address: { "@type": "PostalAddress", addressLocality: "Tanta", addressCountry: "EG" },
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
main{max-width:56rem;margin:0 auto;padding:1.25rem 1rem 5rem;}
img{max-width:100%;height:auto;background:transparent;}
figure{margin:0 0 1rem;border-radius:1.25rem;overflow:hidden;}
@media(min-width:640px){main{padding:2rem 1rem;}}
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

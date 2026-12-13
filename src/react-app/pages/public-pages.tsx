import { Link, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { buttonVariants } from "@/components/ui/button-variants";
import { mediaUrl, usePublicSite } from "@/hooks/use-public-site";
import { STUDIO } from "@/lib/studio";
import { cn } from "@/lib/utils";

function pageCopy(
	pages: Record<string, { title: string; body: string; excerpt: string }> | undefined,
	slug: string,
	fallbackTitle: string,
	fallbackBody: string,
) {
	return pages?.[slug] ?? { title: fallbackTitle, body: fallbackBody, excerpt: "" };
}

export function HomePage() {
	const { t, i18n } = useTranslation();
	const site = usePublicSite();
	const locale = i18n.resolvedLanguage === "en" ? "en" : "ar";
	const branding = site.data?.site.branding;
	const banner = mediaUrl(site.data?.site.banner.imageKey);
	const logo = mediaUrl(branding?.logoKey);
	const copy = pageCopy(site.data?.pages, "home", t("home.headline"), t("home.lead"));

	return (
		<section className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
			<div>
				<p className="text-xs uppercase tracking-[0.25em] text-rose-brown">
					{t("home.eyebrow")}
				</p>
				<h1 className="mt-4 font-serif text-5xl leading-tight md:text-7xl">
					{copy.title}
				</h1>
				<p className="mt-6 max-w-xl text-lg leading-relaxed text-deep-brown/80 whitespace-pre-line">
					{copy.body}
				</p>
				<div className="mt-8 flex flex-wrap gap-3">
					<Link to="/book" className={cn(buttonVariants())}>
						{t("home.ctaBook")}
					</Link>
					<Link to="/services" className={cn(buttonVariants({ variant: "outline" }))}>
						{t("home.ctaServices")}
					</Link>
				</div>
			</div>
			<div className="aspect-[4/5] overflow-hidden rounded-[2rem] bg-linear-to-br from-nude via-ivory to-rose-brown/50 shadow-inner">
				{banner ? (
					<img src={banner} alt="" className="h-full w-full object-cover" />
				) : (
					<div className="flex h-full flex-col justify-end p-8">
						{logo ? <img src={logo} alt="" className="mb-6 max-h-16 w-auto" /> : null}
						<p className="font-serif text-3xl">
							{locale === "en" ? STUDIO.nameEn : STUDIO.nameAr}
						</p>
					</div>
				)}
			</div>
		</section>
	);
}

export function ServicesPage() {
	const { t, i18n } = useTranslation();
	const site = usePublicSite();
	const locale = i18n.resolvedLanguage === "en" ? "en" : "ar";
	const services = site.data?.services ?? [];

	return (
		<section>
			<h1 className="font-serif text-4xl">{t("services.title")}</h1>
			<p className="mt-3 max-w-2xl text-deep-brown/75">{t("services.intro")}</p>
			<ul className="mt-8 grid gap-4 md:grid-cols-2">
				{services.map((service) => (
					<li key={service.slug}>
						<Link
							to={`/services/${service.slug}`}
							className="block rounded-2xl border border-nude bg-white/40 p-5 hover:border-champagne"
						>
							<p className="font-serif text-2xl">
								{locale === "en" ? service.nameEn : service.nameAr}
							</p>
							<p className="mt-2 text-sm text-rose-brown">
								{t("services.price", { amount: service.priceEgp })}
							</p>
							<p className="mt-3 text-xs uppercase tracking-wide text-deep-brown/55">
								{t("services.bookingClosed")}
							</p>
						</Link>
					</li>
				))}
			</ul>
		</section>
	);
}

export function ServiceDetailPage() {
	const { slug } = useParams();
	const { t, i18n } = useTranslation();
	const site = usePublicSite();
	const locale = i18n.resolvedLanguage === "en" ? "en" : "ar";
	const service = site.data?.services.find((row) => row.slug === slug);
	if (!service) {
		return (
			<section>
				<h1 className="font-serif text-4xl">404</h1>
			</section>
		);
	}
	const image = mediaUrl(service.imageKey);
	const description = locale === "en" ? service.descriptionEn : service.descriptionAr;
	return (
		<section className="grid gap-8 md:grid-cols-2">
			{image ? (
				<img src={image} alt="" className="rounded-[2rem] object-cover" />
			) : (
				<div className="min-h-64 rounded-[2rem] bg-nude/40" />
			)}
			<div>
				<h1 className="font-serif text-5xl">
					{locale === "en" ? service.nameEn : service.nameAr}
				</h1>
				<p className="mt-4 text-rose-brown">
					{t("services.price", { amount: service.priceEgp })}
				</p>
				<p className="mt-6 whitespace-pre-line text-deep-brown/80">{description}</p>
				<Link to="/book" className={cn(buttonVariants(), "mt-8 inline-flex")}>
					{t("home.ctaBook")}
				</Link>
			</div>
		</section>
	);
}

export function CmsPage({ slug, fallbackTitle, fallbackBody }: {
	slug: string;
	fallbackTitle: string;
	fallbackBody: string;
}) {
	const site = usePublicSite();
	const copy = pageCopy(site.data?.pages, slug, fallbackTitle, fallbackBody);
	return (
		<section className="max-w-2xl">
			<h1 className="font-serif text-4xl">{copy.title}</h1>
			<p className="mt-4 whitespace-pre-line leading-relaxed text-deep-brown/80">
				{copy.body}
			</p>
		</section>
	);
}

export function ContactPage() {
	const { t } = useTranslation();
	const site = usePublicSite();
	const copy = pageCopy(site.data?.pages, "contact", t("contact.title"), "");
	const whatsapp = site.data?.site.social.whatsappE164;
	return (
		<section className="max-w-2xl">
			<h1 className="font-serif text-4xl">{copy.title}</h1>
			<p className="mt-4 whitespace-pre-line">{copy.body || `${t("contact.email")}: ${STUDIO.ownerEmail}`}</p>
			{whatsapp ? (
				<p className="mt-3">
					<a href={`https://wa.me/${whatsapp.replace(/\D/g, "")}`}>WhatsApp</a>
				</p>
			) : (
				<p className="mt-3 text-deep-brown/75">{t("contact.whatsappSoon")}</p>
			)}
		</section>
	);
}

export function SearchPage() {
	const { t } = useTranslation();
	return (
		<section className="max-w-xl">
			<h1 className="font-serif text-4xl">{t("nav.search")}</h1>
			<form action="/search" method="get" className="mt-6 flex gap-2">
				<input
					name="q"
					className="h-11 flex-1 rounded-full border border-nude px-4"
					placeholder={t("nav.search")}
				/>
				<button type="submit" className={cn(buttonVariants())}>
					{t("nav.search")}
				</button>
			</form>
		</section>
	);
}

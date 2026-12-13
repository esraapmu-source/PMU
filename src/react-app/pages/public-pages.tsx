import { Link, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { buttonVariants } from "@/components/ui/button-variants";
import { StudioContacts } from "@/components/studio-contacts";
import { StudioReviews } from "@/components/studio-reviews";
import { StudioVideos } from "@/components/studio-videos";
import { WorkGallery } from "@/components/work-gallery";
import { useAppLocale } from "@/hooks/use-app-locale";
import { mediaUrl, usePublicSite } from "@/hooks/use-public-site";
import { homePerfectResults, OWNER_LOGO_SRC } from "../../shared/gallery";
import { serviceImageSrc } from "../../shared/service-images";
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
	const { t } = useTranslation();
	const site = usePublicSite();
	const locale = useAppLocale();
	const branding = site.data?.site.branding;
	const banner = mediaUrl(site.data?.site.banner.imageKey);
	const logo = mediaUrl(branding?.logoKey) ?? OWNER_LOGO_SRC;
	return (
		<div className="space-y-12 sm:space-y-16">
			<section className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
				<div>
					<p className="text-[11px] uppercase tracking-[0.28em] text-rose-brown">
						{t("home.eyebrow")}
					</p>
					<h1 className="mt-3 font-serif text-4xl leading-[1.15] sm:text-5xl md:text-7xl">
						{t("home.headline")}
					</h1>
					<p className="mt-5 max-w-xl text-base leading-relaxed text-deep-brown/80 sm:text-lg">
						{t("home.lead")}
					</p>
					<div className="mt-7 flex flex-wrap gap-3">
						<Link to="/book" className={cn(buttonVariants(), "min-h-11")}>
							{t("home.ctaBook")}
						</Link>
						<Link
							to="/gallery"
							className={cn(buttonVariants({ variant: "outline" }), "min-h-11")}
						>
							{t("home.ctaGallery")}
						</Link>
					</div>
				</div>
				<div className="overflow-hidden rounded-[1.75rem] bg-ivory p-4 sm:p-8">
					{banner ? (
						<img src={banner} alt="" className="h-full w-full rounded-2xl object-cover" />
					) : (
						<img
							src={`${logo}?v=2`}
							alt={locale === "en" ? STUDIO.nameEn : STUDIO.nameAr}
							className="mx-auto max-h-72 w-full max-w-md object-contain mix-blend-multiply"
						/>
					)}
				</div>
			</section>
			<StudioVideos />
			<section>
				<div className="mb-4 flex items-end justify-between gap-3">
					<h2 className="font-serif text-3xl sm:text-4xl">{t("home.work")}</h2>
					<Link to="/gallery" className="text-sm text-rose-brown">
						{t("home.ctaGallery")}
					</Link>
				</div>
				<WorkGallery items={homePerfectResults()} layout="strip" />
				<p className="mt-5 max-w-2xl text-xs leading-relaxed text-deep-brown/55">{t("home.note")}</p>
			</section>
			<StudioReviews mode="home" />
		</div>
	);
}

export function ReviewsPage() {
	return <StudioReviews mode="page" />;
}

export function ServicesPage() {
	const { t } = useTranslation();
	const site = usePublicSite();
	const locale = useAppLocale();
	const services = site.data?.services ?? [];

	return (
		<section>
			<div className="flex flex-wrap items-end justify-between gap-4">
				<div className="max-w-2xl">
					<h1 className="font-serif text-4xl">{t("services.title")}</h1>
					<p className="mt-3 text-deep-brown/75">{t("services.intro")}</p>
				</div>
				<Link to="/book" className={cn(buttonVariants(), "min-h-11")}>
					{t("home.ctaBook")}
				</Link>
			</div>
			<ul className="mt-8 grid gap-4 sm:grid-cols-2">
				{services.map((service) => {
					const image = mediaUrl(service.imageKey) ?? serviceImageSrc(service.slug);
					return (
						<li key={service.slug}>
							<Link
								to={`/services/${service.slug}`}
								className="group block overflow-hidden rounded-[1.5rem] border border-nude/60 bg-white/50 transition hover:border-champagne/60"
							>
								{image ? (
									<div className="aspect-[4/3] overflow-hidden bg-nude/25">
										<img
											src={image}
											alt=""
											className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
											loading="lazy"
										/>
									</div>
								) : null}
								<div className="p-5">
									<p className="font-serif text-2xl">
										{locale === "en" ? service.nameEn : service.nameAr}
									</p>
									<p className="mt-2 text-sm text-rose-brown">
										{t("services.price", { amount: service.priceEgp })}
									</p>
								</div>
							</Link>
						</li>
					);
				})}
			</ul>
		</section>
	);
}

export function ServiceDetailPage() {
	const { slug } = useParams();
	const { t } = useTranslation();
	const site = usePublicSite();
	const locale = useAppLocale();
	const service = site.data?.services.find((row) => row.slug === slug);
	if (!service) {
		return (
			<section>
				<h1 className="font-serif text-4xl">404</h1>
			</section>
		);
	}
	const image = mediaUrl(service.imageKey) ?? serviceImageSrc(service.slug);
	const description = locale === "en" ? service.descriptionEn : service.descriptionAr;
	return (
		<section className="grid gap-8 md:grid-cols-2">
			{image ? (
				<img src={image} alt="" className="min-h-64 w-full rounded-[2rem] object-cover" />
			) : (
				<div className="min-h-64 rounded-[2rem] bg-nude/30" />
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

export function GalleryPage() {
	const { t } = useTranslation();
	const site = usePublicSite();
	const copy = pageCopy(
		site.data?.pages,
		"gallery",
		t("gallery.title"),
		t("gallery.empty"),
	);
	return (
		<section className="space-y-14">
			<div className="flex flex-wrap items-end justify-between gap-4">
				<div className="max-w-2xl">
					<p className="text-[11px] uppercase tracking-[0.28em] text-rose-brown">
						{t("gallery.eyebrow")}
					</p>
					<h1 className="mt-3 font-serif text-4xl sm:text-5xl">{copy.title}</h1>
					<p className="mt-3 text-deep-brown/75 whitespace-pre-line">{copy.body}</p>
				</div>
				<Link to="/book" className={cn(buttonVariants(), "min-h-11")}>
					{t("home.ctaBook")}
				</Link>
			</div>

			<div className="space-y-8">
				<div>
					<h2 className="font-serif text-3xl sm:text-4xl">{t("gallery.brows")}</h2>
					<p className="mt-2 max-w-xl text-sm text-deep-brown/65">{t("gallery.browsLead")}</p>
				</div>
				<WorkGallery area="brows" />
			</div>

			<div className="space-y-8">
				<div>
					<h2 className="font-serif text-3xl sm:text-4xl">{t("gallery.lips")}</h2>
					<p className="mt-2 max-w-xl text-sm text-deep-brown/65">{t("gallery.lipsLead")}</p>
				</div>
				<WorkGallery area="lips" />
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
		<div className="space-y-12">
			<section className="max-w-2xl">
				<h1 className="font-serif text-4xl">{copy.title}</h1>
				<p className="mt-4 whitespace-pre-line leading-relaxed text-deep-brown/80">
					{copy.body}
				</p>
			</section>
			{slug === "about" ? <StudioVideos /> : null}
		</div>
	);
}

export function ContactPage() {
	const { t } = useTranslation();
	const site = usePublicSite();
	const copy = pageCopy(site.data?.pages, "contact", t("contact.title"), "");
	return (
		<section className="max-w-2xl">
			<h1 className="font-serif text-4xl">{copy.title}</h1>
			{copy.body ? (
				<p className="mt-4 whitespace-pre-line text-deep-brown/80">{copy.body}</p>
			) : null}
			<StudioContacts className="mt-8" />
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

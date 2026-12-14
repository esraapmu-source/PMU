import type { CSSProperties } from "react";
import { Link, NavLink, Outlet } from "react-router";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/components/language-switcher";
import { StudioContacts } from "@/components/studio-contacts";
import { buttonVariants } from "@/components/ui/button-variants";
import { useAppLocale } from "@/hooks/use-app-locale";
import { mediaUrl, usePublicSite } from "@/hooks/use-public-site";
import { STUDIO } from "@/lib/studio";
import { OWNER_LOGO_SRC } from "../../../shared/gallery";
import { cn } from "@/lib/utils";

const LINKS = [
	{ to: "/", key: "nav.home", vis: "home" },
	{ to: "/gallery", key: "nav.gallery", vis: "gallery" },
	{ to: "/services", key: "nav.services", vis: "services" },
	{ to: "/my-booking", key: "nav.myBooking", vis: "book" },
] as const;

const DOCK = [
	{ to: "/", key: "nav.home" },
	{ to: "/gallery", key: "nav.gallery" },
	{ to: "/services", key: "nav.services" },
	{ to: "/my-booking", key: "nav.myBooking" },
] as const;

export function PublicLayout() {
	const { t } = useTranslation();
	const publicSite = usePublicSite();
	const branding = publicSite.data?.site.branding;
	const visibility = publicSite.data?.site.visibility;
	const colors = branding?.colors;
	const locale = useAppLocale();
	const brand =
		locale === "en"
			? (branding?.nameEn ?? STUDIO.nameEn)
			: (branding?.nameAr ?? STUDIO.nameAr);
	const logo = mediaUrl(branding?.logoKey) ?? OWNER_LOGO_SRC;
	return (
		<div
			className="min-h-dvh bg-ivory text-deep-brown"
			style={
				colors
					? ({
							"--color-ivory": colors.ivory,
							"--color-nude": colors.nude,
							"--color-rose-brown": colors.roseBrown,
							"--color-champagne": colors.champagne,
							"--color-deep-brown": colors.deepBrown,
						} as CSSProperties)
					: undefined
			}
		>
			<header className="sticky top-0 z-40 border-b border-nude/70 bg-ivory/85 pt-[env(safe-area-inset-top)] backdrop-blur-md">
				<div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
					<NavLink to="/" className="flex min-w-0 items-center gap-3">
						<img
							src={`${logo}?v=3`}
							alt={brand}
							className="h-14 w-auto max-w-[11rem] object-contain object-left mix-blend-multiply sm:h-16 sm:max-w-[14rem]"
						/>
						<span className="hidden font-serif text-lg leading-tight tracking-wide text-deep-brown lg:block">
							{brand}
						</span>
					</NavLink>
					<nav className="hidden items-center gap-x-4 gap-y-2 text-sm md:flex">
						{LINKS.filter((link) => visibility?.[link.vis] !== false).map((link) => (
							<NavLink
								key={link.to}
								to={link.to}
								end={link.to === "/"}
								className={({ isActive }) =>
									cn(
										"pb-0.5 transition-colors duration-200",
										isActive
											? "border-b border-champagne text-deep-brown"
											: "text-deep-brown/70 hover:text-deep-brown",
									)
								}
							>
								{t(link.key)}
							</NavLink>
						))}
						<LanguageSwitcher />
						{visibility?.book !== false ? (
							<Link
								to="/book"
								className={cn(buttonVariants({ size: "sm" }), "ms-1 min-h-9")}
							>
								{t("home.ctaBook")}
							</Link>
						) : null}
					</nav>
					<div className="flex items-center gap-2 md:hidden">
						{visibility?.book !== false ? (
							<Link
								to="/book"
								className={cn(buttonVariants({ size: "sm" }), "min-h-9 px-3 text-xs")}
							>
								{t("home.ctaBook")}
							</Link>
						) : null}
						<LanguageSwitcher />
					</div>
				</div>
			</header>
			<main className="mx-auto w-full max-w-6xl px-4 py-6 pb-24 sm:py-10 md:pb-12">
				<Outlet />
			</main>
			<nav className="fixed inset-x-0 bottom-0 z-40 border-t border-nude/80 bg-ivory/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
				<ul className="grid grid-cols-4">
					{DOCK.map((link) => (
						<li key={link.to}>
							<NavLink
								to={link.to}
								end={link.to === "/"}
								className={({ isActive }) =>
									cn(
										"flex min-h-14 flex-col items-center justify-center px-1 text-[11px] tracking-wide",
										isActive ? "text-rose-brown" : "text-deep-brown/65",
									)
								}
							>
								{t(link.key)}
							</NavLink>
						</li>
					))}
				</ul>
			</nav>
			<footer className="border-t border-nude px-4 py-8 pb-28 text-center text-sm text-deep-brown/70 md:pb-8">
				<img
					src={`${logo}?v=3`}
					alt=""
					className="mx-auto mb-3 h-12 w-auto object-contain mix-blend-multiply opacity-90"
				/>
				<p className="font-serif text-lg text-deep-brown">
					{locale === "en"
						? (branding?.taglineEn ?? t("meta.tagline"))
						: (branding?.taglineAr ?? t("meta.tagline"))}
				</p>
				<p className="mt-2">
					{t("footer.rights")} · {locale === "en" ? STUDIO.cityEn : STUDIO.cityAr}
				</p>
				<StudioContacts layout="row" showEmail={false} className="mt-4 text-sm" />
				<div className="mt-4 flex flex-wrap justify-center gap-4">
					<NavLink to="/my-booking">{t("nav.myBooking")}</NavLink>
					<NavLink to="/privacy">{t("nav.privacy")}</NavLink>
					<NavLink to="/booking-policy">{t("nav.bookingPolicy")}</NavLink>
					<NavLink to="/admin">{t("nav.admin")}</NavLink>
				</div>
			</footer>
		</div>
	);
}

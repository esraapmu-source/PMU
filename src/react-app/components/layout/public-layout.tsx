import type { CSSProperties } from "react";
import { NavLink, Outlet } from "react-router";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/components/language-switcher";
import { mediaUrl, usePublicSite } from "@/hooks/use-public-site";
import { STUDIO } from "@/lib/studio";
import { cn } from "@/lib/utils";

const LINKS = [
	{ to: "/", key: "nav.home", vis: "home" },
	{ to: "/services", key: "nav.services", vis: "services" },
	{ to: "/gallery", key: "nav.gallery", vis: "gallery" },
	{ to: "/about", key: "nav.about", vis: "about" },
	{ to: "/book", key: "nav.book", vis: "book" },
	{ to: "/contact", key: "nav.contact", vis: "contact" },
	{ to: "/search", key: "nav.search", vis: "home" },
] as const;

export function PublicLayout() {
	const { t, i18n } = useTranslation();
	const publicSite = usePublicSite();
	const branding = publicSite.data?.site.branding;
	const visibility = publicSite.data?.site.visibility;
	const colors = branding?.colors;
	const locale = i18n.resolvedLanguage === "en" ? "en" : "ar";
	const brand =
		locale === "en"
			? branding?.nameEn ?? STUDIO.nameEn
			: branding?.nameAr ?? STUDIO.nameAr;
	const logo = mediaUrl(branding?.logoKey);
	const instagram = publicSite.data?.site.social.instagram;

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
			<header className="border-b border-nude/80 bg-ivory/90 backdrop-blur">
				<div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
					<NavLink to="/" className="flex items-center gap-3 font-serif text-2xl tracking-wide">
						{logo ? <img src={logo} alt="" className="h-10 w-auto" /> : null}
						{brand}
					</NavLink>
					<nav className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
						{LINKS.filter((link) => visibility?.[link.vis] !== false).map((link) => (
							<NavLink
								key={link.to}
								to={link.to}
								end={link.to === "/"}
								className={({ isActive }) =>
									cn(
										"pb-0.5",
										isActive
											? "border-b border-champagne text-deep-brown"
											: "text-deep-brown/70 hover:text-deep-brown",
									)
								}
							>
								{t(link.key)}
							</NavLink>
						))}
						<NavLink to="/admin" className="text-deep-brown/70 hover:text-deep-brown">
							{t("nav.admin")}
						</NavLink>
						<LanguageSwitcher />
					</nav>
				</div>
			</header>
			<main className="mx-auto w-full max-w-6xl px-4 py-10">
				<Outlet />
			</main>
			<footer className="border-t border-nude px-4 py-8 text-center text-sm text-deep-brown/70">
				<p className="font-serif text-lg text-deep-brown">
					{locale === "en"
						? branding?.taglineEn ?? t("meta.tagline")
						: branding?.taglineAr ?? t("meta.tagline")}
				</p>
				<p className="mt-2">{t("footer.rights")}</p>
				<div className="mt-3 flex justify-center gap-4">
					<NavLink to="/privacy">{t("nav.privacy")}</NavLink>
					<NavLink to="/booking-policy">{t("nav.bookingPolicy")}</NavLink>
					{instagram ? (
						<a href={instagram} rel="noreferrer">
							Instagram
						</a>
					) : null}
				</div>
			</footer>
		</div>
	);
}

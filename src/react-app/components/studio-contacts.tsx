import { Mail, MapPin, MessageCircle } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useAppLocale } from "@/hooks/use-app-locale";
import { usePublicSite } from "@/hooks/use-public-site";
import { STUDIO } from "@/lib/studio";
import { cn } from "@/lib/utils";
import { whatsappHref } from "../../shared/gallery";
import { DEFAULT_SITE } from "../../shared/site";

type StudioContactsProps = {
	className?: string;
	layout?: "stack" | "row";
	showEmail?: boolean;
};

function BrandIcon({ children, label }: { children: ReactNode; label: string }) {
	return (
		<span
			className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center text-rose-brown"
			aria-hidden
			title={label}
		>
			{children}
		</span>
	);
}

function InstagramIcon() {
	return (
		<svg viewBox="0 0 24 24" className="size-4 fill-none stroke-current" strokeWidth="1.8">
			<rect x="3" y="3" width="18" height="18" rx="5" />
			<circle cx="12" cy="12" r="4" />
			<circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
		</svg>
	);
}

function FacebookIcon() {
	return (
		<svg viewBox="0 0 24 24" className="size-4 fill-current">
			<path d="M14 9h3V6h-3c-1.7 0-3 1.3-3 3v2H8v3h3v7h3v-7h3l1-3h-4V9c0-.6.4-1 1-1z" />
		</svg>
	);
}

export function StudioContacts({
	className,
	layout = "stack",
	showEmail = true,
}: StudioContactsProps) {
	const { t } = useTranslation();
	const locale = useAppLocale();
	const site = usePublicSite();
	const social = site.data?.site.social ?? DEFAULT_SITE.social;
	const location = site.data?.site.location ?? DEFAULT_SITE.location;
	const whatsapp = whatsappHref(social.whatsappE164);
	const instagram = social.instagram?.trim();
	const facebook = social.facebook?.trim();
	const tiktok = social.tiktok?.trim();
	const mapsUrl = location.mapsUrl?.trim();
	const address =
		locale === "en"
			? location.addressEn || location.addressAr
			: location.addressAr || location.addressEn;

	const linkClass =
		layout === "row"
			? "inline-flex items-center gap-2 text-deep-brown/80 transition-colors hover:text-rose-brown"
			: "inline-flex items-start gap-3 text-deep-brown/85 transition-colors hover:text-rose-brown";

	return (
		<ul
			className={cn(
				layout === "row"
					? "flex flex-wrap items-center justify-center gap-x-5 gap-y-3"
					: "space-y-4",
				className,
			)}
		>
			{showEmail ? (
				<li>
					<a href={`mailto:${STUDIO.ownerEmail}`} className={linkClass}>
						<Mail className="mt-0.5 size-4 shrink-0 text-rose-brown" aria-hidden />
						<span>
							<span className="sr-only">{t("contact.email")}: </span>
							{STUDIO.ownerEmail}
						</span>
					</a>
				</li>
			) : null}
			{whatsapp ? (
				<li>
					<a href={whatsapp} target="_blank" rel="noreferrer" className={linkClass}>
						<MessageCircle
							className="mt-0.5 size-4 shrink-0 text-rose-brown"
							aria-hidden
						/>
						<span>WhatsApp</span>
					</a>
				</li>
			) : null}
			{instagram ? (
				<li>
					<a href={instagram} target="_blank" rel="noreferrer" className={linkClass}>
						<BrandIcon label="Instagram">
							<InstagramIcon />
						</BrandIcon>
						<span>Instagram</span>
					</a>
				</li>
			) : null}
			{facebook ? (
				<li>
					<a href={facebook} target="_blank" rel="noreferrer" className={linkClass}>
						<BrandIcon label="Facebook">
							<FacebookIcon />
						</BrandIcon>
						<span>Facebook</span>
					</a>
				</li>
			) : null}
			{tiktok ? (
				<li>
					<a href={tiktok} target="_blank" rel="noreferrer" className={linkClass}>
						<BrandIcon label="TikTok">
							<svg viewBox="0 0 24 24" className="size-4 fill-current">
								<path d="M14 3h2.2a5.4 5.4 0 0 0 3.8 3.8V9a7.5 7.5 0 0 1-3.8-1.1V15a5.5 5.5 0 1 1-5.5-5.5c.3 0 .6 0 .9.1v2.3a3.2 3.2 0 1 0 2.3 3.1V3Z" />
							</svg>
						</BrandIcon>
						<span>TikTok</span>
					</a>
				</li>
			) : null}
			{address && mapsUrl ? (
				<li>
					<a href={mapsUrl} target="_blank" rel="noreferrer" className={linkClass}>
						<MapPin className="mt-0.5 size-4 shrink-0 text-rose-brown" aria-hidden />
						<span className={layout === "stack" ? "max-w-md leading-relaxed" : ""}>
							<span className="font-medium text-deep-brown">{t("contact.location")}</span>
							{layout === "stack" ? (
								<>
									<br />
									{address}
								</>
							) : (
								<> — {address}</>
							)}
						</span>
					</a>
				</li>
			) : null}
		</ul>
	);
}

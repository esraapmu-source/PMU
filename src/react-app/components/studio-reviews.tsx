import { useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { useAppLocale } from "@/hooks/use-app-locale";
import {
	featuredReviews,
	OWNER_REVIEWS,
	type StudioReview,
} from "../../shared/reviews";
import { cn } from "@/lib/utils";

function FeedbackPhoto({
	review,
	locale,
	onOpen,
	tilt = 0,
}: {
	review: StudioReview;
	locale: "en" | "ar";
	onOpen: () => void;
	tilt?: number;
}) {
	return (
		<figure
			className="group relative"
			style={{ transform: tilt ? `rotate(${tilt}deg)` : undefined }}
		>
			<button
				type="button"
				onClick={onOpen}
				className="block w-full overflow-hidden rounded-[0.35rem] bg-[#f7f1e8] p-2 shadow-[0_22px_50px_-28px_rgba(53,39,45,0.55)] ring-1 ring-champagne/30 transition duration-500 group-hover:-translate-y-1 group-hover:shadow-[0_28px_60px_-24px_rgba(53,39,45,0.5)]"
				aria-label={
					locale === "en" ? "Open customer feedback" : "فتح رأي العميلة"
				}
			>
				<div className="flex min-h-[14rem] items-center justify-center overflow-hidden rounded-[0.2rem] bg-[#fbf7f1] sm:min-h-[16rem]">
					<img
						src={review.src}
						alt=""
						className="max-h-[22rem] w-full object-contain transition duration-700 group-hover:scale-[1.015]"
						loading="lazy"
					/>
				</div>
			</button>
		</figure>
	);
}

export function StudioReviews({
	className,
	mode = "page",
}: {
	className?: string;
	mode?: "page" | "home";
}) {
	const { t } = useTranslation();
	const locale = useAppLocale();
	const [lightbox, setLightbox] = useState<StudioReview | null>(null);
	const items = mode === "home" ? featuredReviews(8) : [...OWNER_REVIEWS];
	const tilts = [-1.4, 1.1, -0.8, 1.6, -1.2, 0.9, -1.5, 1.3];

	return (
		<section
			className={cn(
				"studio-guestbook relative -mx-4 overflow-hidden px-4 py-12 sm:-mx-0 sm:rounded-[2rem] sm:px-8 sm:py-14",
				className,
			)}
		>
			<div className="pointer-events-none absolute inset-0 studio-guestbook-wash" aria-hidden />
			<div
				className="pointer-events-none absolute -start-10 top-8 h-40 w-40 rounded-full bg-rose-brown/10 blur-3xl"
				aria-hidden
			/>
			<div
				className="pointer-events-none absolute -end-8 bottom-10 h-48 w-48 rounded-full bg-champagne/20 blur-3xl"
				aria-hidden
			/>

			<div className="relative z-[1] space-y-10">
				<div className="mx-auto max-w-2xl text-center">
					<p className="text-[11px] uppercase tracking-[0.28em] text-rose-brown">
						{t("reviews.eyebrow")}
					</p>
					{mode === "page" ? (
						<h1 className="mt-3 font-serif text-3xl sm:text-4xl md:text-5xl">
							{t("reviews.title")}
						</h1>
					) : (
						<h2 className="mt-3 font-serif text-3xl sm:text-4xl md:text-5xl">
							{t("reviews.title")}
						</h2>
					)}
					<p className="mt-4 text-sm leading-relaxed text-deep-brown/75 sm:text-base">
						{t("reviews.lead")}
					</p>
					<p className="mt-3 font-hand text-base text-rose-brown/90 sm:text-lg">
						{t("reviews.habit")}
					</p>
				</div>

				<ul className="mx-auto grid max-w-6xl gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 sm:gap-7">
					{items.map((review, index) => (
						<li key={review.id}>
							<FeedbackPhoto
								review={review}
								locale={locale}
								tilt={tilts[index % tilts.length]}
								onOpen={() => setLightbox(review)}
							/>
						</li>
					))}
				</ul>

				{mode === "home" ? (
					<div className="flex justify-center pt-2">
						<Link
							to="/reviews"
							className="inline-flex min-h-11 items-center rounded-full border border-champagne/50 bg-white/50 px-6 text-sm text-deep-brown/85 backdrop-blur-sm transition hover:border-rose-brown hover:text-deep-brown"
						>
							{t("reviews.ctaAll")}
						</Link>
					</div>
				) : null}
			</div>

			{lightbox ? (
				<div
					className="fixed inset-0 z-50 flex items-center justify-center bg-deep-brown/70 p-4 backdrop-blur-sm"
					role="dialog"
					aria-modal="true"
					onClick={() => setLightbox(null)}
					onKeyDown={(e) => {
						if (e.key === "Escape") setLightbox(null);
					}}
				>
					<button
						type="button"
						className="absolute end-4 top-4 rounded-full bg-ivory/90 px-4 py-2 text-sm text-deep-brown"
						onClick={() => setLightbox(null)}
					>
						{t("gallery.close")}
					</button>
					<img
						src={lightbox.src}
						alt=""
						className="max-h-[88dvh] max-w-full rounded-lg object-contain shadow-2xl"
						onClick={(e) => e.stopPropagation()}
					/>
				</div>
			) : null}
		</section>
	);
}

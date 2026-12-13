import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { useAppLocale } from "@/hooks/use-app-locale";
import { OWNER_VIDEOS, type StudioVideo } from "../../shared/videos";
import { cn } from "@/lib/utils";

export function StudioVideos({
	className,
	videos = OWNER_VIDEOS,
}: {
	className?: string;
	videos?: readonly StudioVideo[];
}) {
	const { t } = useTranslation();
	const locale = useAppLocale();
	const players = useRef<(HTMLVideoElement | null)[]>([]);

	const onPlay = (index: number) => {
		players.current.forEach((player, i) => {
			if (player && i !== index && !player.paused) player.pause();
		});
	};

	if (!videos.length) return null;

	return (
		<section
			className={cn(
				"studio-marble relative -mx-4 overflow-hidden px-4 py-10 sm:-mx-0 sm:rounded-[2rem] sm:px-8 sm:py-12",
				className,
			)}
		>
			<div className="pointer-events-none absolute inset-0 studio-marble-veins" aria-hidden />
			<div className="relative z-[1] space-y-8">
				<div className="mx-auto max-w-2xl text-center">
					<p className="text-[11px] uppercase tracking-[0.28em] text-rose-brown">
						{t("videos.eyebrow")}
					</p>
					<h2 className="mt-3 font-serif text-3xl sm:text-4xl">{t("videos.title")}</h2>
					<p className="mt-3 text-sm leading-relaxed text-deep-brown/75 sm:text-base">
						{t("videos.lead")}
					</p>
				</div>
				<ul className="mx-auto grid max-w-4xl gap-6 sm:grid-cols-2 sm:gap-8">
					{videos.map((video, index) => (
						<li key={video.src} className="flex flex-col">
							<p className="mb-3 text-[11px] uppercase tracking-[0.22em] text-champagne">
								{t(`videos.topic.${video.topic}`)}
							</p>
							<div className="overflow-hidden rounded-[1.5rem] bg-[linear-gradient(145deg,#f3e4dc_0%,#efe6df_45%,#e8d5c8_100%)] shadow-[0_18px_40px_-24px_rgba(53,39,45,0.45)] ring-1 ring-champagne/35">
								<video
									ref={(node) => {
										players.current[index] = node;
									}}
									className="aspect-[9/16] w-full object-cover"
									controls
									playsInline
									preload="metadata"
									controlsList="nodownload"
									onPlay={() => onPlay(index)}
								>
									<source src={video.src} type="video/mp4" />
								</video>
							</div>
							<div className="mt-4 px-0.5">
								<p className="font-serif text-xl leading-snug text-deep-brown sm:text-2xl">
									{locale === "en" ? video.titleEn : video.titleAr}
								</p>
								<p className="mt-2 text-sm leading-relaxed text-deep-brown/72">
									{locale === "en" ? video.captionEn : video.captionAr}
								</p>
							</div>
						</li>
					))}
				</ul>
			</div>
		</section>
	);
}

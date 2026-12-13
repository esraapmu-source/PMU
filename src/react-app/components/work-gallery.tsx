import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAppLocale } from "@/hooks/use-app-locale";
import {
	galleryByArea,
	galleryByCategory,
	OWNER_GALLERY,
	type GalleryArea,
	type GalleryCategory,
	type GalleryItem,
} from "../../shared/gallery";
import { cn } from "@/lib/utils";

export function WorkGallery({
	area,
	category,
	limit,
	layout = "grid",
	items: itemsProp,
}: {
	area?: GalleryArea;
	category?: GalleryCategory;
	limit?: number;
	layout?: "grid" | "strip";
	items?: readonly GalleryItem[];
}) {
	const { t } = useTranslation();
	const locale = useAppLocale();
	const items = useMemo(() => {
		const source = itemsProp
			? [...itemsProp]
			: area
				? galleryByArea(area)
				: category
					? galleryByCategory(category)
					: [...OWNER_GALLERY];
		return limit ? source.slice(0, limit) : source;
	}, [area, category, itemsProp, limit]);
	const [open, setOpen] = useState<number | null>(null);
	const active = open === null ? null : items[open];

	useEffect(() => {
		if (open === null) return;
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") setOpen(null);
			if (event.key === "ArrowRight") {
				setOpen((index) => (index === null ? 0 : (index + 1) % items.length));
			}
			if (event.key === "ArrowLeft") {
				setOpen((index) =>
					index === null ? 0 : (index - 1 + items.length) % items.length,
				);
			}
		};
		window.addEventListener("keydown", onKey);
		const previous = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		return () => {
			window.removeEventListener("keydown", onKey);
			document.body.style.overflow = previous;
		};
	}, [open, items.length]);

	if (!items.length) return null;

	return (
		<>
			<ul
				className={
					layout === "strip"
						? "flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
						: "columns-1 gap-4 sm:columns-2 lg:columns-3"
				}
			>
				{items.map((item, index) => (
					<li
						key={item.src}
						className={cn(
							"overflow-hidden rounded-[1.25rem] bg-nude/25 shadow-sm",
							layout === "strip"
								? "w-[78vw] max-w-sm shrink-0 snap-center sm:w-72"
								: "mb-4 break-inside-avoid",
						)}
					>
						<button
							type="button"
							className="block w-full text-start"
							onClick={() => setOpen(index)}
							aria-label={locale === "en" ? item.altEn : item.altAr}
						>
							<img
								src={item.src}
								alt={locale === "en" ? item.altEn : item.altAr}
								loading="lazy"
								decoding="async"
								className={cn(
									"w-full object-cover transition duration-500 ease-out hover:scale-[1.03]",
									layout === "strip" ? "aspect-[4/5]" : "aspect-[3/4]",
								)}
							/>
						</button>
					</li>
				))}
			</ul>
			{active ? (
				<div
					className="fixed inset-0 z-50 flex items-center justify-center bg-deep-brown/80 p-4 backdrop-blur-sm"
					role="dialog"
					aria-modal="true"
					aria-label={t("gallery.lightbox")}
					onClick={() => setOpen(null)}
				>
					<button
						type="button"
						className="absolute top-4 end-4 rounded-full bg-ivory px-4 py-2 text-sm"
						onClick={() => setOpen(null)}
					>
						{t("gallery.close")}
					</button>
					<img
						src={active.src}
						alt={locale === "en" ? active.altEn : active.altAr}
						className="max-h-[86dvh] max-w-full rounded-2xl object-contain shadow-2xl"
						onClick={(event) => event.stopPropagation()}
					/>
				</div>
			) : null}
		</>
	);
}

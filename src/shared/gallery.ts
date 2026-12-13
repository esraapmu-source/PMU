export const OWNER_LOGO_SRC = "/branding/lets-glow-logo.png";

export type GalleryArea = "brows" | "lips";
export type GalleryKind = "beforeAfter" | "result";

/** @deprecated Prefer GalleryArea + GalleryKind */
export type GalleryCategory = GalleryKind;

export type GalleryItem = {
	src: string;
	area: GalleryArea;
	kind: GalleryKind;
	altAr: string;
	altEn: string;
};

export const OWNER_GALLERY: readonly GalleryItem[] = [
	{
		src: "/gallery/08.jpg",
		area: "brows",
		kind: "beforeAfter",
		altAr: "قبل وبعد — حواجب شعرية بعد الجلسة، إسراء ماهر، طنطا",
		altEn: "Before and after — hair-stroke brows after the session, Israa Maher, Tanta",
	},
	{
		src: "/gallery/11.jpg",
		area: "brows",
		kind: "beforeAfter",
		altAr: "قبل وبعد — تصحيح وتظليل حواجب، إسراء ماهر، طنطا",
		altEn: "Before and after — brow correction and shading, Israa Maher, Tanta",
	},
	{
		src: "/gallery/07.jpg",
		area: "brows",
		kind: "beforeAfter",
		altAr: "قبل وبعد — تصحيح حواجب باهتة إلى شكل محدد، إسراء ماهر، طنطا",
		altEn: "Before and after — faded brows corrected into a defined shape, Israa Maher, Tanta",
	},
	{
		src: "/gallery/06.jpg",
		area: "brows",
		kind: "beforeAfter",
		altAr: "قبل وبعد — تصحيح حواجب من أعمال الاستوديو في طنطا",
		altEn: "Before and after — brow correction from the studio in Tanta",
	},
	{
		src: "/gallery/02.jpg",
		area: "brows",
		kind: "result",
		altAr: "نتيجة حواجب مظللة بعد الجلسة — إسراء ماهر، طنطا",
		altEn: "Shaded brow result after the session — Israa Maher, Tanta",
	},
	{
		src: "/gallery/01.jpg",
		area: "brows",
		kind: "result",
		altAr: "نتيجة حواجب بتقنية الشعرية — إسراء ماهر، طنطا",
		altEn: "Hair-stroke brow result — Israa Maher, Tanta",
	},
	{
		src: "/gallery/16.jpg",
		area: "brows",
		kind: "result",
		altAr: "نتيجة كومبو شعرية وتظليل — إسراء ماهر، طنطا",
		altEn: "Combo hair-stroke and shading result — Israa Maher, Tanta",
	},
	{
		src: "/gallery/14.jpg",
		area: "brows",
		kind: "result",
		altAr: "نتيجة حواجب مع لقطة مقربة للقوس — إسراء ماهر، طنطا",
		altEn: "Brow result with a close-up of the arch — Israa Maher, Tanta",
	},
	{
		src: "/gallery/12.jpg",
		area: "brows",
		kind: "result",
		altAr: "نتيجة حواجب أومبريه محددة — Let's Glow، إسراء ماهر",
		altEn: "Defined ombré brow result — Let's Glow, Israa Maher",
	},
	{
		src: "/gallery/13.jpg",
		area: "brows",
		kind: "result",
		altAr: "نتيجة شعرية عالية الدقة — Let's Glow، إسراء ماهر",
		altEn: "High-definition hair-stroke result — Let's Glow, Israa Maher",
	},
	{
		src: "/gallery/15.jpg",
		area: "brows",
		kind: "result",
		altAr: "نتيجة حواجب بودرة متماثلة — Let's Glow، إسراء ماهر",
		altEn: "Symmetrical powder-brow result — Let's Glow, Israa Maher",
	},
	{
		src: "/gallery/17.jpg",
		area: "brows",
		kind: "result",
		altAr: "نتيجة حواجب كثيفة بتقنية الشعر — Let's Glow، إسراء ماهر",
		altEn: "Full hair-stroke brow result — Let's Glow, Israa Maher",
	},
	{
		src: "/gallery/04.jpg",
		area: "brows",
		kind: "result",
		altAr: "نتيجة حواجب مع شعار Let's Glow — إسراء ماهر",
		altEn: "Brow result with the Let's Glow mark — Israa Maher",
	},
	{
		src: "/gallery/03.jpg",
		area: "brows",
		kind: "result",
		altAr: "تفصيل شعرية للحواجب — إسراء ماهر، طنطا",
		altEn: "Brow hair-stroke detail by Israa Maher, Tanta",
	},
	{
		src: "/gallery/05.jpg",
		area: "brows",
		kind: "result",
		altAr: "حواجب بودرة/أومبريه — إسراء ماهر، طنطا",
		altEn: "Powder/ombre brow work by Israa Maher, Tanta",
	},
	{
		src: "/gallery/18.jpg",
		area: "lips",
		kind: "beforeAfter",
		altAr: "قبل وبعد — توريد شفاه وتحييد اللون الداكن، إسراء ماهر، طنطا",
		altEn: "Before and after — lip blush with dark-tone neutralization, Israa Maher, Tanta",
	},
	{
		src: "/gallery/19.jpg",
		area: "lips",
		kind: "beforeAfter",
		altAr: "قبل وبعد — توريد شفاه وردي محدد، إسراء ماهر، طنطا",
		altEn: "Before and after — defined rosy lip blush, Israa Maher, Tanta",
	},
	{
		src: "/gallery/20.jpg",
		area: "lips",
		kind: "beforeAfter",
		altAr: "قبل وبعد — توريد شفاه بلون وردي دافئ، إسراء ماهر، طنطا",
		altEn: "Before and after — warm rose lip blush, Israa Maher, Tanta",
	},
] as const;

/** Featured brow results for the homepage strip. */
export const HOME_PERFECT_RESULTS = [
	"/gallery/02.jpg",
	"/gallery/01.jpg",
	"/gallery/16.jpg",
	"/gallery/14.jpg",
] as const;

export function galleryByArea(area: GalleryArea): GalleryItem[] {
	return OWNER_GALLERY.filter((item) => item.area === area);
}

export function galleryByCategory(category: GalleryCategory): GalleryItem[] {
	return OWNER_GALLERY.filter((item) => item.kind === category);
}

export function homePerfectResults(): GalleryItem[] {
	const bySrc = new Map(OWNER_GALLERY.map((item) => [item.src, item]));
	return HOME_PERFECT_RESULTS.map((src) => bySrc.get(src)).filter(
		(item): item is GalleryItem => Boolean(item),
	);
}

export function whatsappHref(value: string | null | undefined): string | null {
	if (!value) return null;
	const trimmed = value.trim();
	if (!trimmed) return null;
	if (/^https?:\/\//i.test(trimmed)) return trimmed;
	return `https://wa.me/${trimmed.replace(/\D/g, "")}`;
}

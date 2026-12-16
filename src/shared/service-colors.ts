const SERVICE_COLORS: Record<string, string> = {
	microblading: "#8C4A3A",
	"microblading-retouch": "#C47B6A",
	microshading: "#6B4C7A",
	"microshading-retouch": "#9A7AAB",
	correction: "#2F6F6A",
	"correction-retouch": "#4F8F88",
	"removal-light": "#7A5230",
	"removal-medium": "#7A5230",
	"removal-high": "#7A5230",
	"lip-blush": "#A33B5C",
};

export const REMOVAL_COLOR = "#7A5230";

export function isRemovalSlug(slug: string): boolean {
	return slug === "removal" || slug.startsWith("removal-");
}

const FALLBACK_COLORS = [
	"#8C4A3A",
	"#6B4C7A",
	"#2F6F6A",
	"#A33B5C",
	"#3D5A80",
	"#8A7340",
	"#5C6B4A",
	"#7A3E5C",
];

export function serviceColor(slug: string, stored?: string | null): string {
	if (isRemovalSlug(slug)) return REMOVAL_COLOR;
	if (stored && /^#[0-9A-Fa-f]{6}$/.test(stored)) return stored;
	if (SERVICE_COLORS[slug]) return SERVICE_COLORS[slug];
	let hash = 0;
	for (const char of slug) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
	return FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
}

export function serviceInk(color: string): string {
	const hex = color.replace("#", "");
	if (!/^[0-9A-Fa-f]{6}$/.test(hex)) return "#ffffff";
	const r = Number.parseInt(hex.slice(0, 2), 16);
	const g = Number.parseInt(hex.slice(2, 4), 16);
	const b = Number.parseInt(hex.slice(4, 6), 16);
	const luminance = (r * 299 + g * 587 + b * 114) / 1000;
	return luminance >= 168 ? "#3A2F2C" : "#ffffff";
}

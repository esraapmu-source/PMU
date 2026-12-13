export const APP_LOCALES = ["en", "ar"] as const;
export type AppLocale = (typeof APP_LOCALES)[number];

export const DEFAULT_LOCALE: AppLocale = "en";
export const LANG_COOKIE = "esraa-pmu-lang";

export function resolveLocale(value: string | null | undefined): AppLocale {
	return value === "ar" ? "ar" : "en";
}

export function localeDirection(locale: AppLocale): "ltr" | "rtl" {
	return locale === "ar" ? "rtl" : "ltr";
}

export function localeFromRequest(request: Request): AppLocale {
	const url = new URL(request.url);
	const lang = url.searchParams.get("lang");
	if (lang === "ar" || lang === "en") return lang;
	const cookie = request.headers.get("cookie") ?? "";
	if (cookie.includes(`${LANG_COOKIE}=ar`)) return "ar";
	if (cookie.includes(`${LANG_COOKIE}=en`)) return "en";
	return DEFAULT_LOCALE;
}

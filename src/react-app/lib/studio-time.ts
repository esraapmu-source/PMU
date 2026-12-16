function studioLocale(language: string) {
	return language === "ar" ? "ar-EG" : "en-GB";
}

export function formatStudioWhen(value: string, language: string) {
	return new Date(value).toLocaleString(studioLocale(language), {
		timeZone: "Africa/Cairo",
		dateStyle: "full",
		timeStyle: "short",
		numberingSystem: "latn",
	});
}

export function formatStudioDay(day: string, language: string) {
	return new Date(`${day}T12:00:00Z`).toLocaleDateString(studioLocale(language), {
		timeZone: "Africa/Cairo",
		weekday: "long",
		day: "numeric",
		month: "long",
		numberingSystem: "latn",
	});
}

export function formatStudioDateTime(value: string, language: string) {
	return new Date(value).toLocaleString(studioLocale(language), {
		timeZone: "Africa/Cairo",
		dateStyle: "medium",
		timeStyle: "short",
		numberingSystem: "latn",
	});
}

export function formatStudioTime(value: string, language: string) {
	return new Date(value).toLocaleTimeString(studioLocale(language), {
		timeZone: "Africa/Cairo",
		timeStyle: "short",
		numberingSystem: "latn",
	});
}

export function cairoDayKey(value: string | Date) {
	return new Date(value).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
}

export function localDateIso(value: Date) {
	const year = value.getFullYear();
	const month = String(value.getMonth() + 1).padStart(2, "0");
	const day = String(value.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
}

export function formatStudioMonth(value: Date, language: string) {
	return value.toLocaleString(studioLocale(language), {
		month: "long",
		year: "numeric",
		numberingSystem: "latn",
	});
}

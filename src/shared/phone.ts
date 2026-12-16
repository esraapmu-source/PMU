const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

/** Convert Arabic-Indic and Persian digits to English digits. */
export function toEnglishDigits(value: string): string {
	return [...value]
		.map((char) => {
			const arabic = ARABIC_INDIC.indexOf(char);
			if (arabic >= 0) return String(arabic);
			const persian = PERSIAN_DIGITS.indexOf(char);
			if (persian >= 0) return String(persian);
			return char;
		})
		.join("");
}

export function phoneDigits(value: string): string {
	return toEnglishDigits(value).replace(/\D/g, "");
}

/**
 * Accept a phone typed with English or Arabic digits.
 * Returns English digits for storage, or null when the value is not a phone number.
 */
export function normalizePhone(value: string): string | null {
	const converted = toEnglishDigits(value).trim();
	if (!converted) return null;
	if (/[^\d+\s()-]/.test(converted)) return null;
	const digits = converted.replace(/\D/g, "");
	if (digits.length < 8 || digits.length > 15) return null;
	return digits;
}

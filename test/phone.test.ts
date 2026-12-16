import { describe, expect, it } from "vitest";
import { normalizePhone, phoneDigits, toEnglishDigits } from "../src/shared/phone";

describe("phone digits", () => {
	it("converts Arabic and Persian digits to English digits", () => {
		expect(toEnglishDigits("٠١٠١٢٣٤٥٦٧٨")).toBe("01012345678");
		expect(toEnglishDigits("۰۱۰۱۲۳۴۵۶۷۸")).toBe("01012345678");
	});

	it("stores a phone typed in Arabic digits as English digits", () => {
		expect(normalizePhone("٠١٠١٢٣٤٥٦٧٨")).toBe("01012345678");
		expect(normalizePhone("+٢٠ ١٠١٢٣٤٥٦٧٨")).toBe("201012345678");
		expect(phoneDigits("٠١٠-١٢٣٤-٥٦٧٨")).toBe("01012345678");
	});

	it("rejects a phone that is not digits", () => {
		expect(normalizePhone("اتصل بي")).toBeNull();
		expect(normalizePhone("01012")).toBeNull();
	});
});

import { describe, expect, it } from "vitest";
import { jpegHasExif, sniffImageType, validateUploadBytes } from "../src/worker/media/validate";

function jpeg(exif: boolean): Uint8Array {
	if (!exif) {
		return new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
	}
	return new Uint8Array([
		0xff, 0xd8, 0xff, 0xe1, 0x00, 0x10, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0xff,
		0xd9,
	]);
}

describe("upload validation", () => {
	it("rejects JPEG files that still contain EXIF", () => {
		expect(jpegHasExif(jpeg(true))).toBe(true);
		const result = validateUploadBytes(jpeg(true), "image/jpeg", 1_500_000);
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toBe("exif_present");
	});

	it("accepts a tiny JPEG without EXIF", () => {
		const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0x00, 0x02, 0xff, 0xd9]);
		expect(sniffImageType(bytes)).toBe("image/jpeg");
		expect(jpegHasExif(bytes)).toBe(false);
	});

	it("rejects oversized payloads", () => {
		const bytes = new Uint8Array(16);
		bytes[0] = 0x89;
		bytes[1] = 0x50;
		bytes[2] = 0x4e;
		bytes[3] = 0x47;
		bytes[4] = 0x0d;
		bytes[5] = 0x0a;
		bytes[6] = 0x1a;
		bytes[7] = 0x0a;
		const result = validateUploadBytes(bytes, "image/png", 8);
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toBe("file_too_large");
	});
});

const JPEG_SOI = [0xff, 0xd8];
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const WEBP_RIFF = [0x52, 0x49, 0x46, 0x46];

export const ALLOWED_MEDIA_TYPES = [
	"image/jpeg",
	"image/png",
	"image/webp",
] as const;

export type AllowedMediaType = (typeof ALLOWED_MEDIA_TYPES)[number];

function startsWith(bytes: Uint8Array, sig: number[]): boolean {
	if (bytes.length < sig.length) return false;
	return sig.every((value, index) => bytes[index] === value);
}

export function sniffImageType(bytes: Uint8Array): AllowedMediaType | null {
	if (startsWith(bytes, JPEG_SOI)) return "image/jpeg";
	if (startsWith(bytes, PNG_SIG)) return "image/png";
	if (
		startsWith(bytes, WEBP_RIFF) &&
		bytes.length > 12 &&
		bytes[8] === 0x57 &&
		bytes[9] === 0x45 &&
		bytes[10] === 0x42 &&
		bytes[11] === 0x50
	) {
		return "image/webp";
	}
	return null;
}

export function jpegHasExif(bytes: Uint8Array): boolean {
	if (!startsWith(bytes, JPEG_SOI)) return false;
	let offset = 2;
	while (offset + 4 < bytes.length) {
		if (bytes[offset] !== 0xff) return false;
		const marker = bytes[offset + 1];
		if (marker === 0xda) return false;
		const size = (bytes[offset + 2] << 8) + bytes[offset + 3];
		if (marker === 0xe1) {
			const payload = offset + 4;
			if (
				payload + 4 < bytes.length &&
				bytes[payload] === 0x45 &&
				bytes[payload + 1] === 0x78 &&
				bytes[payload + 2] === 0x69 &&
				bytes[payload + 3] === 0x66
			) {
				return true;
			}
		}
		offset += 2 + size;
	}
	return false;
}

export function validateUploadBytes(
	bytes: Uint8Array,
	declaredType: string,
	maxBytes: number,
): { ok: true; contentType: AllowedMediaType } | { ok: false; error: string } {
	if (bytes.byteLength === 0) {
		return { ok: false, error: "empty_file" };
	}
	if (bytes.byteLength > maxBytes) {
		return { ok: false, error: "file_too_large" };
	}
	const sniffed = sniffImageType(bytes);
	if (!sniffed) {
		return { ok: false, error: "unsupported_type" };
	}
	if (declaredType && declaredType !== sniffed && declaredType !== "application/octet-stream") {
		return { ok: false, error: "type_mismatch" };
	}
	if (sniffed === "image/jpeg" && jpegHasExif(bytes)) {
		return { ok: false, error: "exif_present" };
	}
	return { ok: true, contentType: sniffed };
}

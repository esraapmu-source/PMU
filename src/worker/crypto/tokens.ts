export async function sha256Hex(value: string): Promise<string> {
	const bytes = new TextEncoder().encode(value);
	const digest = await crypto.subtle.digest("SHA-256", bytes);
	return [...new Uint8Array(digest)]
		.map((byte) => byte.toString(16).padStart(2, "0"))
		.join("");
}

export function randomToken(): string {
	const bytes = new Uint8Array(32);
	crypto.getRandomValues(bytes);
	return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function publicRef(): string {
	const value = crypto.getRandomValues(new Uint32Array(1))[0] % 10_000;
	return value.toString().padStart(4, "0");
}

export async function allocatePublicRef(taken: (ref: string) => Promise<boolean>): Promise<string> {
	for (let attempt = 0; attempt < 25; attempt += 1) {
		const ref = publicRef();
		if (!(await taken(ref))) return ref;
	}
	throw Object.assign(new Error("ref_exhausted"), { code: "ref_exhausted" });
}

export async function timingSafeEqual(a: string, b: string): Promise<boolean> {
	const left = new TextEncoder().encode(a);
	const right = new TextEncoder().encode(b);
	if (left.byteLength !== right.byteLength) return false;
	const leftBuf = await crypto.subtle.digest("SHA-256", left);
	const rightBuf = await crypto.subtle.digest("SHA-256", right);
	const x = new Uint8Array(leftBuf);
	const y = new Uint8Array(rightBuf);
	let diff = 0;
	for (let i = 0; i < x.length; i += 1) diff |= x[i] ^ y[i];
	return diff === 0;
}

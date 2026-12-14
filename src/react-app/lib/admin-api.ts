export async function adminJson<T>(
	path: string,
	getToken: () => Promise<string | null>,
	init?: RequestInit,
): Promise<T> {
	const token = await getToken();
	const headers = new Headers(init?.headers);
	if (token) headers.set("Authorization", `Bearer ${token}`);
	if (init?.body && !(init.body instanceof FormData)) {
		headers.set("content-type", "application/json");
	}
	const response = await fetch(path, { ...init, headers });
	if (!response.ok) {
		throw new Error(`${path} ${response.status}`);
	}
	return (await response.json()) as T;
}

/** Authenticated download (CSV/JSON) — uses Clerk token instead of a bare link. */
export async function adminDownload(
	path: string,
	getToken: () => Promise<string | null>,
	filename: string,
): Promise<void> {
	const token = await getToken();
	const headers = new Headers();
	if (token) headers.set("Authorization", `Bearer ${token}`);
	const response = await fetch(path, { headers });
	if (!response.ok) {
		throw new Error(`${path} ${response.status}`);
	}
	const blob = await response.blob();
	const url = URL.createObjectURL(blob);
	const anchor = document.createElement("a");
	anchor.href = url;
	anchor.download = filename;
	anchor.click();
	URL.revokeObjectURL(url);
}

export function egpFromPiasters(piasters: number) {
	return (piasters / 100).toFixed(2);
}

export function piastersFromEgp(egp: number) {
	return Math.round(egp * 100);
}

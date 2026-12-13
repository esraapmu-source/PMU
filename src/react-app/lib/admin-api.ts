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

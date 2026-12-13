const ASSET_CACHE = "esraa-public-assets-v1";

self.addEventListener("install", (event) => {
	event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
	event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
	const url = new URL(event.request.url);
	if (event.request.method !== "GET") return;
	if (
		url.pathname.startsWith("/api/") ||
		url.pathname.startsWith("/admin") ||
		url.pathname.startsWith("/cdn/private") ||
		url.pathname.startsWith("/booking/manage")
	) {
		return;
	}
	if (!url.pathname.startsWith("/assets/")) return;
	event.respondWith(
		caches.open(ASSET_CACHE).then(async (cache) => {
			const hit = await cache.match(event.request);
			if (hit) return hit;
			const response = await fetch(event.request);
			if (response.ok) await cache.put(event.request, response.clone());
			return response;
		}),
	);
});

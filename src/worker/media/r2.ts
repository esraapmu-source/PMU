export function publicAssets(env: Env): R2Bucket | undefined {
	const bucket = Reflect.get(env, "R2_PUBLIC") ?? Reflect.get(env, "PUBLIC_ASSETS");
	return bucket as R2Bucket | undefined;
}

export function privateRecords(env: Env): R2Bucket | undefined {
	const bucket = Reflect.get(env, "R2_PRIVATE") ?? Reflect.get(env, "PRIVATE_RECORDS");
	return bucket as R2Bucket | undefined;
}

export function storageConfigured(env: Env): boolean {
	return Boolean(publicAssets(env) && privateRecords(env));
}

export async function putObject(
	bucket: R2Bucket,
	key: string,
	bytes: Uint8Array,
	contentType: string,
): Promise<void> {
	await bucket.put(key, bytes, {
		httpMetadata: { contentType },
		customMetadata: { exif: "stripped" },
	});
}

export async function getObject(bucket: R2Bucket, key: string) {
	return bucket.get(key);
}

export function ownerOnlyPrivatePath(key: string): string {
	return `/api/admin/records/${encodeURIComponent(key)}`;
}

export function publicCdnPath(key: string): string {
	return `/cdn/public/${encodeURIComponent(key)}`;
}

export function r2ObjectResponse(
	object: R2ObjectBody,
	cacheControl: string,
): Response {
	return new Response(object.body, {
		headers: {
			"content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
			"cache-control": cacheControl,
		},
	});
}

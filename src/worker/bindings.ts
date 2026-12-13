export function readBinding(env: Env, key: string): string | undefined {
	const value = Reflect.get(env, key);
	return typeof value === "string" && value.length > 0 ? value : undefined;
}

export function isEmailEnabled(env: Env): boolean {
	return String(Reflect.get(env, "EMAIL_ENABLED")) === "true";
}

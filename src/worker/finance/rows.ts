export function asRows<T>(value: unknown): T[] {
	if (Array.isArray(value)) return value as T[];
	if (value && typeof value === "object" && "rows" in value) {
		const rows = (value as { rows?: unknown }).rows;
		if (Array.isArray(rows)) return rows as T[];
	}
	return [];
}

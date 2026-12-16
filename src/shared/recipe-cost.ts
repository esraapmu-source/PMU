export const INVENTORY_UNITS = ["pcs", "ml", "l", "g", "kg"] as const;
export type InventoryUnit = (typeof INVENTORY_UNITS)[number];

export type CostLot = {
	quantity: number;
	unitCostPiasters: number;
};

function unitFamily(unit: string): "count" | "volume" | "mass" | null {
	if (unit === "pcs") return "count";
	if (unit === "ml" || unit === "l") return "volume";
	if (unit === "g" || unit === "kg") return "mass";
	return null;
}

function toBase(quantity: number, unit: string): number | null {
	if (unit === "pcs" || unit === "ml" || unit === "g") return quantity;
	if (unit === "l" || unit === "kg") return quantity * 1000;
	return null;
}

/** Convert a recipe quantity into the inventory unit. Returns null when the units cannot mix. */
export function convertQuantity(quantity: number, fromUnit: string, toUnit: string): number | null {
	if (fromUnit === toUnit) return quantity;
	if (unitFamily(fromUnit) == null || unitFamily(fromUnit) !== unitFamily(toUnit)) return null;
	const base = toBase(quantity, fromUnit);
	if (base == null) return null;
	if (toUnit === "l" || toUnit === "kg") return base / 1000;
	return base;
}

/** Oldest lots first. Any quantity not covered by stock uses the current price. */
export function fifoCostPiasters(
	lots: CostLot[],
	quantity: number,
	currentUnitCostPiasters: number,
): number {
	let remaining = quantity;
	let cost = 0;
	for (const lot of lots) {
		if (remaining <= 0) break;
		const take = Math.min(Math.max(0, lot.quantity), remaining);
		cost += take * lot.unitCostPiasters;
		remaining -= take;
	}
	if (remaining > 0) cost += remaining * currentUnitCostPiasters;
	return Math.round(cost);
}

export function marginPiasters(pricePiasters: number, costPiasters: number): number {
	return pricePiasters - costPiasters;
}

export function stockQuantity(purchaseQuantity: number, contentPerPurchase: number): number {
	return purchaseQuantity * contentPerPurchase;
}

/** Accept a price for one purchase unit, a total for the whole purchase, or both when they agree. */
export function resolvePurchaseCost(input: {
	purchaseQuantity: number;
	unitCostEgp?: number | null;
	totalCostEgp?: number | null;
}): { purchaseUnitCostPiasters: number; totalCostPiasters: number } | null {
	if (input.purchaseQuantity <= 0) return null;
	const unit =
		input.unitCostEgp == null || Number.isNaN(input.unitCostEgp)
			? null
			: Math.round(input.unitCostEgp * 100);
	const total =
		input.totalCostEgp == null || Number.isNaN(input.totalCostEgp)
			? null
			: Math.round(input.totalCostEgp * 100);
	if (unit == null && total == null) return null;
	if (total != null && unit == null) {
		return {
			totalCostPiasters: total,
			purchaseUnitCostPiasters: Math.round(total / input.purchaseQuantity),
		};
	}
	if (unit != null && total == null) {
		return {
			purchaseUnitCostPiasters: unit,
			totalCostPiasters: Math.round(unit * input.purchaseQuantity),
		};
	}
	return {
		purchaseUnitCostPiasters: unit ?? 0,
		totalCostPiasters: total ?? 0,
	};
}

export function stockUnitCostPiasters(totalCostPiasters: number, stockQty: number): number {
	if (stockQty <= 0) return 0;
	return Math.round(totalCostPiasters / stockQty);
}

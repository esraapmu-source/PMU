import { describe, expect, it } from "vitest";
import {
	convertQuantity,
	fifoCostPiasters,
	marginPiasters,
	resolvePurchaseCost,
	stockQuantity,
	stockUnitCostPiasters,
} from "../src/shared/recipe-cost";

describe("recipe cost", () => {
	it("converts matching units and rejects mixed families", () => {
		expect(convertQuantity(1.5, "l", "ml")).toBe(1500);
		expect(convertQuantity(250, "g", "kg")).toBe(0.25);
		expect(convertQuantity(2, "pcs", "ml")).toBeNull();
	});

	it("costs old stock first and uses the current price only for the rest", () => {
		const cost = fifoCostPiasters(
			[
				{ quantity: 2, unitCostPiasters: 1000 },
				{ quantity: 5, unitCostPiasters: 1500 },
			],
			3,
			2000,
		);
		expect(cost).toBe(3500);
		expect(fifoCostPiasters([], 2, 800)).toBe(1600);
	});

	it("keeps a negative margin when cost is higher than the service price", () => {
		expect(marginPiasters(10000, 12000)).toBe(-2000);
		expect(marginPiasters(10000, 4000)).toBe(6000);
	});

	it("turns a unit price or a purchase total into the same stock cost", () => {
		expect(resolvePurchaseCost({ purchaseQuantity: 20, unitCostEgp: 15 })).toEqual({
			purchaseUnitCostPiasters: 1500,
			totalCostPiasters: 30000,
		});
		expect(resolvePurchaseCost({ purchaseQuantity: 20, totalCostEgp: 300 })).toEqual({
			purchaseUnitCostPiasters: 1500,
			totalCostPiasters: 30000,
		});
		const grams = stockQuantity(2, 50);
		expect(grams).toBe(100);
		expect(stockUnitCostPiasters(30000, grams)).toBe(300);
	});
});

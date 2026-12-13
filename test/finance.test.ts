import { describe, expect, it } from "vitest";
import {
	averageSpend,
	cashCollected,
	earnedPackageSales,
	lipBlushSecondSessionIsNotASale,
	netOperatingCashSurplus,
	outstandingBalance,
	rate,
} from "../src/shared/finance";
import { generateSlots } from "../src/shared/slots";

describe("financial calculations", () => {
	const payments = [
		{
			amountPiasters: 200_000,
			status: "succeeded" as const,
			source: "staff" as const,
			collectedOn: "2026-01-10",
			recognizedOn: "2026-01-10",
		},
		{
			amountPiasters: 50_000,
			status: "succeeded" as const,
			source: "import" as const,
			collectedOn: "2026-01-11",
			recognizedOn: "2026-01-11",
		},
	];

	it("separates live cash from imported collections", () => {
		expect(cashCollected(payments, "2026-01-01", "2026-01-31", false)).toBe(200_000);
		expect(cashCollected(payments, "2026-01-01", "2026-01-31", true)).toBe(250_000);
	});

	it("does not count the included Lip Blush second session as a package sale", () => {
		expect(
			lipBlushSecondSessionIsNotASale({
				serviceSlug: "lip-blush",
				sessionIndex: 2,
				includedSessionCount: 2,
			}),
		).toBe(true);
		expect(
			earnedPackageSales([
				{
					unitPricePiasters: 200_000,
					status: "completed",
					serviceSlug: "lip-blush",
					includedInPackage: false,
				},
				{
					unitPricePiasters: 200_000,
					status: "completed",
					serviceSlug: "lip-blush",
					includedInPackage: true,
				},
			]),
		).toBe(200_000);
	});

	it("computes surplus, outstanding balance, and rates without claiming accounting profit", () => {
		expect(
			netOperatingCashSurplus({
				cashPiasters: 200_000,
				expensePiasters: 20_000,
				refundPiasters: 10_000,
			}),
		).toBe(170_000);
		expect(outstandingBalance(200_000, 150_000, 10_000)).toBe(60_000);
		expect(averageSpend(200_000, 4)).toBe(50_000);
		expect(rate(1, 4)).toBe(0.25);
		expect(rate(1, 0)).toBe(0);
	});
});

describe("slot generation", () => {
	it("skips overlapping busy intervals and past times", () => {
		const dateIso = "2099-01-05";
		const weekday = new Date(`${dateIso}T12:00:00.000Z`).getUTCDay();
		const slots = generateSlots({
			dateIso,
			timezoneOffsetMinutes: 120,
			durationMinutes: 90,
			bufferBeforeMinutes: 15,
			bufferAfterMinutes: 15,
			stepMinutes: 30,
			rules: [{ weekday, startLocal: "10:00", endLocal: "18:00", isActive: true }],
			blocked: [
				{
					startsAt: new Date("2099-01-05T10:15:00.000Z"),
					endsAt: new Date("2099-01-05T11:45:00.000Z"),
				},
			],
			now: new Date("2099-01-01T00:00:00.000Z"),
		});
		expect(slots.length).toBeGreaterThan(0);
		expect(slots.some((slot) => slot.toISOString() === "2099-01-05T10:15:00.000Z")).toBe(
			false,
		);
	});
});

import { describe, expect, it } from "vitest";
import { publicRef } from "../src/worker/crypto/tokens";
import { appendStudioReschedule, publicReschedule } from "../src/shared/reschedule-note";
import {
	atCairo,
	isCustomerBookableSlot,
	studioHeldHours,
	studioSlots,
} from "../src/shared/studio-schedule";

const dateIso = "2099-06-16";
const now = new Date("2099-01-01T00:00:00.000Z");

describe("studio schedule", () => {
	it("holds 12 to 2 and offers hourly reservations from 3pm until the 9pm close", () => {
		const weekday = new Date(`${dateIso}T12:00:00.000Z`).getUTCDay();
		const slots = studioSlots({
			dateIso,
			weekdays: [weekday],
			busy: [],
			now,
		}).map((slot) => slot.toISOString());

		expect(slots).toEqual([
			atCairo(dateIso, 15 * 60).toISOString(),
			atCairo(dateIso, 16 * 60).toISOString(),
			atCairo(dateIso, 17 * 60).toISOString(),
			atCairo(dateIso, 18 * 60).toISOString(),
			atCairo(dateIso, 19 * 60).toISOString(),
			atCairo(dateIso, 20 * 60).toISOString(),
		]);
		expect(isCustomerBookableSlot(atCairo(dateIso, 12 * 60), now)).toBe(false);
		expect(isCustomerBookableSlot(atCairo(dateIso, 13 * 60), now)).toBe(false);
		expect(isCustomerBookableSlot(atCairo(dateIso, 14 * 60), now)).toBe(false);
		expect(isCustomerBookableSlot(atCairo(dateIso, 15 * 60), now)).toBe(true);
		expect(isCustomerBookableSlot(atCairo(dateIso, 19 * 60), now)).toBe(true);
		expect(isCustomerBookableSlot(atCairo(dateIso, 20 * 60), now)).toBe(true);
		expect(isCustomerBookableSlot(atCairo(dateIso, 21 * 60), now)).toBe(false);
		expect(studioHeldHours(dateIso).map((slot) => slot.toISOString())).toEqual([
			atCairo(dateIso, 12 * 60).toISOString(),
			atCairo(dateIso, 13 * 60).toISOString(),
			atCairo(dateIso, 14 * 60).toISOString(),
		]);
	});

	it("marks a confirmed hour as reserved and leaves the others open", () => {
		const weekday = new Date(`${dateIso}T12:00:00.000Z`).getUTCDay();
		const taken = atCairo(dateIso, 16 * 60);
		const open = studioSlots({
			dateIso,
			weekdays: [weekday],
			busy: [{ startsAt: taken, endsAt: new Date(taken.getTime() + 60 * 60_000) }],
			now,
		});
		expect(open.map((slot) => slot.toISOString())).not.toContain(taken.toISOString());
		expect(open).toHaveLength(5);
	});

	it("keeps a taken hour unavailable", () => {
		const weekday = new Date(`${dateIso}T12:00:00.000Z`).getUTCDay();
		const taken = atCairo(dateIso, 17 * 60);
		const slots = studioSlots({
			dateIso,
			weekdays: [weekday],
			busy: [{ startsAt: taken, endsAt: new Date(taken.getTime() + 60 * 60_000) }],
			now,
		});
		expect(slots.some((slot) => slot.getTime() === taken.getTime())).toBe(false);
	});
});

describe("reservation code", () => {
	it("is four digits", () => {
		for (let i = 0; i < 30; i += 1) {
			expect(publicRef()).toMatch(/^\d{4}$/);
		}
	});
});

describe("reschedule details", () => {
	it("keeps the original time, the new time, and the reason", () => {
		const notes = appendStudioReschedule("RESCHEDULE_REQUEST|from:old|to:new\nnote", {
			from: "2026-12-16T11:00:00.000Z",
			to: "2026-12-17T15:00:00.000Z",
			reason: "Work load",
		});
		expect(notes.includes("RESCHEDULE_REQUEST")).toBe(false);
		expect(publicReschedule(notes)).toEqual({
			previousStartsAt: "2026-12-16T11:00:00.000Z",
			nextStartsAt: "2026-12-17T15:00:00.000Z",
			reason: "Work load",
		});
	});
});

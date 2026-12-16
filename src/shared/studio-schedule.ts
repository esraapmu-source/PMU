import { generateSlots, type AvailabilityRule, type BusyInterval } from "./slots";

/** Africa/Cairo is UTC+2 year-round. */
export const CAIRO_OFFSET_MINUTES = 120;
export const SESSION_MINUTES = 60;
export const STUDIO_OPEN_MINUTES = 12 * 60;
export const STUDIO_CLOSE_MINUTES = 21 * 60;
export const RESERVED_START_MINUTES = 12 * 60;
export const RESERVED_END_MINUTES = 14 * 60;
export const BOOKABLE_START_MINUTES = 15 * 60;
export const BOOKABLE_LAST_START_MINUTES = 20 * 60;

export function atCairo(dateIso: string, minutes: number): Date {
	return new Date(
		Date.parse(`${dateIso}T00:00:00.000Z`) + (minutes - CAIRO_OFFSET_MINUTES) * 60_000,
	);
}

export function cairoWall(date: Date): { dateIso: string; minutes: number } {
	const wall = new Date(date.getTime() + CAIRO_OFFSET_MINUTES * 60_000);
	return {
		dateIso: wall.toISOString().slice(0, 10),
		minutes: wall.getUTCHours() * 60 + wall.getUTCMinutes(),
	};
}

export function isCustomerBookableSlot(startsAt: Date, now = new Date()): boolean {
	if (Number.isNaN(startsAt.getTime()) || startsAt.getTime() <= now.getTime()) return false;
	const wall = cairoWall(startsAt);
	if (wall.minutes % SESSION_MINUTES !== 0) return false;
	if (wall.minutes < BOOKABLE_START_MINUTES) return false;
	if (wall.minutes > BOOKABLE_LAST_START_MINUTES) return false;
	if (wall.minutes + SESSION_MINUTES > STUDIO_CLOSE_MINUTES) return false;
	return true;
}

export function studioRulesForWeekdays(weekdays: number[]): AvailabilityRule[] {
	return [...new Set(weekdays)].map((weekday) => ({
		weekday,
		startLocal: "15:00",
		endLocal: "21:00",
		isActive: true,
	}));
}

export function reservedInterval(dateIso: string): BusyInterval {
	return {
		startsAt: atCairo(dateIso, RESERVED_START_MINUTES),
		endsAt: atCairo(dateIso, RESERVED_END_MINUTES),
	};
}

/** 12:00, 1:00, and 2:00 stay visible and reserved. */
export function studioHeldHours(dateIso: string): Date[] {
	return [12, 13, 14].map((hour) => atCairo(dateIso, hour * 60));
}

export function studioDayHours(input: {
	dateIso: string;
	weekdays: number[];
	now?: Date;
}): Date[] {
	const weekday = new Date(`${input.dateIso}T12:00:00.000Z`).getUTCDay();
	if (!input.weekdays.includes(weekday)) return [];
	return generateSlots({
		dateIso: input.dateIso,
		timezoneOffsetMinutes: CAIRO_OFFSET_MINUTES,
		durationMinutes: SESSION_MINUTES,
		bufferBeforeMinutes: 0,
		bufferAfterMinutes: 0,
		stepMinutes: SESSION_MINUTES,
		rules: studioRulesForWeekdays([weekday]),
		blocked: [reservedInterval(input.dateIso)],
		now: input.now,
	});
}

export function studioSlots(input: {
	dateIso: string;
	weekdays: number[];
	busy: BusyInterval[];
	now?: Date;
}): Date[] {
	const hours = studioDayHours(input);
	return hours.filter(
		(startsAt) =>
			!input.busy.some(
				(busy) =>
					startsAt < busy.endsAt &&
					busy.startsAt < new Date(startsAt.getTime() + SESSION_MINUTES * 60_000),
			),
	);
}

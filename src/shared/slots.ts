export type AvailabilityRule = {
	weekday: number;
	startLocal: string;
	endLocal: string;
	isActive: boolean;
};

export type BusyInterval = { startsAt: Date; endsAt: Date };

export type SlotInput = {
	dateIso: string;
	timezoneOffsetMinutes: number;
	durationMinutes: number;
	bufferBeforeMinutes: number;
	bufferAfterMinutes: number;
	stepMinutes: number;
	rules: AvailabilityRule[];
	blocked: BusyInterval[];
	now?: Date;
};

export function parseHm(value: string): number {
	const [h, m] = value.split(":").map(Number);
	return h * 60 + (m || 0);
}

export function overlaps(
	aStart: Date,
	aEnd: Date,
	bStart: Date,
	bEnd: Date,
): boolean {
	return aStart < bEnd && bStart < aEnd;
}

export function slotKey(startsAt: Date): string {
	return startsAt.toISOString();
}

export function generateSlots(input: SlotInput): Date[] {
	if (input.durationMinutes < 1) return [];
	const date = new Date(`${input.dateIso}T00:00:00.000Z`);
	if (Number.isNaN(date.getTime())) return [];
	const weekday = new Date(`${input.dateIso}T12:00:00.000Z`).getUTCDay();
	const rules = input.rules.filter((rule) => rule.isActive && rule.weekday === weekday);
	const duration = input.durationMinutes + input.bufferBeforeMinutes + input.bufferAfterMinutes;
	const now = input.now ?? new Date();
	const slots: Date[] = [];

	for (const rule of rules) {
		const startMin = parseHm(rule.startLocal);
		const endMin = parseHm(rule.endLocal);
		for (let minute = startMin; minute + duration <= endMin; minute += input.stepMinutes) {
			const startsAt = new Date(
				date.getTime() +
					(minute + input.bufferBeforeMinutes - input.timezoneOffsetMinutes) * 60_000,
			);
			const endsAt = new Date(startsAt.getTime() + input.durationMinutes * 60_000);
			const blockStart = new Date(startsAt.getTime() - input.bufferBeforeMinutes * 60_000);
			const blockEnd = new Date(endsAt.getTime() + input.bufferAfterMinutes * 60_000);
			if (startsAt <= now) continue;
			const conflict = input.blocked.some((busy) =>
				overlaps(blockStart, blockEnd, busy.startsAt, busy.endsAt),
			);
			if (!conflict) slots.push(startsAt);
		}
	}
	return slots;
}

export function rangesOverlap(
	candidateStart: Date,
	candidateEnd: Date,
	busy: BusyInterval[],
): boolean {
	return busy.some((item) => overlaps(candidateStart, candidateEnd, item.startsAt, item.endsAt));
}

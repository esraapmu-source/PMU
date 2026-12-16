export type StudioRescheduleMove = {
	from: string;
	to: string;
	reason: string;
};

export type PublicReschedule = {
	previousStartsAt: string;
	nextStartsAt: string;
	reason: string;
};

const LINE =
	/^STUDIO_RESCHEDULE\|from=([^|\n]+)\|to=([^|\n]+)\|reason=([^\n]*)$/;

export function appendStudioReschedule(notes: string, move: StudioRescheduleMove): string {
	const line = `STUDIO_RESCHEDULE|from=${move.from}|to=${move.to}|reason=${encodeURIComponent(move.reason)}`;
	const base = notes
		.replace(/RESCHEDULE_REQUEST\|[^\n]*/g, "")
		.trim();
	return [base, line].filter(Boolean).join("\n");
}

export function parseStudioReschedules(notes: string | null | undefined): StudioRescheduleMove[] {
	if (!notes) return [];
	const moves: StudioRescheduleMove[] = [];
	for (const line of notes.split("\n")) {
		const match = LINE.exec(line.trim());
		if (!match) continue;
		moves.push({
			from: match[1],
			to: match[2],
			reason: decodeURIComponent(match[3]),
		});
	}
	return moves;
}

export function publicReschedule(notes: string | null | undefined): PublicReschedule | null {
	const moves = parseStudioReschedules(notes);
	if (!moves.length) return null;
	const first = moves[0];
	const last = moves[moves.length - 1];
	return {
		previousStartsAt: first.from,
		nextStartsAt: last.to,
		reason: last.reason,
	};
}

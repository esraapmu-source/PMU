export function monthDays(today: string): string[] {
	const [year, month] = today.split("-").map(Number);
	const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
	return Array.from({ length: last }, (_, index) => {
		const day = String(index + 1).padStart(2, "0");
		return `${year}-${String(month).padStart(2, "0")}-${day}`;
	});
}

export function fillMonthCash(
	today: string,
	rows: Array<{ day: string; incoming: number; outgoing: number; cash: number }>,
) {
	const byDay = new Map(rows.map((row) => [row.day.slice(0, 10), row]));
	return monthDays(today).map((day) => {
		const row = byDay.get(day);
		return {
			day,
			incoming: row?.incoming ?? 0,
			outgoing: row?.outgoing ?? 0,
			cash: row?.cash ?? 0,
			future: day > today,
		};
	});
}

import { describe, expect, it } from "vitest";
import { fillMonthCash, monthDays } from "../src/shared/month-days";

describe("month cash days", () => {
	it("lists every day of the month, including days after today", () => {
		const days = monthDays("2026-12-16");
		expect(days[0]).toBe("2026-12-01");
		expect(days).toContain("2026-12-16");
		expect(days.at(-1)).toBe("2026-12-31");
		expect(days).toHaveLength(31);
	});

	it("keeps quiet days and future days on the chart", () => {
		const filled = fillMonthCash("2026-12-16", [
			{ day: "2026-12-16", incoming: 160000, outgoing: 0, cash: 160000 },
		]);
		expect(filled).toHaveLength(31);
		expect(filled[15]).toMatchObject({ day: "2026-12-16", cash: 160000, future: false });
		expect(filled[16]).toMatchObject({ day: "2026-12-17", cash: 0, future: true });
		expect(filled[0]).toMatchObject({ day: "2026-12-01", cash: 0, future: false });
	});
});

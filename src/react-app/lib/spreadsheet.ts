const CHUNK = 200;

export type ImportRecord = Record<string, string>;

function parseCsv(text: string): ImportRecord[] {
	const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
	if (lines.length < 2) return [];
	const headers = splitCsvLine(lines[0]);
	const rows: ImportRecord[] = [];
	for (let i = 1; i < lines.length; i += 1) {
		const cells = splitCsvLine(lines[i]);
		const row: ImportRecord = {};
		headers.forEach((header, index) => {
			row[header] = cells[index] ?? "";
		});
		rows.push(row);
	}
	return rows;
}

function splitCsvLine(line: string): string[] {
	const out: string[] = [];
	let current = "";
	let quoted = false;
	for (let i = 0; i < line.length; i += 1) {
		const char = line[i];
		if (char === '"') {
			if (quoted && line[i + 1] === '"') {
				current += '"';
				i += 1;
			} else {
				quoted = !quoted;
			}
		} else if (char === "," && !quoted) {
			out.push(current.trim());
			current = "";
		} else {
			current += char;
		}
	}
	out.push(current.trim());
	return out;
}

export async function parseSpreadsheet(file: File): Promise<ImportRecord[]> {
	if (file.size > 8_000_000) {
		throw new Error("file_too_large");
	}
	if (file.name.endsWith(".xlsx")) {
		throw new Error("xlsx_convert_to_csv");
	}
	const text = await file.text();
	const rows = parseCsv(text);
	const bounded: ImportRecord[] = [];
	for (let i = 0; i < rows.length; i += CHUNK) {
		bounded.push(...rows.slice(i, i + CHUNK));
		await new Promise((resolve) => setTimeout(resolve, 0));
	}
	return bounded;
}

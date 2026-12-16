export type PaymentRow = {
	amountPiasters: number;
	status: "pending" | "succeeded" | "refunded" | "failed" | "imported";
	source: "staff" | "import" | "system";
	collectedOn: string | null;
	recognizedOn: string | null;
};

export type ExpenseRow = {
	amountPiasters: number;
	incurredOn: string;
};

export type AppointmentFinanceRow = {
	unitPricePiasters: number;
	status: string;
	serviceSlug: string;
	includedInPackage: boolean;
};

export type AdjustmentRow = {
	amountPiasters: number;
	kind: "discount" | "refund" | "writeoff" | "correction";
};

function inRange(day: string | null, from: string, to: string): boolean {
	if (!day) return false;
	return day >= from && day <= to;
}

export function cashCollected(
	payments: PaymentRow[],
	from: string,
	to: string,
	includeImported = false,
): number {
	return payments
		.filter((payment) => {
			const collected = payment.status === "succeeded" || payment.status === "imported";
			if (!collected) return false;
			if (!includeImported && payment.source === "import") return false;
			return inRange(payment.collectedOn ?? payment.recognizedOn, from, to);
		})
		.reduce((sum, payment) => sum + payment.amountPiasters, 0);
}

export function refundsPosted(
	adjustments: AdjustmentRow[],
	payments: PaymentRow[],
): number {
	const fromAdjustments = adjustments
		.filter((row) => row.kind === "refund")
		.reduce((sum, row) => sum + Math.abs(row.amountPiasters), 0);
	const fromPayments = payments
		.filter((row) => row.status === "refunded")
		.reduce((sum, row) => sum + Math.abs(row.amountPiasters), 0);
	return fromAdjustments + fromPayments;
}

export function earnedPackageSales(appointments: AppointmentFinanceRow[]): number {
	return appointments
		.filter(
			(row) =>
				(row.status === "completed" || row.status === "confirmed") &&
				!row.includedInPackage,
		)
		.reduce((sum, row) => sum + row.unitPricePiasters, 0);
}

export function outstandingBalance(
	chargesPiasters: number,
	collectedPiasters: number,
	refundsPiasters: number,
): number {
	return chargesPiasters - collectedPiasters + refundsPiasters;
}

export function netOperatingCashSurplus(input: {
	cashPiasters: number;
	expensePiasters: number;
	refundPiasters: number;
}): number {
	return input.cashPiasters - input.expensePiasters - input.refundPiasters;
}

export function averageSpend(totalPiasters: number, customerCount: number): number {
	if (customerCount <= 0) return 0;
	return Math.round(totalPiasters / customerCount);
}

export function rate(part: number, whole: number): number {
	if (whole <= 0) return 0;
	return part / whole;
}

export function expensesInRange(rows: ExpenseRow[], from: string, to: string): number {
	return rows
		.filter((row) => inRange(row.incurredOn, from, to))
		.reduce((sum, row) => sum + row.amountPiasters, 0);
}

export function lipBlushSecondSessionIsNotASale(input: {
	serviceSlug: string;
	sessionIndex: number;
	includedSessionCount: number;
}): boolean {
	return input.serviceSlug === "lip-blush" && input.sessionIndex > 1 && input.sessionIndex <= input.includedSessionCount;
}

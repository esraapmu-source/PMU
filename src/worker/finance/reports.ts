import { withPg } from "../db/client";
import { asRows } from "./rows";
import {
	averageSpend,
	cashCollected,
	earnedPackageSales,
	expensesInRange,
	netOperatingCashSurplus,
	outstandingBalance,
	rate,
	refundsPosted,
	type AdjustmentRow,
	type AppointmentFinanceRow,
	type ExpenseRow,
	type PaymentRow,
} from "../../shared/finance";

export async function studioReport(
	databaseUrl: string,
	from: string,
	to: string,
) {
	return withPg(databaseUrl, async (sql) => {
	const payments = (await sql.query(
		`select amount_piasters as "amountPiasters", status, source, collected_on as "collectedOn", recognized_on as "recognizedOn"
		 from payments
		 where coalesce(collected_on, recognized_on, created_at::date) between $1 and $2`,
		[from, to],
	)) as unknown as PaymentRow[];
	const adjustments = (await sql.query(
		`select amount_piasters as "amountPiasters", kind
		 from financial_adjustments
		 where created_at::date between $1 and $2`,
		[from, to],
	)) as unknown as AdjustmentRow[];
	const expenseRows = (await sql.query(
		`select amount_piasters as "amountPiasters", incurred_on as "incurredOn"
		 from expenses where incurred_on between $1 and $2`,
		[from, to],
	)) as unknown as ExpenseRow[];
	const appointments = (await sql.query(
		`select a.unit_price_piasters as "unitPricePiasters", a.status, s.slug as "serviceSlug",
			coalesce((
				select true from treatment_sessions ts
				join treatment_plans tp on tp.id = ts.treatment_plan_id
				where ts.appointment_id = a.id and ts.session_index > 1 and ts.session_index <= tp.included_session_count
				and s.slug = 'lip-blush'
			), false) as "includedInPackage"
		 from appointments a
		 join services s on s.id = a.service_id
		 where a.starts_at::date between $1 and $2`,
		[from, to],
	)) as unknown as AppointmentFinanceRow[];

	const paymentList = asRows<PaymentRow>(payments);
	const adjustmentList = asRows<AdjustmentRow>(adjustments);
	const expenseList = asRows<ExpenseRow>(expenseRows);
	const appointmentList = asRows<AppointmentFinanceRow>(appointments);

	const cash = cashCollected(paymentList, from, to, false);
	const importedCash = cashCollected(paymentList, from, to, true);
	const refunds = refundsPosted(adjustmentList, paymentList);
	const expenses = expensesInRange(expenseList, from, to);
	const earned = earnedPackageSales(appointmentList);
	const charges = appointmentList
		.filter((row) => !row.includedInPackage)
		.reduce((sum, row) => sum + row.unitPricePiasters, 0);
	const counts = await sql.query(
		`select
			count(*) filter (where status in ('pending_approval','confirmed'))::int as pending,
			count(*) filter (where status = 'completed')::int as completed,
			count(*) filter (where status = 'cancelled')::int as cancelled,
			count(*) filter (where status = 'no_show')::int as no_show,
			count(*)::int as total
		 from appointments where starts_at::date between $1 and $2`,
		[from, to],
	);
	const countRow = asRows<{
		pending: number;
		completed: number;
		cancelled: number;
		no_show: number;
		total: number;
	}>(counts)[0] ?? {
		pending: 0,
		completed: 0,
		cancelled: 0,
		no_show: 0,
		total: 0,
	};
	const customers = await sql.query(
		`select
			count(*) filter (where created_at::date between $1 and $2)::int as new_customers,
			count(*)::int as all_customers
		 from customers where archived_at is null`,
		[from, to],
	);
	const customerRow = asRows<{
		new_customers: number;
		all_customers: number;
	}>(customers)[0] ?? { new_customers: 0, all_customers: 0 };
	const sources = await sql.query(
		`select coalesce(acquisition_source, 'unknown') as source, count(*)::int as n
		 from customers where created_at::date between $1 and $2
		 group by 1`,
		[from, to],
	);
	const byService = await sql.query(
		`select s.slug, sum(a.unit_price_piasters)::int as piasters, count(*)::int as n
		 from appointments a
		 join services s on s.id = a.service_id
		 where a.starts_at::date between $1 and $2
		   and a.status in ('confirmed','completed')
		   and not exists (
				select 1 from treatment_sessions ts
				join treatment_plans tp on tp.id = ts.treatment_plan_id
				where ts.appointment_id = a.id and s.slug = 'lip-blush'
				  and ts.session_index > 1 and ts.session_index <= tp.included_session_count
		   )
		 group by s.slug`,
		[from, to],
	);

	return {
		from,
		to,
		dailyAndMonthlyBookings: countRow.total,
		completedTreatments: countRow.completed,
		pendingAppointments: countRow.pending,
		cancellationRate: rate(countRow.cancelled, countRow.total),
		noShowRate: rate(countRow.no_show, countRow.total),
		newCustomers: customerRow.new_customers,
		returningCustomers: Math.max(0, customerRow.all_customers - customerRow.new_customers),
		cashCollectedPiasters: cash,
		importedCollectionsPiasters: importedCash,
		refundsPiasters: refunds,
		expensesPiasters: expenses,
		netOperatingCashSurplusPiasters: netOperatingCashSurplus({
			cashPiasters: cash,
			expensePiasters: expenses,
			refundPiasters: refunds,
		}),
		outstandingBalancesPiasters: outstandingBalance(charges, cash, refunds),
		unpaidServiceChargesPiasters: Math.max(0, charges - cash),
		earnedRevenuePiasters: earned,
		revenueByService: asRows(byService),
		acquisitionSources: asRows(sources),
		averageCustomerSpendingPiasters: averageSpend(cash, customerRow.all_customers),
		accountingNetProfitClaimed: false,
		notes: [
			"Cash collected excludes unpaid charges.",
			"The second included Lip Blush session is not counted as a package sale.",
			"Net operating cash surplus is not accounting net profit.",
		],
	};
	});
}

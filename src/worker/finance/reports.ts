import { withDb, withPg } from "../db/client";
import { costedRecipes, inventorySnapshot } from "../inventory/stock";
import { services } from "../db/schema";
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
		`select amount_piasters as "amountPiasters", status, source,
			coalesce(collected_on, recognized_on, created_at::date)::text as "collectedOn",
			recognized_on as "recognizedOn"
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

	const cash = cashCollected(paymentList, from, to, true);
	const importedCash = cashCollected(
		paymentList.filter((row) => row.source === "import" || row.status === "imported"),
		from,
		to,
		true,
	);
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

	const paymentLines = await sql.query(
		`select p.amount_piasters as "amountPiasters", p.method, p.status,
			coalesce(p.collected_on, p.recognized_on, p.created_at::date)::text as "collectedOn",
			c.display_name as "customerName", p.notes
		 from payments p
		 join customers c on c.id = p.customer_id
		 where p.status in ('succeeded', 'imported')
		   and coalesce(p.collected_on, p.recognized_on, p.created_at::date) between $1 and $2
		 order by 4 desc`,
		[from, to],
	);
	const expenseLines = await sql.query(
		`select amount_piasters as "amountPiasters", category, incurred_on::text as "incurredOn", notes
		 from expenses
		 where incurred_on between $1 and $2
		 order by incurred_on desc`,
		[from, to],
	);
	const purchaseRows = await sql.query(
		`select coalesce(sum(amount_piasters), 0)::int as piasters
		 from expenses
		 where incurred_on between $1 and $2
		   and notes like 'Inventory purchase %'`,
		[from, to],
	);
	const materialCostRows = await sql.query(
		`select coalesce(sum(cost_piasters), 0)::int as piasters
		 from inventory_movements
		 where reason like 'recipe:%'
		   and created_at::date between $1 and $2`,
		[from, to],
	);
	const completedRows = await sql.query(
		`select a.id, a.service_id as "serviceId", a.unit_price_piasters as "pricePiasters",
			s.slug, s.name_en as "nameEn", s.name_ar as "nameAr",
			coalesce((
				select sum(m.cost_piasters) from inventory_movements m
				where m.appointment_id = a.id and m.reason like 'recipe:%'
			), 0)::int as "costPiasters"
		 from appointments a
		 join services s on s.id = a.service_id
		 where a.status = 'completed'
		   and a.starts_at::date between $1 and $2`,
		[from, to],
	);
	const completed = asRows<{
		id: string;
		serviceId: string;
		pricePiasters: number;
		slug: string;
		nameEn: string;
		nameAr: string;
		costPiasters: number;
	}>(completedRows);
	const serviceMarginPiasters = completed.reduce(
		(sum, row) => sum + (row.pricePiasters - row.costPiasters),
		0,
	);
	const stock = await withDb(databaseUrl, async (db) => {
		const snapshot = await inventorySnapshot(db);
		const recipes = await costedRecipes(db);
		const serviceRows = await db.select({
			id: services.id,
			slug: services.slug,
			nameEn: services.nameEn,
			nameAr: services.nameAr,
		}).from(services);
		return { snapshot, recipes, serviceRows };
	});
	const recipeMargins = stock.serviceRows
		.filter((service) => (stock.recipes[service.id]?.items.length ?? 0) > 0)
		.map((service) => {
			const recipe = stock.recipes[service.id];
			return {
				serviceId: service.id,
				slug: service.slug,
				nameEn: service.nameEn,
				nameAr: service.nameAr,
				pricePiasters: recipe.pricePiasters,
				costPiasters: recipe.costPiasters,
				marginPiasters: recipe.marginPiasters,
			};
		});

	return {
		from,
		to,
		paymentLines: asRows(paymentLines),
		expenseLines: asRows(expenseLines),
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
		inventoryValuePiasters: stock.snapshot.inventoryValuePiasters,
		materialPurchasesPiasters: asRows<{ piasters: number }>(purchaseRows)[0]?.piasters ?? 0,
		materialCostPiasters: asRows<{ piasters: number }>(materialCostRows)[0]?.piasters ?? 0,
		serviceMarginPiasters,
		recipeMargins,
		completedMargins: completed.map((row) => ({
			...row,
			marginPiasters: row.pricePiasters - row.costPiasters,
		})),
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

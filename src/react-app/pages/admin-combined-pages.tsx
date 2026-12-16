import { useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { adminJson, egpFromPiasters } from "@/lib/admin-api";
import { AdminSection } from "@/components/admin-section";
import {
	AdminExpensesPage,
	AdminPaymentsPage,
	AdminPlansPage,
	AdminSessionsPage,
} from "@/pages/admin-hub-pages";

export function AdminFinancePage() {
	const { t } = useTranslation();
	const { getToken } = useAuth();
	const [tab, setTab] = useState<"payments" | "expenses">("payments");
	const payments = useQuery({
		queryKey: ["admin-payments"],
		queryFn: () =>
			adminJson<{ payments: Array<{ amountPiasters: number; status: string }> }>(
				"/api/admin/payments",
				getToken,
			),
		staleTime: 0,
	});
	const expenses = useQuery({
		queryKey: ["admin-expenses"],
		queryFn: () =>
			adminJson<{ expenses: Array<{ amountPiasters: number }> }>("/api/admin/expenses", getToken),
		staleTime: 0,
	});
	const incoming = (payments.data?.payments ?? [])
		.filter((row) => row.status === "succeeded" || row.status === "imported")
		.reduce((sum, row) => sum + row.amountPiasters, 0);
	const outgoing = (expenses.data?.expenses ?? []).reduce((sum, row) => sum + row.amountPiasters, 0);
	const inventory = useQuery({
		queryKey: ["admin-inventory"],
		queryFn: () =>
			adminJson<{ inventoryValuePiasters: number }>("/api/admin/inventory", getToken),
		staleTime: 0,
	});
	const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
	const today = new Date().toISOString().slice(0, 10);
	const report = useQuery({
		queryKey: ["reports", monthStart, today],
		queryFn: () =>
			adminJson<{
				materialPurchasesPiasters: number;
				materialCostPiasters: number;
				serviceMarginPiasters: number;
			}>(`/api/admin/reports?from=${monthStart}&to=${today}`, getToken),
		staleTime: 0,
	});
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.finance")}</h1>
			<p className="text-sm text-deep-brown/70">{t("admin.financeHelp")}</p>
			<div className="grid gap-3 sm:grid-cols-3">
				<div className="rounded-2xl border border-rose-brown/25 bg-white p-4 shadow-sm">
					<p className="text-xs uppercase tracking-wide text-deep-brown/55">{t("admin.moneyIn")}</p>
					<p className="mt-1 font-serif text-3xl">{egpFromPiasters(incoming)} {t("book.egp")}</p>
				</div>
				<div className="rounded-2xl border border-rose-brown/25 bg-white p-4 shadow-sm">
					<p className="text-xs uppercase tracking-wide text-deep-brown/55">{t("admin.moneyOut")}</p>
					<p className="mt-1 font-serif text-3xl">{egpFromPiasters(outgoing)} {t("book.egp")}</p>
				</div>
				<div className="rounded-2xl border border-rose-brown/25 bg-white p-4 shadow-sm">
					<p className="text-xs uppercase tracking-wide text-deep-brown/55">{t("admin.monthNet")}</p>
					<p className="mt-1 font-serif text-3xl">{egpFromPiasters(incoming - outgoing)} {t("book.egp")}</p>
				</div>
				<div className="rounded-2xl border border-rose-brown/25 bg-white p-4 shadow-sm">
					<p className="text-xs uppercase tracking-wide text-deep-brown/55">{t("admin.inventoryValue")}</p>
					<p className="mt-1 font-serif text-3xl">
						{egpFromPiasters(inventory.data?.inventoryValuePiasters ?? 0)} {t("book.egp")}
					</p>
				</div>
				<div className="rounded-2xl border border-rose-brown/25 bg-white p-4 shadow-sm">
					<p className="text-xs uppercase tracking-wide text-deep-brown/55">{t("admin.materialPurchases")}</p>
					<p className="mt-1 font-serif text-3xl">
						{egpFromPiasters(report.data?.materialPurchasesPiasters ?? 0)} {t("book.egp")}
					</p>
				</div>
				<div className="rounded-2xl border border-rose-brown/25 bg-white p-4 shadow-sm">
					<p className="text-xs uppercase tracking-wide text-deep-brown/55">{t("admin.serviceMargin")}</p>
					<p className={`mt-1 font-serif text-3xl ${(report.data?.serviceMarginPiasters ?? 0) < 0 ? "text-rose-brown" : ""}`}>
						{egpFromPiasters(report.data?.serviceMarginPiasters ?? 0)} {t("book.egp")}
					</p>
				</div>
			</div>
			<div className="flex gap-2">
				<Button
					type="button"
					variant={tab === "payments" ? "default" : "outline"}
					onClick={() => setTab("payments")}
				>
					{t("admin.payments")}
				</Button>
				<Button
					type="button"
					variant={tab === "expenses" ? "default" : "outline"}
					onClick={() => setTab("expenses")}
				>
					{t("admin.expenses")}
				</Button>
			</div>
			{tab === "payments" ? <AdminPaymentsPage embedded /> : <AdminExpensesPage embedded />}
		</section>
	);
}

export function AdminTreatmentsPage() {
	const { t } = useTranslation();
	const [tab, setTab] = useState<"plans" | "sessions">("plans");
	return (
		<section className="space-y-6">
			<AdminSection tone="treatment" title={t("admin.treatments")} help={t("admin.treatmentsHelp")}>
				<div className="flex flex-wrap gap-2">
					<Button
						type="button"
						variant={tab === "plans" ? "default" : "outline"}
						onClick={() => setTab("plans")}
					>
						{t("admin.plans")}
					</Button>
					<Button
						type="button"
						variant={tab === "sessions" ? "default" : "outline"}
						onClick={() => setTab("sessions")}
					>
						{t("admin.sessions")}
					</Button>
				</div>
				{tab === "plans" ? <AdminPlansPage embedded /> : <AdminSessionsPage embedded />}
			</AdminSection>
		</section>
	);
}

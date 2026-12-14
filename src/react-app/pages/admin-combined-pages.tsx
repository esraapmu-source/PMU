import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
	AdminExpensesPage,
	AdminPaymentsPage,
	AdminPlansPage,
	AdminSessionsPage,
} from "@/pages/admin-hub-pages";

export function AdminFinancePage() {
	const { t } = useTranslation();
	const [tab, setTab] = useState<"payments" | "expenses">("payments");
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.finance")}</h1>
			<p className="text-sm text-deep-brown/70">{t("admin.financeHelp")}</p>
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
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.treatments")}</h1>
			<p className="text-sm text-deep-brown/70">{t("admin.treatmentsHelp")}</p>
			<div className="flex gap-2">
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
		</section>
	);
}

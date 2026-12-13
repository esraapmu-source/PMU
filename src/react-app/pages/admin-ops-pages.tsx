import { useAuth } from "@clerk/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { adminJson } from "@/lib/admin-api";
import { parseSpreadsheet } from "@/lib/spreadsheet";

function useToken() {
	const { getToken } = useAuth();
	return getToken;
}

export function AdminCalendarPage() {
	const { t } = useTranslation();
	const getToken = useToken();
	const [view, setView] = useState<"day" | "week" | "month">("week");
	const today = new Date().toISOString().slice(0, 10);
	const to = useMemo(() => {
		const date = new Date();
		if (view === "day") return today;
		if (view === "week") date.setUTCDate(date.getUTCDate() + 7);
		else date.setUTCDate(date.getUTCDate() + 31);
		return date.toISOString().slice(0, 10);
	}, [view, today]);
	const query = useQuery({
		queryKey: ["calendar", view, today, to],
		queryFn: () =>
			adminJson<{ appointments: Array<{ id: string; startsAt: string; publicRef: string; status: string; customerName: string }> }>(
				`/api/admin/calendar?view=${view}&from=${today}&to=${to}`,
				getToken,
			),
	});
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.calendar")}</h1>
			<div className="flex gap-2">
				{(["day", "week", "month"] as const).map((value) => (
					<Button key={value} type="button" variant={view === value ? "default" : "outline"} onClick={() => setView(value)}>
						{value}
					</Button>
				))}
			</div>
			<ul className="space-y-2">
				{(query.data?.appointments ?? []).map((row) => (
					<li key={row.id} className="rounded-xl border border-nude p-3">
						{row.publicRef} · {row.customerName} · {row.status} · {row.startsAt}
					</li>
				))}
			</ul>
		</section>
	);
}

export function AdminPassportPage() {
	const { t } = useTranslation();
	const getToken = useToken();
	const [q, setQ] = useState("");
	const [name, setName] = useState("");
	const [phone, setPhone] = useState("");
	const query = useQuery({
		queryKey: ["customers", q],
		queryFn: () =>
			adminJson<{ customers: Array<{ id: string; displayName: string; phone: string | null }> }>(
				`/api/admin/customers?q=${encodeURIComponent(q)}`,
				getToken,
			),
	});
	const create = useMutation({
		mutationFn: () =>
			adminJson("/api/admin/customers", getToken, {
				method: "POST",
				body: JSON.stringify({ displayName: name, phone }),
			}),
	});
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.passport")}</h1>
			<input
				className="w-full rounded-xl border border-nude px-3 py-2"
				placeholder={t("admin.searchCustomers")}
				value={q}
				onChange={(event) => setQ(event.target.value)}
			/>
			<form
				className="flex flex-wrap gap-2"
				onSubmit={(event) => {
					event.preventDefault();
					create.mutate();
				}}
			>
				<input className="rounded-xl border border-nude px-3 py-2" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("book.name")} />
				<input className="rounded-xl border border-nude px-3 py-2" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t("book.phone")} />
				<Button type="submit">{t("admin.quickCreate")}</Button>
			</form>
			<ul className="space-y-2">
				{(query.data?.customers ?? []).map((customer) => (
					<li key={customer.id}>
						<a className="underline" href={`/admin/customers/${customer.id}`}>
							{customer.displayName} {customer.phone}
						</a>
					</li>
				))}
			</ul>
		</section>
	);
}

export function AdminCustomerDetailPage() {
	const { id } = useParams();
	const getToken = useToken();
	const query = useQuery({
		queryKey: ["customer", id],
		enabled: Boolean(id),
		queryFn: () => adminJson<Record<string, unknown>>(`/api/admin/customers/${id}`, getToken),
	});
	if (!query.data) return <p>…</p>;
	const customer = query.data.customer as { displayName: string; notes: string | null };
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{customer.displayName}</h1>
			<p className="whitespace-pre-wrap text-sm">{customer.notes}</p>
			<pre className="overflow-auto rounded-xl bg-white/60 p-3 text-xs">{JSON.stringify(query.data, null, 2)}</pre>
		</section>
	);
}

export function AdminReportsPage() {
	const { t } = useTranslation();
	const getToken = useToken();
	const from = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
	const to = new Date().toISOString().slice(0, 10);
	const query = useQuery({
		queryKey: ["reports", from, to],
		queryFn: () => adminJson<Record<string, unknown>>(`/api/admin/reports?from=${from}&to=${to}`, getToken),
	});
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.reports")}</h1>
			<p className="text-sm">{t("admin.noAccountingProfit")}</p>
			<a className="underline" href={`/api/admin/reports?from=${from}&to=${to}&format=csv`}>
				CSV
			</a>
			<pre className="overflow-auto rounded-xl bg-white/60 p-3 text-xs">{JSON.stringify(query.data, null, 2)}</pre>
		</section>
	);
}

export function AdminImportPage() {
	const { t } = useTranslation();
	const getToken = useToken();
	const [preview, setPreview] = useState<string>("");
	const onFile = async (file: File) => {
		const rows = await parseSpreadsheet(file);
		const result = await adminJson<{ batchId: string; duplicates: number; errors: number }>(
			"/api/admin/import/preview",
			getToken,
			{ method: "POST", body: JSON.stringify({ filename: file.name, rows }) },
		);
		setPreview(JSON.stringify(result));
	};
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.import")}</h1>
			<p>{t("admin.importHelp")}</p>
			<a className="underline" href="/templates/customers-import.csv" download>
				CSV
			</a>
			<a className="ms-3 underline" href="/templates/customers-import.xlsx.csv" download>
				XLSX template (CSV compatible)
			</a>
			<input
				type="file"
				accept=".csv,.tsv,.xlsx"
				onChange={(event) => {
					const file = event.target.files?.[0];
					if (file) void onFile(file);
				}}
			/>
			{preview ? <pre className="text-xs">{preview}</pre> : null}
		</section>
	);
}

export function AdminUsagePage() {
	const getToken = useToken();
	const query = useQuery({
		queryKey: ["usage"],
		queryFn: () => adminJson<Record<string, unknown>>("/api/admin/usage", getToken),
	});
	return (
		<section>
			<h1 className="font-serif text-4xl">Usage</h1>
			<pre className="mt-4 overflow-auto text-xs">{JSON.stringify(query.data, null, 2)}</pre>
		</section>
	);
}

export function AdminGenericJsonPage({ path, titleKey }: { path: string; titleKey: string }) {
	const { t } = useTranslation();
	const getToken = useToken();
	const query = useQuery({
		queryKey: [path],
		queryFn: () => adminJson<Record<string, unknown>>(path, getToken),
	});
	return (
		<section>
			<h1 className="font-serif text-4xl">{t(titleKey)}</h1>
			<pre className="mt-4 overflow-auto text-xs">{JSON.stringify(query.data, null, 2)}</pre>
		</section>
	);
}

export function BeforeAfterPage() {
	const [before, setBefore] = useState<string>();
	const [after, setAfter] = useState<string>();
	const [pos, setPos] = useState(50);
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">Before / after</h1>
			<p className="text-sm">Private comparison. Marketing publication requires a separate consent record.</p>
			<div className="flex gap-2">
				<input type="file" accept="image/*" onChange={(e) => {
					const file = e.target.files?.[0];
					if (file) setBefore(URL.createObjectURL(file));
				}} />
				<input type="file" accept="image/*" onChange={(e) => {
					const file = e.target.files?.[0];
					if (file) setAfter(URL.createObjectURL(file));
				}} />
			</div>
			{before && after ? (
				<div className="relative h-80 overflow-hidden rounded-2xl">
					<img src={after} alt="" className="absolute inset-0 h-full w-full object-cover" />
					<img src={before} alt="" className="absolute inset-0 h-full object-cover" style={{ width: `${pos}%` }} />
					<input
						type="range"
						className="absolute bottom-3 inset-x-8"
						value={pos}
						onChange={(event) => setPos(Number(event.target.value))}
					/>
				</div>
			) : null}
		</section>
	);
}

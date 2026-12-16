import { useAuth } from "@clerk/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
	adminDownload,
	adminJson,
	egpFromPiasters,
	piastersFromEgp,
} from "@/lib/admin-api";
import { prepareImage } from "@/lib/image-prepare";
import { publicServiceImage } from "../../shared/service-images";
import { serviceColor } from "../../shared/service-colors";
import { formatStudioDateTime } from "@/lib/studio-time";
import { AdminCreateFold, AdminRowFold } from "@/components/admin-fold";

function useToken() {
	const { getToken } = useAuth();
	return getToken;
}

function Panel({
	children,
	className = "",
	style,
}: {
	children: ReactNode;
	className?: string;
	style?: { borderInlineStartColor?: string };
}) {
	return (
		<div
			className={`rounded-2xl border border-rose-brown/25 bg-white p-4 shadow-sm ${className}`}
			style={style}
		>
			{children}
		</div>
	);
}

function Field({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) {
	return (
		<label className="block space-y-1 text-sm">
			<span className="text-deep-brown/70">{label}</span>
			{children}
		</label>
	);
}

const inputClass = "w-full rounded-xl border border-nude bg-white px-3 py-2 text-sm";

const APPOINTMENT_STATUSES = [
	"pending_approval",
	"confirmed",
	"completed",
	"cancelled",
	"no_show",
	"rescheduled",
] as const;

export function AdminAppointmentsPage() {
	const { t, i18n } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const [status, setStatus] = useState("");
	const query = useQuery({
		queryKey: ["admin-appointments", status],
		queryFn: () =>
			adminJson<{
				appointments: Array<{
					id: string;
					startsAt: string;
					status: string;
					publicRef: string;
					customerName: string;
					customerPhone: string | null;
					serviceNameAr: string;
					serviceNameEn: string;
					unitPricePiasters: number;
				}>;
			}>(`/api/admin/appointments${status ? `?status=${status}` : ""}`, getToken),
	});
	const update = useMutation({
		mutationFn: ({ id, next }: { id: string; next: string }) =>
			adminJson(`/api/admin/appointments/${id}`, getToken, {
				method: "PATCH",
				body: JSON.stringify({ status: next }),
			}),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-appointments"] }),
	});
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.appointments")}</h1>
			<p className="text-sm text-deep-brown/70">{t("admin.appointmentsHelp")}</p>
			<select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value)}>
				<option value="">{t("admin.filterAll")}</option>
				{APPOINTMENT_STATUSES.map((value) => (
					<option key={value} value={value}>
						{t(`portal.status.${value}`)}
					</option>
				))}
			</select>
			<ul className="space-y-3">
				{(query.data?.appointments ?? []).map((row) => (
					<li key={row.id}>
						<Panel className="space-y-2">
							<div className="flex flex-wrap items-start justify-between gap-2">
								<div>
									<p className="font-medium">
										{i18n.language === "ar" ? row.serviceNameAr : row.serviceNameEn}
									</p>
									<p className="text-sm text-deep-brown/70">
										{row.customerName}
										{row.customerPhone ? ` · ${row.customerPhone}` : ""}
									</p>
									<p className="text-xs text-deep-brown/55">
										{row.publicRef} · {new Date(row.startsAt).toLocaleString(i18n.language === "ar" ? "ar-EG" : "en-GB", { numberingSystem: "latn" })} ·{" "}
										{egpFromPiasters(row.unitPricePiasters)} {t("book.egp")}
									</p>
								</div>
								<select
									className="rounded-lg border border-nude px-2 py-1 text-sm"
									value={row.status}
									disabled={update.isPending}
									onChange={(e) => update.mutate({ id: row.id, next: e.target.value })}
								>
									{APPOINTMENT_STATUSES.map((value) => (
										<option key={value} value={value}>
											{t(`portal.status.${value}`)}
										</option>
									))}
								</select>
							</div>
						</Panel>
					</li>
				))}
			</ul>
			{query.isPending ? <p className="text-sm">{t("admin.loading")}</p> : null}
			{!query.isPending && !(query.data?.appointments.length) ? (
				<p className="text-sm text-deep-brown/60">{t("admin.empty")}</p>
			) : null}
		</section>
	);
}

export function AdminInventoryPage() {
	const { t } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const [sku, setSku] = useState("");
	const [name, setName] = useState("");
	const [qty, setQty] = useState("0");
	const [moveId, setMoveId] = useState("");
	const [delta, setDelta] = useState("1");
	const [reason, setReason] = useState("restock");
	const query = useQuery({
		queryKey: ["admin-inventory"],
		queryFn: () =>
			adminJson<{
				items: Array<{ id: string; sku: string; name: string; quantityOnHand: number }>;
			}>("/api/admin/inventory", getToken),
	});
	const create = useMutation({
		mutationFn: () =>
			adminJson("/api/admin/inventory", getToken, {
				method: "POST",
				body: JSON.stringify({
					sku,
					name,
					quantityOnHand: Number(qty) || 0,
				}),
			}),
		onSuccess: () => {
			setSku("");
			setName("");
			setQty("0");
			void queryClient.invalidateQueries({ queryKey: ["admin-inventory"] });
		},
	});
	const move = useMutation({
		mutationFn: () =>
			adminJson(`/api/admin/inventory/${moveId}/move`, getToken, {
				method: "POST",
				body: JSON.stringify({
					quantityDelta: Number(delta),
					reason,
				}),
			}),
		onSuccess: () => {
			setDelta("1");
			void queryClient.invalidateQueries({ queryKey: ["admin-inventory"] });
		},
	});
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.inventory")}</h1>
			<p className="text-sm text-deep-brown/70">{t("admin.inventoryHelp")}</p>
			<Panel>
				<form
					className="grid gap-3 md:grid-cols-4"
					onSubmit={(e) => {
						e.preventDefault();
						create.mutate();
					}}
				>
					<Field label="SKU">
						<input className={inputClass} value={sku} onChange={(e) => setSku(e.target.value)} required />
					</Field>
					<Field label={t("admin.itemName")}>
						<input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required />
					</Field>
					<Field label={t("admin.qtyOnHand")}>
						<input
							className={inputClass}
							type="number"
							min={0}
							value={qty}
							onChange={(e) => setQty(e.target.value)}
						/>
					</Field>
					<div className="flex items-end">
						<Button type="submit" disabled={create.isPending}>
							{t("admin.addItem")}
						</Button>
					</div>
				</form>
			</Panel>
			<Panel>
				<form
					className="grid gap-3 md:grid-cols-4"
					onSubmit={(e) => {
						e.preventDefault();
						move.mutate();
					}}
				>
					<Field label={t("admin.item")}>
						<select
							className={inputClass}
							value={moveId}
							onChange={(e) => setMoveId(e.target.value)}
							required
						>
							<option value="">{t("admin.selectItem")}</option>
							{(query.data?.items ?? []).map((item) => (
								<option key={item.id} value={item.id}>
									{item.name} ({item.sku})
								</option>
							))}
						</select>
					</Field>
					<Field label={t("admin.qtyDelta")}>
						<input
							className={inputClass}
							type="number"
							value={delta}
							onChange={(e) => setDelta(e.target.value)}
							required
						/>
					</Field>
					<Field label={t("admin.reason")}>
						<input className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} required />
					</Field>
					<div className="flex items-end">
						<Button type="submit" disabled={move.isPending || !moveId}>
							{t("admin.recordMove")}
						</Button>
					</div>
				</form>
			</Panel>
			<ul className="space-y-2">
				{(query.data?.items ?? []).map((item) => (
					<li key={item.id}>
						<Panel className="flex items-center justify-between gap-3">
							<div>
								<p className="font-medium">{item.name}</p>
								<p className="text-xs text-deep-brown/55">{item.sku}</p>
							</div>
							<p className="text-lg font-medium">{item.quantityOnHand}</p>
						</Panel>
					</li>
				))}
			</ul>
			{!query.isPending && !(query.data?.items.length) ? (
				<p className="text-sm text-deep-brown/60">{t("admin.empty")}</p>
			) : null}
		</section>
	);
}

export function AdminAuditPage() {
	const { t } = useTranslation();
	const getToken = useToken();
	const query = useQuery({
		queryKey: ["admin-audit"],
		queryFn: () =>
			adminJson<{
				logs: Array<{
					id: string;
					action: string;
					entityType: string;
					entityId: string | null;
					ip: string | null;
					createdAt: string;
				}>;
			}>("/api/admin/audit", getToken),
		refetchInterval: 30_000,
	});
	return (
		<section className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h1 className="font-serif text-4xl">{t("admin.audit")}</h1>
				<Button type="button" variant="outline" onClick={() => void query.refetch()}>
					{t("admin.refresh")}
				</Button>
			</div>
			<p className="text-sm text-deep-brown/70">{t("admin.auditHelp")}</p>
			<ul className="space-y-2">
				{(query.data?.logs ?? []).map((log) => (
					<li key={log.id}>
						<Panel>
							<p className="font-medium">{log.action}</p>
							<p className="text-xs text-deep-brown/60">
								{log.entityType}
								{log.entityId ? ` · ${log.entityId.slice(0, 8)}` : ""} ·{" "}
								{new Date(log.createdAt).toLocaleString()}
								{log.ip ? ` · ${log.ip}` : ""}
							</p>
						</Panel>
					</li>
				))}
			</ul>
			{!query.isPending && !(query.data?.logs.length) ? (
				<p className="text-sm text-deep-brown/60">{t("admin.empty")}</p>
			) : null}
		</section>
	);
}

type SettingsPayload = {
	settings: Record<string, unknown>;
	runtime: {
		appName: string;
		timezone: string;
		currency: string;
		defaultLocale: string;
		emailEnabled: string | boolean;
		ownerEmail: string;
	};
};

export function AdminSettingsPage() {
	const { t } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const query = useQuery({
		queryKey: ["admin-settings"],
		queryFn: () => adminJson<SettingsPayload>("/api/admin/settings", getToken),
	});
	const studio = (query.data?.settings["studio.public"] as Record<string, unknown> | undefined) ?? {};
	const booking = (query.data?.settings["booking.rules"] as Record<string, unknown> | undefined) ?? {};
	const usage = (query.data?.settings["usage.warning"] as Record<string, unknown> | undefined) ?? {};
	const [phone, setPhone] = useState("");
	const [whatsapp, setWhatsapp] = useState("");
	const [city, setCity] = useState("");
	const [leadHours, setLeadHours] = useState("24");
	const [cancelHours, setCancelHours] = useState("24");
	const [warnImages, setWarnImages] = useState("500");

	useEffect(() => {
		if (!query.data) return;
		const nextStudio =
			(query.data.settings["studio.public"] as Record<string, unknown> | undefined) ?? {};
		const nextBooking =
			(query.data.settings["booking.rules"] as Record<string, unknown> | undefined) ?? {};
		const nextUsage =
			(query.data.settings["usage.warning"] as Record<string, unknown> | undefined) ?? {};
		setPhone(String(nextStudio.phone ?? ""));
		setWhatsapp(String(nextStudio.whatsapp ?? ""));
		setCity(String(nextStudio.city ?? "Tanta"));
		setLeadHours(String(nextBooking.minLeadHours ?? 24));
		setCancelHours(String(nextBooking.cancelBeforeHours ?? 24));
		setWarnImages(String(nextUsage.images ?? 500));
	}, [query.data]);

	const save = useMutation({
		mutationFn: async () => {
			await adminJson("/api/admin/settings/studio.public", getToken, {
				method: "PUT",
				body: JSON.stringify({
					value: { ...studio, phone, whatsapp, city },
				}),
			});
			await adminJson("/api/admin/settings/booking.rules", getToken, {
				method: "PUT",
				body: JSON.stringify({
					value: {
						...booking,
						minLeadHours: Number(leadHours) || 24,
						cancelBeforeHours: Number(cancelHours) || 24,
					},
				}),
			});
			await adminJson("/api/admin/settings/usage.warning", getToken, {
				method: "PUT",
				body: JSON.stringify({
					value: { ...usage, images: Number(warnImages) || 500 },
				}),
			});
		},
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: ["admin-settings"] });
		},
	});

	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.settings")}</h1>
			<p className="text-sm text-deep-brown/70">{t("admin.settingsHelp")}</p>
			{query.data?.runtime ? (
				<Panel>
					<h2 className="mb-2 text-sm uppercase tracking-wide text-rose-brown">{t("admin.runtime")}</h2>
					<dl className="grid gap-2 text-sm md:grid-cols-2">
						<div>
							<dt className="text-deep-brown/55">App</dt>
							<dd>{query.data.runtime.appName}</dd>
						</div>
						<div>
							<dt className="text-deep-brown/55">Timezone</dt>
							<dd>{query.data.runtime.timezone}</dd>
						</div>
						<div>
							<dt className="text-deep-brown/55">Currency</dt>
							<dd>{query.data.runtime.currency}</dd>
						</div>
						<div>
							<dt className="text-deep-brown/55">Locale</dt>
							<dd>{query.data.runtime.defaultLocale}</dd>
						</div>
						<div>
							<dt className="text-deep-brown/55">Email</dt>
							<dd>{String(query.data.runtime.emailEnabled)}</dd>
						</div>
						<div>
							<dt className="text-deep-brown/55">Owner</dt>
							<dd>{query.data.runtime.ownerEmail}</dd>
						</div>
					</dl>
				</Panel>
			) : null}
			<Panel>
				<form
					className="grid gap-3 md:grid-cols-2"
					onSubmit={(e) => {
						e.preventDefault();
						save.mutate();
					}}
				>
					<Field label={t("admin.studioPhone")}>
						<input className={inputClass} value={phone} onChange={(e) => setPhone(e.target.value)} />
					</Field>
					<Field label="WhatsApp">
						<input className={inputClass} value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
					</Field>
					<Field label={t("admin.city")}>
						<input className={inputClass} value={city} onChange={(e) => setCity(e.target.value)} />
					</Field>
					<Field label={t("admin.minLeadHours")}>
						<input
							className={inputClass}
							type="number"
							min={0}
							value={leadHours}
							onChange={(e) => setLeadHours(e.target.value)}
						/>
					</Field>
					<Field label={t("admin.cancelBeforeHours")}>
						<input
							className={inputClass}
							type="number"
							min={0}
							value={cancelHours}
							onChange={(e) => setCancelHours(e.target.value)}
						/>
					</Field>
					<Field label={t("admin.usageWarnImages")}>
						<input
							className={inputClass}
							type="number"
							min={1}
							value={warnImages}
							onChange={(e) => setWarnImages(e.target.value)}
						/>
					</Field>
					<div className="md:col-span-2">
						<Button type="submit" disabled={save.isPending}>
							{t("admin.saveSettings")}
						</Button>
						{save.isSuccess ? (
							<span className="ms-3 text-sm text-deep-brown/60">{t("admin.saved")}</span>
						) : null}
					</div>
				</form>
			</Panel>
		</section>
	);
}

export function AdminBackupPage() {
	const { t } = useTranslation();
	const getToken = useToken();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const onExport = async () => {
		setBusy(true);
		setError("");
		try {
			await adminDownload("/api/admin/backup", getToken, `studio-backup-${new Date().toISOString().slice(0, 10)}.json`);
		} catch (err) {
			setError(err instanceof Error ? err.message : "export_failed");
		} finally {
			setBusy(false);
		}
	};
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.backup")}</h1>
			<p className="max-w-2xl text-sm text-deep-brown/70">{t("admin.backupHelp")}</p>
			<Button type="button" onClick={() => void onExport()} disabled={busy}>
				{busy ? t("admin.exporting") : t("admin.exportBackup")}
			</Button>
			{error ? <p className="text-sm text-rose-brown">{error}</p> : null}
		</section>
	);
}

export function AdminPaymentsPage({ embedded = false }: { embedded?: boolean }) {
	const { t, i18n } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const [customerId, setCustomerId] = useState("");
	const [appointmentId, setAppointmentId] = useState("");
	const [amountEgp, setAmountEgp] = useState("");
	const [method, setMethod] = useState("cash");
	const [notes, setNotes] = useState("");
	const appointments = useQuery({
		queryKey: ["admin-appointments", ""],
		queryFn: () =>
			adminJson<{
				appointments: Array<{
					id: string;
					customerId: string;
					startsAt: string;
					status: string;
					publicRef: string;
					serviceNameEn: string;
					serviceNameAr: string;
				}>;
			}>("/api/admin/appointments", getToken),
	});
	const customers = useQuery({
		queryKey: ["customers", ""],
		queryFn: () =>
			adminJson<{ customers: Array<{ id: string; displayName: string }> }>("/api/admin/customers?q=", getToken),
	});
	const query = useQuery({
		queryKey: ["admin-payments"],
		queryFn: () =>
			adminJson<{
				payments: Array<{
					id: string;
					customerId: string;
					amountPiasters: number;
					method: string;
					status: string;
					collectedOn: string | null;
					createdAt: string;
					customerName: string;
					notes: string | null;
				}>;
			}>("/api/admin/payments", getToken),
	});
	const create = useMutation({
		mutationFn: () =>
			adminJson("/api/admin/payments", getToken, {
				method: "POST",
				body: JSON.stringify({
					customerId,
					appointmentId: appointmentId || undefined,
					amountPiasters: piastersFromEgp(Number(amountEgp)),
					method,
					status: "succeeded",
					notes: notes.trim() || undefined,
				}),
			}),
		onSuccess: () => {
			setAmountEgp("");
			setNotes("");
			setAppointmentId("");
			void queryClient.invalidateQueries({ queryKey: ["admin-payments"] });
			void queryClient.invalidateQueries({ queryKey: ["admin-inventory"] });
			void queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
			void queryClient.invalidateQueries({ queryKey: ["reports"] });
		},
	});
	const incoming = (query.data?.payments ?? [])
		.filter((row) => row.status === "succeeded" || row.status === "imported")
		.reduce((sum, row) => sum + row.amountPiasters, 0);
	return (
		<section className="space-y-4">
			{embedded ? null : <h1 className="font-serif text-4xl">{t("admin.payments")}</h1>}
			<Panel>
				<p className="text-xs uppercase tracking-wide text-deep-brown/55">{t("admin.moneyIn")}</p>
				<p className="mt-1 font-serif text-3xl">{egpFromPiasters(incoming)} {t("book.egp")}</p>
				<p className="mt-1 text-sm text-deep-brown/65">{t("admin.moneyInHelp")}</p>
			</Panel>
			<AdminCreateFold label={t("admin.recordPayment")}>
			<Panel>
				<form
					className="grid gap-3 md:grid-cols-4"
					onSubmit={(e) => {
						e.preventDefault();
						create.mutate();
					}}
				>
					<Field label={t("admin.customers")}>
						<select
							className={inputClass}
							value={customerId}
							onChange={(e) => setCustomerId(e.target.value)}
							required
						>
							<option value="">{t("admin.selectCustomer")}</option>
							{(customers.data?.customers ?? []).map((c) => (
								<option key={c.id} value={c.id}>
									{c.displayName}
								</option>
							))}
						</select>
					</Field>
					<Field label={t("admin.paidSession")}>
						<select
							className={inputClass}
							value={appointmentId}
							onChange={(e) => setAppointmentId(e.target.value)}
							required
						>
							<option value="">{t("admin.selectSession")}</option>
							{(appointments.data?.appointments ?? [])
								.filter((row) => row.customerId === customerId)
								.map((row) => (
									<option key={row.id} value={row.id}>
										{row.publicRef} · {i18n.language === "ar" ? row.serviceNameAr : row.serviceNameEn}
									</option>
								))}
						</select>
					</Field>
					<Field label={t("book.egp")}>
						<input
							className={inputClass}
							type="number"
							step="0.01"
							value={amountEgp}
							onChange={(e) => setAmountEgp(e.target.value)}
							required
						/>
					</Field>
					<Field label={t("admin.method")}>
						<select className={inputClass} value={method} onChange={(e) => setMethod(e.target.value)}>
							{["cash", "instapay", "vodafone_cash", "bank_transfer", "card", "other"].map((m) => (
								<option key={m} value={m}>
									{t(`admin.payMethod.${m}`)}
								</option>
							))}
						</select>
					</Field>
					<Field label={t("admin.paymentNotes")}>
						<input className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} />
					</Field>
					<div className="flex items-end">
						<Button type="submit" disabled={create.isPending}>
							{t("admin.recordPayment")}
						</Button>
					</div>
				</form>
			</Panel>
			</AdminCreateFold>
			<ul className="space-y-2">
				{(query.data?.payments ?? []).map((row) => (
					<li key={row.id}>
						<Panel className="flex justify-between gap-2 text-sm">
							<span>
								{row.customerName} · {egpFromPiasters(row.amountPiasters)} {t("book.egp")} · {t(`admin.payMethod.${row.method}`, { defaultValue: row.method })}
								{row.notes ? ` · ${row.notes}` : ""}
							</span>
							<span className="text-deep-brown/55">
								{row.collectedOn ?? new Date(row.createdAt).toLocaleDateString()}
							</span>
						</Panel>
					</li>
				))}
			</ul>
		</section>
	);
}

export function AdminExpensesPage({ embedded = false }: { embedded?: boolean }) {
	const { t } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const [amountEgp, setAmountEgp] = useState("");
	const [category, setCategory] = useState("rent");
	const [incurredOn, setIncurredOn] = useState(new Date().toISOString().slice(0, 10));
	const [notes, setNotes] = useState("");
	const query = useQuery({
		queryKey: ["admin-expenses"],
		queryFn: () =>
			adminJson<{
				expenses: Array<{
					id: string;
					amountPiasters: number;
					category: string;
					incurredOn: string;
					notes: string | null;
				}>;
			}>("/api/admin/expenses", getToken),
	});
	const create = useMutation({
		mutationFn: () =>
			adminJson("/api/admin/expenses", getToken, {
				method: "POST",
				body: JSON.stringify({
					amountPiasters: piastersFromEgp(Number(amountEgp)),
					category,
					incurredOn,
					notes: notes || undefined,
				}),
			}),
		onSuccess: () => {
			setAmountEgp("");
			setNotes("");
			void queryClient.invalidateQueries({ queryKey: ["admin-expenses"] });
			void queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
			void queryClient.invalidateQueries({ queryKey: ["reports"] });
		},
	});
	const outgoing = (query.data?.expenses ?? []).reduce((sum, row) => sum + row.amountPiasters, 0);
	return (
		<section className="space-y-4">
			{embedded ? null : <h1 className="font-serif text-4xl">{t("admin.expenses")}</h1>}
			<Panel>
				<p className="text-xs uppercase tracking-wide text-deep-brown/55">{t("admin.moneyOut")}</p>
				<p className="mt-1 font-serif text-3xl">{egpFromPiasters(outgoing)} {t("book.egp")}</p>
				<p className="mt-1 text-sm text-deep-brown/65">{t("admin.moneyOutHelp")}</p>
			</Panel>
			<AdminCreateFold label={t("admin.addExpense")}>
			<Panel>
				<form
					className="grid gap-3 md:grid-cols-4"
					onSubmit={(e) => {
						e.preventDefault();
						create.mutate();
					}}
				>
					<Field label={t("book.egp")}>
						<input
							className={inputClass}
							type="number"
							step="0.01"
							min="0.01"
							value={amountEgp}
							onChange={(e) => setAmountEgp(e.target.value)}
							required
						/>
					</Field>
					<Field label={t("admin.category")}>
						<select className={inputClass} value={category} onChange={(e) => setCategory(e.target.value)}>
							{["rent", "supplies", "salaries", "utilities", "marketing", "equipment", "other"].map((item) => (
								<option key={item} value={item}>
									{t(`admin.expense.${item}`)}
								</option>
							))}
						</select>
					</Field>
					<Field label={t("admin.date")}>
						<input
							className={inputClass}
							type="date"
							value={incurredOn}
							onChange={(e) => setIncurredOn(e.target.value)}
							required
						/>
					</Field>
					<Field label={t("admin.notes")}>
						<input className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} />
					</Field>
					<div className="md:col-span-4">
						<Button type="submit" disabled={create.isPending}>
							{t("admin.addExpense")}
						</Button>
					</div>
				</form>
			</Panel>
			</AdminCreateFold>
			<ul className="space-y-2">
				{(query.data?.expenses ?? []).map((row) => (
					<li key={row.id}>
						<Panel className="flex justify-between gap-2 text-sm">
							<span>
								{egpFromPiasters(row.amountPiasters)} {t("book.egp")} · {t(`admin.expense.${row.category}`, { defaultValue: row.category })}
								{row.notes ? ` · ${row.notes}` : ""}
							</span>
							<span className="text-deep-brown/55">{row.incurredOn}</span>
						</Panel>
					</li>
				))}
			</ul>
		</section>
	);
}

type ServiceRow = {
	id: string;
	slug: string;
	nameAr: string;
	nameEn: string;
	currentPricePiasters: number;
	bookingEnabled: boolean;
	durationMinutes: number | null;
	imageKey: string | null;
	color?: string | null;
};

export function AdminServicesPage({ mode = "services" }: { mode?: "services" | "prices" }) {
	const { t, i18n } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const query = useQuery({
		queryKey: ["admin-services"],
		queryFn: () =>
			adminJson<{
				services: ServiceRow[];
				categories: Array<{ slug: string; nameAr: string; nameEn: string }>;
			}>("/api/admin/services", getToken),
	});
	const [newNameEn, setNewNameEn] = useState("");
	const [newNameAr, setNewNameAr] = useState("");
	const [newPrice, setNewPrice] = useState("");
	const [newCategory, setNewCategory] = useState("brows");
	const [newBooking, setNewBooking] = useState(true);
	const [newPhoto, setNewPhoto] = useState<File | null>(null);
	const [createError, setCreateError] = useState("");
	const createService = useMutation({
		mutationFn: async () => {
			let imageKey: string | undefined;
			if (newPhoto) {
				const prepared = await prepareImage(newPhoto);
				const form = new FormData();
				form.set("file", prepared.file);
				form.set("thumb", prepared.thumb);
				form.set("storage", "public");
				form.set("purpose", "service");
				const token = await getToken();
				const headers = new Headers();
				if (token) headers.set("Authorization", `Bearer ${token}`);
				const response = await fetch("/api/admin/media/upload", { method: "POST", headers, body: form });
				if (!response.ok) throw new Error("upload_failed");
				imageKey = ((await response.json()) as { key: string }).key;
			}
			return adminJson("/api/admin/services", getToken, {
				method: "POST",
				body: JSON.stringify({
					nameEn: newNameEn.trim(),
					nameAr: newNameAr.trim(),
					categorySlug: newCategory,
					priceEgp: Number(newPrice),
					bookingEnabled: newBooking,
					imageKey,
				}),
			});
		},
		onSuccess: () => {
			setNewNameEn("");
			setNewNameAr("");
			setNewPrice("");
			setNewPhoto(null);
			setCreateError("");
			void queryClient.invalidateQueries({ queryKey: ["admin-services"] });
		},
		onError: (err) => setCreateError(err instanceof Error ? err.message : "failed"),
	});
	const patch = useMutation({
		mutationFn: ({
			id,
			body,
		}: {
			id: string;
			body: {
				currentPricePiasters?: number;
				bookingEnabled?: boolean;
				durationMinutes?: number | null;
				imageKey?: string | null;
			};
		}) =>
			adminJson(`/api/admin/services/${id}`, getToken, {
				method: "PATCH",
				body: JSON.stringify(body),
			}),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-services"] }),
	});
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">
				{mode === "prices" ? t("admin.prices") : t("admin.services")}
			</h1>
			<p className="text-sm text-deep-brown/70">
				{mode === "prices" ? t("admin.pricesHelp") : t("admin.servicesHelp")}
			</p>
			{mode === "services" ? (
				<AdminCreateFold label={t("admin.addService")}>
				<Panel className="space-y-3">
					<form
						className="grid gap-3 md:grid-cols-2"
						onSubmit={(event) => {
							event.preventDefault();
							if (!newNameEn.trim() || !newNameAr.trim() || !(Number(newPrice) > 0)) {
								setCreateError(t("admin.serviceRequired"));
								return;
							}
							createService.mutate();
						}}
					>
						<input className={inputClass} placeholder={t("admin.serviceNameEn")} value={newNameEn} onChange={(e) => setNewNameEn(e.target.value)} required />
						<input className={inputClass} placeholder={t("admin.serviceNameAr")} value={newNameAr} onChange={(e) => setNewNameAr(e.target.value)} required />
						<input className={inputClass} type="number" min="1" step="0.01" placeholder={t("book.egp")} value={newPrice} onChange={(e) => setNewPrice(e.target.value)} required />
						<select className={inputClass} value={newCategory} onChange={(e) => setNewCategory(e.target.value)}>
							{(query.data?.categories ?? []).map((category) => (
								<option key={category.slug} value={category.slug}>
									{i18n.language === "ar" ? category.nameAr : category.nameEn}
								</option>
							))}
						</select>
						<label className="flex items-center gap-2 text-sm">
							<input type="checkbox" checked={newBooking} onChange={(e) => setNewBooking(e.target.checked)} />
							{t("admin.bookingEnabled")}
						</label>
						<label className="text-sm">
							{t("admin.servicePhoto")}
							<input
								className="mt-1 block w-full text-sm"
								type="file"
								accept="image/jpeg,image/png,image/webp"
								onChange={(e) => setNewPhoto(e.target.files?.[0] ?? null)}
							/>
						</label>
						<div className="md:col-span-2">
							<Button type="submit" disabled={createService.isPending}>
								{t("admin.saveService")}
							</Button>
							{createError ? <p className="mt-2 text-sm text-rose-brown">{createError}</p> : null}
						</div>
					</form>
				</Panel>
				</AdminCreateFold>
			) : null}
			<ul className="space-y-2">
				{(query.data?.services ?? []).map((service) => {
					const image = publicServiceImage(service.imageKey, service.slug);
					const color = serviceColor(service.slug, service.color);
					return (
					<li key={service.id}>
						<AdminRowFold
							summary={
								<div className="flex items-center gap-3">
									{image ? (
										<img src={image} alt="" className="h-12 w-12 rounded-lg object-cover" />
									) : (
										<div className="h-12 w-12 rounded-lg bg-nude/40" />
									)}
									<div className="min-w-0">
										<p className="flex items-center gap-2 font-medium">
											<span className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: color }} />
											{i18n.language === "ar" ? service.nameAr : service.nameEn}
										</p>
										<p className="text-xs text-deep-brown/60">
											{egpFromPiasters(service.currentPricePiasters)} {t("book.egp")}
											{" · "}
											{service.bookingEnabled ? t("admin.bookingEnabled") : t("admin.bookingClosed")}
										</p>
									</div>
								</div>
							}
						>
							<div className="flex flex-wrap items-start gap-4">
								{image ? (
									<img src={image} alt="" className="h-24 w-24 rounded-xl object-cover" />
								) : (
									<div className="h-24 w-24 rounded-xl bg-nude/40" />
								)}
								<div className="min-w-0 flex-1 space-y-2">
									<p className="flex items-center gap-2 font-medium">
										<span
											className="inline-block h-3 w-3 rounded-full"
											style={{ backgroundColor: serviceColor(service.slug, service.color) }}
										/>
										{i18n.language === "ar" ? service.nameAr : service.nameEn}
									</p>
									<p className="text-xs text-deep-brown/55">{service.slug}</p>
									<p className="text-xs text-deep-brown/70">{t("admin.servicePhotoWhere")}</p>
									<label className="inline-flex cursor-pointer text-sm underline">
										{t("admin.replaceServicePhoto")}
										<input
											type="file"
											accept="image/jpeg,image/png,image/webp"
											className="sr-only"
											onChange={(event) => {
												const file = event.target.files?.[0];
												event.target.value = "";
												if (!file) return;
												void (async () => {
													const prepared = await prepareImage(file);
													const form = new FormData();
													form.set("file", prepared.file);
													form.set("thumb", prepared.thumb);
													form.set("storage", "public");
													form.set("purpose", "service");
													const token = await getToken();
													const headers = new Headers();
													if (token) headers.set("Authorization", `Bearer ${token}`);
													const response = await fetch("/api/admin/media/upload", {
														method: "POST",
														headers,
														body: form,
													});
													if (!response.ok) return;
													const json = (await response.json()) as { key: string };
													patch.mutate({ id: service.id, body: { imageKey: json.key } });
												})();
											}}
										/>
									</label>
								</div>
							</div>
							<div className="flex flex-wrap items-center justify-end gap-2">
								<label className="flex items-center gap-2 text-sm">
									<input
										type="checkbox"
										checked={service.bookingEnabled}
										onChange={(e) =>
											patch.mutate({
												id: service.id,
												body: { bookingEnabled: e.target.checked },
											})
										}
									/>
									{t("admin.bookingEnabled")}
								</label>
							</div>
							<div className="grid gap-3 md:grid-cols-3">
								<Field label={t("book.egp")}>
									<input
										className={inputClass}
										type="number"
										step="0.01"
										defaultValue={egpFromPiasters(service.currentPricePiasters)}
										onBlur={(e) => {
											const next = piastersFromEgp(Number(e.target.value));
											if (Number.isFinite(next) && next !== service.currentPricePiasters) {
												patch.mutate({ id: service.id, body: { currentPricePiasters: next } });
											}
										}}
									/>
								</Field>
								<Field label={t("admin.durationMinutes")}>
									<input
										className={inputClass}
										type="number"
										min={1}
										defaultValue={service.durationMinutes ?? ""}
										placeholder="—"
										onBlur={(e) => {
											const raw = e.target.value.trim();
											const next = raw ? Number(raw) : null;
											if (next !== service.durationMinutes) {
												patch.mutate({ id: service.id, body: { durationMinutes: next } });
											}
										}}
									/>
								</Field>
							</div>
						</AdminRowFold>
					</li>
					);
				})}
			</ul>
		</section>
	);
}

export function AdminPlansPage({ embedded = false }: { embedded?: boolean }) {
	const { t, i18n } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const [customerId, setCustomerId] = useState("");
	const [serviceId, setServiceId] = useState("");
	const [sessions, setSessions] = useState("2");
	const [sessionStarts, setSessionStarts] = useState(["", ""]);
	const [planError, setPlanError] = useState("");
	const customers = useQuery({
		queryKey: ["customers", ""],
		queryFn: () =>
			adminJson<{ customers: Array<{ id: string; displayName: string }> }>("/api/admin/customers?q=", getToken),
	});
	const services = useQuery({
		queryKey: ["admin-services"],
		queryFn: () => adminJson<{ services: ServiceRow[] }>("/api/admin/services", getToken),
	});
	const query = useQuery({
		queryKey: ["admin-plans"],
		queryFn: () =>
			adminJson<{
				plans: Array<{
					id: string;
					customerId: string;
					serviceId: string;
					includedSessionCount: number;
					sessionsDone: number;
					schedule?: Array<{ sessionIndex: number; startsAt: string; status: string }>;
					status: string;
					createdAt: string;
					customerName: string;
					customerPhone: string | null;
					serviceNameAr: string;
					serviceNameEn: string;
				}>;
			}>("/api/admin/plans", getToken),
	});
	const create = useMutation({
		mutationFn: () => {
			const count = Number(sessions) || 1;
			if (sessionStarts.length !== count || sessionStarts.some((value) => !value)) {
				throw new Error(t("admin.sessionDatesRequired"));
			}
			return adminJson("/api/admin/plans", getToken, {
				method: "POST",
				body: JSON.stringify({
					customerId,
					serviceId,
					includedSessionCount: count,
					sessionStarts: sessionStarts.map((value) => new Date(`${value}:00+02:00`).toISOString()),
				}),
			});
		},
		onSuccess: () => {
			setPlanError("");
			void queryClient.invalidateQueries({ queryKey: ["admin-plans"] });
			void queryClient.invalidateQueries({ queryKey: ["admin-sessions"] });
			void queryClient.invalidateQueries({ queryKey: ["calendar"] });
		},
		onError: (err) => {
			const message = err instanceof Error ? err.message : "";
			if (message.includes("409")) setPlanError(t("admin.slotTaken"));
			else if (message.includes("400")) setPlanError(t("admin.slotUnavailable"));
			else setPlanError(message || t("admin.sessionDatesRequired"));
		},
	});
	const recordSession = useMutation({
		mutationFn: ({ planId, sessionIndex }: { planId: string; sessionIndex: number }) =>
			adminJson("/api/admin/sessions", getToken, {
				method: "POST",
				body: JSON.stringify({ treatmentPlanId: planId, sessionIndex }),
			}),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: ["admin-plans"] });
			void queryClient.invalidateQueries({ queryKey: ["admin-sessions"] });
			void queryClient.invalidateQueries({ queryKey: ["calendar"] });
		},
	});
	return (
		<section className="space-y-4">
			{embedded ? null : <h1 className="font-serif text-4xl">{t("admin.plans")}</h1>}
			<AdminCreateFold label={t("admin.createPlan")}>
			<Panel>
				<form
					className="grid gap-3 md:grid-cols-4"
					onSubmit={(e) => {
						e.preventDefault();
						create.mutate();
					}}
				>
					<Field label={t("admin.customers")}>
						<select className={inputClass} value={customerId} onChange={(e) => setCustomerId(e.target.value)} required>
							<option value="">{t("admin.selectCustomer")}</option>
							{(customers.data?.customers ?? []).map((c) => (
								<option key={c.id} value={c.id}>
									{c.displayName}
								</option>
							))}
						</select>
					</Field>
					<Field label={t("admin.services")}>
						<select className={inputClass} value={serviceId} onChange={(e) => setServiceId(e.target.value)} required>
							<option value="">{t("admin.selectService")}</option>
							{(services.data?.services ?? []).map((s) => (
								<option key={s.id} value={s.id}>
									{i18n.language === "ar" ? s.nameAr : s.nameEn}
								</option>
							))}
						</select>
					</Field>
					<Field label={t("admin.includedSessions")}>
						<input
							className={inputClass}
							type="number"
							min={1}
							value={sessions}
							onChange={(e) => {
								const next = e.target.value;
								setSessions(next);
								const count = Math.min(12, Math.max(1, Number(next) || 1));
								setSessionStarts((current) =>
									Array.from({ length: count }, (_, index) => current[index] ?? ""),
								);
							}}
						/>
					</Field>
					<div className="flex items-end">
						<Button type="submit" disabled={create.isPending}>
							{t("admin.createPlan")}
						</Button>
					</div>
					<div className="grid gap-3 md:col-span-4 md:grid-cols-2">
						{sessionStarts.map((value, index) => (
							<Field key={index} label={`${t("admin.session")} ${index + 1}`}>
								<input
									className={inputClass}
									type="datetime-local"
									value={value}
									onChange={(e) =>
										setSessionStarts((current) =>
											current.map((item, itemIndex) => (itemIndex === index ? e.target.value : item)),
										)
									}
									required
								/>
							</Field>
						))}
					</div>
					{planError ? <p className="text-sm text-rose-brown md:col-span-4">{planError}</p> : null}
				</form>
			</Panel>
			</AdminCreateFold>
			<p className="text-sm text-deep-brown/70">{t("admin.treatmentsTrackHelp")}</p>
			<ul className="space-y-2">
				{(query.data?.plans ?? []).map((plan) => (
					<li key={plan.id}>
						<AdminRowFold
							summary={
								<div className="text-sm">
									<p className="font-medium">
										{plan.customerName}
										{plan.customerPhone ? ` · ${plan.customerPhone}` : ""}
									</p>
									<p
										style={{
											color: serviceColor(
												services.data?.services.find((service) => service.id === plan.serviceId)?.slug ?? "service",
												services.data?.services.find((service) => service.id === plan.serviceId)?.color,
											),
										}}
									>
										{i18n.language === "ar" ? plan.serviceNameAr : plan.serviceNameEn} ·{" "}
										{plan.sessionsDone}/{plan.includedSessionCount} {t("admin.sessions")} ·{" "}
										{t(`admin.planStatus.${plan.status}`, { defaultValue: plan.status })}
									</p>
								</div>
							}
						>
							<p className="text-sm">
								<Link className="underline" to={`/admin/customers/${plan.customerId}`}>
									{plan.customerName}
								</Link>
							</p>
							{(plan.schedule ?? []).length ? (
								<ul className="space-y-1 text-deep-brown/70">
									{(plan.schedule ?? []).map((item) => (
										<li key={item.sessionIndex}>
											{t("admin.session")} {item.sessionIndex} ·{" "}
											{formatStudioDateTime(item.startsAt, i18n.language)} ·{" "}
											{t(`portal.status.${item.status}`, { defaultValue: item.status })}
										</li>
									))}
								</ul>
							) : null}
							{plan.sessionsDone < plan.includedSessionCount ? (
								<Button
									type="button"
									size="sm"
									disabled={recordSession.isPending}
									onClick={() =>
										recordSession.mutate({
											planId: plan.id,
											sessionIndex: plan.sessionsDone + 1,
										})
									}
								>
									{t("admin.recordSession")} {plan.sessionsDone + 1}
								</Button>
							) : (
								<p className="text-deep-brown/60">{t("admin.treatmentComplete")}</p>
							)}
						</AdminRowFold>
					</li>
				))}
			</ul>
		</section>
	);
}

export function AdminSessionsPage({ embedded = false }: { embedded?: boolean }) {
	const { t, i18n } = useTranslation();
	const getToken = useToken();
	const query = useQuery({
		queryKey: ["admin-sessions"],
		queryFn: () =>
			adminJson<{
				sessions: Array<{
					id: string;
					treatmentPlanId: string;
					sessionIndex: number;
					createdAt: string;
					notes: string | null;
					customerId: string;
					customerName: string;
					serviceNameAr: string;
					serviceNameEn: string;
					includedSessionCount: number;
				}>;
			}>("/api/admin/sessions", getToken),
	});
	return (
		<section className="space-y-4">
			{embedded ? null : <h1 className="font-serif text-4xl">{t("admin.sessions")}</h1>}
			{embedded ? null : <p className="text-sm text-deep-brown/70">{t("admin.sessionsHelp")}</p>}
			<ul className="space-y-2">
				{(query.data?.sessions ?? []).map((session) => (
					<li key={session.id}>
						<Panel className="text-sm">
							<Link className="underline" to={`/admin/customers/${session.customerId}`}>
								{session.customerName}
							</Link>
							{" · "}
							{i18n.language === "ar" ? session.serviceNameAr : session.serviceNameEn} · {t("admin.session")} {session.sessionIndex}/
							{session.includedSessionCount} · {new Date(session.createdAt).toLocaleString()}
							{session.notes ? ` · ${session.notes}` : ""}
						</Panel>
					</li>
				))}
			</ul>
			{!query.isPending && !(query.data?.sessions.length) ? (
				<p className="text-sm text-deep-brown/60">{t("admin.empty")}</p>
			) : null}
		</section>
	);
}

export function AdminPromotionsHubPage() {
	const { t } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const [code, setCode] = useState("");
	const [percent, setPercent] = useState("10");
	const query = useQuery({
		queryKey: ["admin-promotions"],
		queryFn: () =>
			adminJson<{
				promotions: Array<{ id: string; code: string; percentOff: number | null; amountOffPiasters: number | null }>;
			}>("/api/admin/promotions", getToken),
	});
	const create = useMutation({
		mutationFn: () =>
			adminJson("/api/admin/promotions", getToken, {
				method: "POST",
				body: JSON.stringify({ code, percentOff: Number(percent) || undefined }),
			}),
		onSuccess: () => {
			setCode("");
			void queryClient.invalidateQueries({ queryKey: ["admin-promotions"] });
		},
	});
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.promotions")}</h1>
			<AdminCreateFold label={t("admin.addPromotion")}>
			<Panel>
				<form
					className="flex flex-wrap gap-3"
					onSubmit={(e) => {
						e.preventDefault();
						create.mutate();
					}}
				>
					<input
						className={inputClass}
						placeholder="CODE"
						value={code}
						onChange={(e) => setCode(e.target.value)}
						required
					/>
					<input
						className={`${inputClass} w-28`}
						type="number"
						min={1}
						max={100}
						value={percent}
						onChange={(e) => setPercent(e.target.value)}
					/>
					<Button type="submit">{t("admin.addPromotion")}</Button>
				</form>
			</Panel>
			</AdminCreateFold>
			<ul className="space-y-2">
				{(query.data?.promotions ?? []).map((promo) => (
					<li key={promo.id}>
						<Panel className="text-sm">
							{promo.code}
							{promo.percentOff != null ? ` · ${promo.percentOff}%` : ""}
							{promo.amountOffPiasters != null
								? ` · ${egpFromPiasters(promo.amountOffPiasters)} ${t("book.egp")}`
								: ""}
						</Panel>
					</li>
				))}
			</ul>
		</section>
	);
}

export function AdminNotificationsHubPage() {
	const { t } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const query = useQuery({
		queryKey: ["admin-notifications"],
		queryFn: () => adminJson<Record<string, unknown>>("/api/admin/notifications", getToken),
	});
	const process = useMutation({
		mutationFn: () =>
			adminJson("/api/admin/notifications/process", getToken, { method: "POST" }),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-notifications"] }),
	});
	const rows = (query.data?.notifications as unknown[]) ?? [];
	return (
		<section className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h1 className="font-serif text-4xl">{t("admin.notifications")}</h1>
				<Button type="button" onClick={() => process.mutate()} disabled={process.isPending}>
					{t("admin.processQueue")}
				</Button>
			</div>
			<pre className="overflow-auto rounded-xl bg-white/60 p-3 text-xs">
				{JSON.stringify(query.data, null, 2)}
			</pre>
			{!query.isPending && rows.length === 0 ? (
				<p className="text-sm text-deep-brown/60">{t("admin.empty")}</p>
			) : null}
		</section>
	);
}

export function AdminReportsHubPage() {
	const { t } = useTranslation();
	const getToken = useToken();
	const monthStart = useMemo(
		() => new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10),
		[],
	);
	const [from, setFrom] = useState(monthStart);
	const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
	const [exportError, setExportError] = useState("");
	const query = useQuery({
		queryKey: ["reports", from, to],
		queryFn: () =>
			adminJson<Record<string, number | string>>(`/api/admin/reports?from=${from}&to=${to}`, getToken),
	});
	const onCsv = async () => {
		setExportError("");
		try {
			await adminDownload(
				`/api/admin/reports?from=${from}&to=${to}&format=csv`,
				getToken,
				`studio-report-${from}_${to}.csv`,
			);
		} catch (err) {
			setExportError(err instanceof Error ? err.message : "export_failed");
		}
	};
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.reports")}</h1>
			<p className="text-sm text-deep-brown/70">{t("admin.noAccountingProfit")}</p>
			<div className="flex flex-wrap gap-3">
				<Field label={t("admin.from")}>
					<input className={inputClass} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
				</Field>
				<Field label={t("admin.to")}>
					<input className={inputClass} type="date" value={to} onChange={(e) => setTo(e.target.value)} />
				</Field>
				<div className="flex items-end">
					<Button type="button" onClick={() => void onCsv()}>
						{t("admin.exportCsv")}
					</Button>
				</div>
			</div>
			{exportError ? <p className="text-sm text-rose-brown">{exportError}</p> : null}
			{query.data ? (
				<div className="grid gap-3 md:grid-cols-2">
					{(
						[
							["cashCollectedPiasters", "Cash collected"],
							["refundsPiasters", "Refunds"],
							["expensesPiasters", "Expenses"],
							["netOperatingCashSurplusPiasters", "Operating surplus"],
							["earnedRevenuePiasters", "Earned revenue"],
						] as const
					).map(([key, label]) => (
						<Panel key={key}>
							<p className="text-xs uppercase tracking-wide text-deep-brown/55">{label}</p>
							<p className="mt-1 text-2xl font-medium">
								{typeof query.data[key] === "number"
									? `${egpFromPiasters(query.data[key] as number)} ${t("book.egp")}`
									: String(query.data[key] ?? "—")}
							</p>
						</Panel>
					))}
				</div>
			) : null}
			<pre className="overflow-auto rounded-xl bg-white/60 p-3 text-xs">
				{JSON.stringify(query.data, null, 2)}
			</pre>
		</section>
	);
}

export function AdminHubOverviewExtras() {
	const { t } = useTranslation();
	const getToken = useToken();
	const appointments = useQuery({
		queryKey: ["admin-appointments", "pending_approval"],
		queryFn: () =>
			adminJson<{ appointments: unknown[] }>("/api/admin/appointments?status=pending_approval", getToken),
	});
	const inventory = useQuery({
		queryKey: ["admin-inventory"],
		queryFn: () =>
			adminJson<{ items: Array<{ quantityOnHand: number }> }>("/api/admin/inventory", getToken),
	});
	const audit = useQuery({
		queryKey: ["admin-audit"],
		queryFn: () =>
			adminJson<{ logs: Array<{ action: string; createdAt: string }> }>("/api/admin/audit", getToken),
	});
	const lowStock = (inventory.data?.items ?? []).filter((item) => item.quantityOnHand <= 2).length;
	const links = [
		{ to: "/admin/appointments", label: t("admin.appointments") },
		{ to: "/admin/customers", label: t("admin.customers") },
		{ to: "/admin/inventory", label: t("admin.inventory") },
		{ to: "/admin/finance", label: t("admin.finance") },
		{ to: "/admin/reports", label: t("admin.reports") },
		{ to: "/admin/audit", label: t("admin.audit") },
		{ to: "/admin/settings", label: t("admin.settings") },
	];
	return (
		<div className="mt-6 space-y-4">
			<div className="grid gap-3 sm:grid-cols-3">
				<Panel>
					<p className="text-xs uppercase text-deep-brown/55">{t("admin.pendingApprovals")}</p>
					<p className="mt-1 text-3xl">{appointments.data?.appointments.length ?? "—"}</p>
				</Panel>
				<Panel>
					<p className="text-xs uppercase text-deep-brown/55">{t("admin.lowStock")}</p>
					<p className="mt-1 text-3xl">{inventory.isPending ? "—" : lowStock}</p>
				</Panel>
				<Panel>
					<p className="text-xs uppercase text-deep-brown/55">{t("admin.recentActions")}</p>
					<p className="mt-1 text-sm">
						{audit.data?.logs[0]
							? `${audit.data.logs[0].action} · ${new Date(audit.data.logs[0].createdAt).toLocaleString()}`
							: t("admin.empty")}
					</p>
				</Panel>
			</div>
			<div className="flex flex-wrap gap-2">
				{links.map((link) => (
					<Link
						key={link.to}
						to={link.to}
						className="rounded-full border border-nude px-3 py-1.5 text-sm hover:bg-nude/40"
					>
						{link.label}
					</Link>
				))}
			</div>
		</div>
	);
}

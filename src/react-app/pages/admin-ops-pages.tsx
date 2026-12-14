import { useAuth } from "@clerk/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { adminJson, egpFromPiasters } from "@/lib/admin-api";
import { parseSpreadsheet } from "@/lib/spreadsheet";

function useToken() {
	const { getToken } = useAuth();
	return getToken;
}

const inputClass = "w-full rounded-xl border border-nude bg-white px-3 py-2 text-sm";

/** Build Africa/Cairo (+02) ISO from date + time fields. */
function cairoIso(date: string, time: string) {
	const hhmm = time.length === 5 ? time : `${time}:00`.slice(0, 5);
	return `${date}T${hhmm}:00+02:00`;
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
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const [q, setQ] = useState("");
	const [name, setName] = useState("");
	const [phone, setPhone] = useState("");
	const [notes, setNotes] = useState("");
	const [error, setError] = useState("");
	const query = useQuery({
		queryKey: ["customers", q],
		queryFn: () =>
			adminJson<{
				customers: Array<{ id: string; displayName: string; phone: string | null; notes: string | null }>;
			}>(`/api/admin/customers?q=${encodeURIComponent(q)}`, getToken),
	});
	const create = useMutation({
		mutationFn: () =>
			adminJson<{ customer: { id: string } }>("/api/admin/customers", getToken, {
				method: "POST",
				body: JSON.stringify({
					displayName: name.trim(),
					phone: phone.trim(),
					notes: notes.trim() || undefined,
					acquisitionSource: "legacy",
				}),
			}),
		onSuccess: (data) => {
			setName("");
			setPhone("");
			setNotes("");
			setError("");
			void queryClient.invalidateQueries({ queryKey: ["customers"] });
			navigate(`/admin/customers/${data.customer.id}`);
		},
		onError: (err) => {
			const message = err instanceof Error ? err.message : "create_failed";
			setError(message.includes("409") ? t("admin.duplicatePhone") : message);
		},
	});
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.passport")}</h1>
			<p className="text-sm text-deep-brown/70">{t("admin.passportHelp")}</p>
			<input
				className={inputClass}
				placeholder={t("admin.searchCustomers")}
				value={q}
				onChange={(event) => setQ(event.target.value)}
			/>
			<div className="rounded-2xl border border-nude bg-white/55 p-4">
				<h2 className="mb-3 font-medium">{t("admin.addOldCustomer")}</h2>
				<form
					className="grid gap-3 md:grid-cols-2"
					onSubmit={(event) => {
						event.preventDefault();
						if (!name.trim() || !phone.trim()) {
							setError(t("admin.customerRequired"));
							return;
						}
						create.mutate();
					}}
				>
					<input
						className={inputClass}
						value={name}
						onChange={(e) => setName(e.target.value)}
						placeholder={t("book.name")}
						required
					/>
					<input
						className={inputClass}
						value={phone}
						onChange={(e) => setPhone(e.target.value)}
						placeholder={t("book.phone")}
						required
					/>
					<textarea
						className={`${inputClass} md:col-span-2`}
						rows={2}
						value={notes}
						onChange={(e) => setNotes(e.target.value)}
						placeholder={t("admin.notes")}
					/>
					<div className="md:col-span-2 flex flex-wrap items-center gap-3">
						<Button type="submit" disabled={create.isPending}>
							{t("admin.createAndAddHistory")}
						</Button>
						<Link to="/admin/import" className="text-sm underline">
							{t("admin.bulkImportLink")}
						</Link>
					</div>
					{error ? <p className="md:col-span-2 text-sm text-rose-brown">{error}</p> : null}
				</form>
			</div>
			<ul className="space-y-2">
				{(query.data?.customers ?? []).map((customer) => (
					<li key={customer.id}>
						<Link
							className="block rounded-xl border border-nude bg-white/50 px-3 py-2 hover:bg-nude/30"
							to={`/admin/customers/${customer.id}`}
						>
							<span className="font-medium">{customer.displayName}</span>
							<span className="ms-2 text-sm text-deep-brown/65">{customer.phone}</span>
						</Link>
					</li>
				))}
			</ul>
		</section>
	);
}

type HistoryRow = {
	id: string;
	startsAt: string;
	status: string;
	unitPricePiasters: number;
	publicRef: string;
	source: string;
	notes: string | null;
	serviceNameAr: string;
	serviceNameEn: string;
};

type PaymentRow = {
	id: string;
	amountPiasters: number;
	method: string;
	status: string;
	collectedOn: string | null;
	appointmentId: string | null;
	notes: string | null;
};

export function AdminCustomerDetailPage() {
	const { id } = useParams();
	const { t, i18n } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const query = useQuery({
		queryKey: ["customer", id],
		enabled: Boolean(id),
		queryFn: () =>
			adminJson<{
				customer: {
					id: string;
					displayName: string;
					phone: string | null;
					email: string | null;
					notes: string | null;
				};
				history: HistoryRow[];
				payments: PaymentRow[];
			}>(`/api/admin/customers/${id}`, getToken),
	});
	const services = useQuery({
		queryKey: ["admin-services"],
		queryFn: () =>
			adminJson<{
				services: Array<{ id: string; nameEn: string; nameAr: string; currentPricePiasters: number }>;
			}>("/api/admin/services", getToken),
	});

	const [notes, setNotes] = useState<string | null>(null);
	const [serviceId, setServiceId] = useState("");
	const [visitDate, setVisitDate] = useState("");
	const [visitTime, setVisitTime] = useState("14:00");
	const [priceEgp, setPriceEgp] = useState("");
	const [paidEgp, setPaidEgp] = useState("");
	const [payMethod, setPayMethod] = useState("cash");
	const [visitNotes, setVisitNotes] = useState("");
	const [formError, setFormError] = useState("");

	const customer = query.data?.customer;
	const noteValue = notes ?? customer?.notes ?? "";

	const saveNotes = useMutation({
		mutationFn: () =>
			adminJson(`/api/admin/customers/${id}`, getToken, {
				method: "PATCH",
				body: JSON.stringify({ notes: noteValue }),
			}),
		onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["customer", id] }),
	});

	const addHistory = useMutation({
		mutationFn: () =>
			adminJson(`/api/admin/customers/${id}/history`, getToken, {
				method: "POST",
				body: JSON.stringify({
					serviceId,
					startsAt: cairoIso(visitDate, visitTime),
					unitPriceEgp: priceEgp ? Number(priceEgp) : undefined,
					status: "completed",
					notes: visitNotes || undefined,
					payment: paidEgp
						? {
								amountEgp: Number(paidEgp),
								method: payMethod,
								collectedOn: visitDate,
						  }
						: undefined,
				}),
			}),
		onSuccess: () => {
			setServiceId("");
			setVisitDate("");
			setPriceEgp("");
			setPaidEgp("");
			setVisitNotes("");
			setFormError("");
			void queryClient.invalidateQueries({ queryKey: ["customer", id] });
		},
		onError: (err) => setFormError(err instanceof Error ? err.message : "failed"),
	});

	if (query.isPending) return <p>{t("admin.loading")}</p>;
	if (!customer) return <p>{t("admin.empty")}</p>;

	return (
		<section className="space-y-6">
			<div>
				<Link to="/admin/customers" className="text-sm underline">
					{t("admin.customers")}
				</Link>
				<h1 className="mt-2 font-serif text-4xl">{customer.displayName}</h1>
				<p className="text-sm text-deep-brown/70">
					{customer.phone}
					{customer.email ? ` · ${customer.email}` : ""}
				</p>
			</div>

			<div className="rounded-2xl border border-nude bg-white/55 p-4 space-y-2">
				<label className="block text-sm text-deep-brown/70">{t("admin.notes")}</label>
				<textarea
					className={inputClass}
					rows={3}
					value={noteValue}
					onChange={(e) => setNotes(e.target.value)}
				/>
				<Button type="button" variant="outline" onClick={() => saveNotes.mutate()} disabled={saveNotes.isPending}>
					{t("admin.saveNotes")}
				</Button>
			</div>

			<div className="rounded-2xl border border-nude bg-white/55 p-4 space-y-3">
				<h2 className="font-medium">{t("admin.addHistoryVisit")}</h2>
				<p className="text-sm text-deep-brown/65">{t("admin.addHistoryHelp")}</p>
				<form
					className="grid gap-3 md:grid-cols-2"
					onSubmit={(e) => {
						e.preventDefault();
						if (!serviceId || !visitDate || !visitTime) {
							setFormError(t("admin.historyRequired"));
							return;
						}
						addHistory.mutate();
					}}
				>
					<select
						className={inputClass}
						value={serviceId}
						onChange={(e) => {
							setServiceId(e.target.value);
							const svc = services.data?.services.find((s) => s.id === e.target.value);
							if (svc && !priceEgp) {
								setPriceEgp(egpFromPiasters(svc.currentPricePiasters));
								setPaidEgp(egpFromPiasters(svc.currentPricePiasters));
							}
						}}
						required
					>
						<option value="">{t("admin.selectService")}</option>
						{(services.data?.services ?? []).map((s) => (
							<option key={s.id} value={s.id}>
								{i18n.language === "ar" ? s.nameAr : s.nameEn}
							</option>
						))}
					</select>
					<input
						className={inputClass}
						type="date"
						value={visitDate}
						onChange={(e) => setVisitDate(e.target.value)}
						required
					/>
					<input
						className={inputClass}
						type="time"
						value={visitTime}
						onChange={(e) => setVisitTime(e.target.value)}
						required
					/>
					<input
						className={inputClass}
						type="number"
						step="0.01"
						min="0"
						placeholder={t("admin.priceEgp")}
						value={priceEgp}
						onChange={(e) => setPriceEgp(e.target.value)}
					/>
					<input
						className={inputClass}
						type="number"
						step="0.01"
						min="0"
						placeholder={t("admin.amountPaidEgp")}
						value={paidEgp}
						onChange={(e) => setPaidEgp(e.target.value)}
					/>
					<select className={inputClass} value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
						{["cash", "instapay", "vodafone_cash", "bank_transfer", "card", "other"].map((m) => (
							<option key={m} value={m}>
								{m}
							</option>
						))}
					</select>
					<textarea
						className={`${inputClass} md:col-span-2`}
						rows={2}
						placeholder={t("admin.visitNotes")}
						value={visitNotes}
						onChange={(e) => setVisitNotes(e.target.value)}
					/>
					<div className="md:col-span-2">
						<Button type="submit" disabled={addHistory.isPending}>
							{t("admin.saveHistoryVisit")}
						</Button>
						{formError ? <p className="mt-2 text-sm text-rose-brown">{formError}</p> : null}
					</div>
				</form>
			</div>

			<div className="space-y-2">
				<h2 className="font-medium">{t("admin.visitHistory")}</h2>
				{(query.data?.history ?? []).length === 0 ? (
					<p className="text-sm text-deep-brown/60">{t("admin.noHistory")}</p>
				) : (
					<ul className="space-y-2">
						{(query.data?.history ?? []).map((row) => (
							<li key={row.id} className="rounded-xl border border-nude bg-white/50 p-3 text-sm">
								<p className="font-medium">
									{i18n.language === "ar" ? row.serviceNameAr : row.serviceNameEn}
								</p>
								<p className="text-deep-brown/70">
									{new Date(row.startsAt).toLocaleString(i18n.language === "ar" ? "ar-EG" : "en-GB", {
										timeZone: "Africa/Cairo",
									})}{" "}
									· {row.status} · {egpFromPiasters(row.unitPricePiasters)} EGP · {row.source}
								</p>
								{row.notes ? <p className="mt-1 text-deep-brown/60">{row.notes}</p> : null}
							</li>
						))}
					</ul>
				)}
			</div>

			<div className="space-y-2">
				<h2 className="font-medium">{t("admin.paymentHistory")}</h2>
				{(query.data?.payments ?? []).length === 0 ? (
					<p className="text-sm text-deep-brown/60">{t("admin.noPayments")}</p>
				) : (
					<ul className="space-y-2">
						{(query.data?.payments ?? []).map((row) => (
							<li key={row.id} className="rounded-xl border border-nude bg-white/50 p-3 text-sm">
								{egpFromPiasters(row.amountPiasters)} EGP · {row.method} · {row.status}
								{row.collectedOn ? ` · ${row.collectedOn}` : ""}
								{row.notes ? ` · ${row.notes}` : ""}
							</li>
						))}
					</ul>
				)}
			</div>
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
	const [batchId, setBatchId] = useState("");
	const [status, setStatus] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");

	const onFile = async (file: File) => {
		setBusy(true);
		setError("");
		setStatus("");
		try {
			const rows = await parseSpreadsheet(file);
			if (!rows.length) {
				setError(t("admin.importEmpty"));
				return;
			}
			const result = await adminJson<{ batchId: string; duplicates: number; errors: number }>(
				"/api/admin/import/preview",
				getToken,
				{ method: "POST", body: JSON.stringify({ filename: file.name, rows }) },
			);
			setBatchId(result.batchId);
			setStatus(
				t("admin.importPreviewReady", {
					count: rows.length,
					duplicates: result.duplicates,
					errors: result.errors,
				}),
			);
		} catch (err) {
			setError(err instanceof Error ? err.message : "preview_failed");
		} finally {
			setBusy(false);
		}
	};

	const onApply = async () => {
		if (!batchId) return;
		setBusy(true);
		setError("");
		try {
			let done = false;
			let totalApplied = 0;
			let totalSkipped = 0;
			while (!done) {
				const result = await adminJson<{ applied: number; skipped: number; done: boolean }>(
					`/api/admin/import/${batchId}/apply`,
					getToken,
					{ method: "POST" },
				);
				totalApplied += result.applied;
				totalSkipped += result.skipped;
				done = result.done || (result.applied === 0 && result.skipped === 0);
			}
			setStatus(t("admin.importApplied", { applied: totalApplied, skipped: totalSkipped }));
		} catch (err) {
			setError(err instanceof Error ? err.message : "apply_failed");
		} finally {
			setBusy(false);
		}
	};

	const onRollback = async () => {
		if (!batchId) return;
		setBusy(true);
		setError("");
		try {
			await adminJson(`/api/admin/import/${batchId}/rollback`, getToken, { method: "POST" });
			setStatus(t("admin.importRolledBack"));
		} catch (err) {
			setError(err instanceof Error ? err.message : "rollback_failed");
		} finally {
			setBusy(false);
		}
	};

	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.import")}</h1>
			<p className="max-w-2xl text-sm text-deep-brown/75">{t("admin.importHelp")}</p>
			<p className="text-sm text-deep-brown/65">{t("admin.importColumns")}</p>
			<div className="flex flex-wrap gap-3 text-sm">
				<a className="underline" href="/templates/customers-import.csv" download>
					{t("admin.downloadTemplate")}
				</a>
				<Link className="underline" to="/admin/customers">
					{t("admin.addOneByOne")}
				</Link>
			</div>
			<input
				type="file"
				accept=".csv,.tsv"
				disabled={busy}
				onChange={(event) => {
					const file = event.target.files?.[0];
					if (file) void onFile(file);
				}}
			/>
			{status ? <p className="rounded-xl bg-white/60 px-3 py-2 text-sm">{status}</p> : null}
			{error ? <p className="text-sm text-rose-brown">{error}</p> : null}
			{batchId ? (
				<div className="flex flex-wrap gap-2">
					<Button type="button" onClick={() => void onApply()} disabled={busy}>
						{t("admin.applyImport")}
					</Button>
					<Button type="button" variant="outline" onClick={() => void onRollback()} disabled={busy}>
						{t("admin.rollbackImport")}
					</Button>
				</div>
			) : null}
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
	const { t } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const [before, setBefore] = useState<string>();
	const [after, setAfter] = useState<string>();
	const [pos, setPos] = useState(50);
	const [placement, setPlacement] = useState<"home" | "gallery" | "banner" | "service">("gallery");
	const objects = useQuery({
		queryKey: ["admin-media-objects"],
		queryFn: () =>
			adminJson<{
				objects: Array<{ id: string; objectKey: string; purpose: string; url: string }>;
			}>("/api/admin/media/objects", getToken),
	});
	const placements = useQuery({
		queryKey: ["photo-placements"],
		queryFn: () =>
			adminJson<{ settings: Record<string, unknown> }>("/api/admin/settings", getToken).then(
				(data) =>
					(data.settings["photo.placements"] as {
						home?: string[];
						gallery?: string[];
						banner?: string[];
					}) ?? { home: [], gallery: [], banner: [] },
			),
	});
	const savePlacement = useMutation({
		mutationFn: (next: { home?: string[]; gallery?: string[]; banner?: string[] }) =>
			adminJson("/api/admin/settings/photo.placements", getToken, {
				method: "PUT",
				body: JSON.stringify({ value: next }),
			}),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["photo-placements"] }),
	});
	const upload = async (file: File) => {
		const { prepareImage } = await import("@/lib/image-prepare");
		const prepared = await prepareImage(file);
		const form = new FormData();
		form.set("file", prepared.file);
		form.set("thumb", prepared.thumb);
		form.set("storage", "public");
		form.set("purpose", placement === "banner" ? "banner" : placement === "service" ? "service" : "other");
		const token = await getToken();
		const headers = new Headers();
		if (token) headers.set("Authorization", `Bearer ${token}`);
		const response = await fetch("/api/admin/media/upload", { method: "POST", headers, body: form });
		if (!response.ok) throw new Error("upload_failed");
		const json = (await response.json()) as { key: string };
		const current = placements.data ?? { home: [], gallery: [], banner: [] };
		const bucket = placement === "home" ? "home" : placement === "banner" ? "banner" : "gallery";
		const list = [...(current[bucket] ?? []), json.key];
		await savePlacement.mutateAsync({ ...current, [bucket]: list });
		void queryClient.invalidateQueries({ queryKey: ["admin-media-objects"] });
	};
	const toggleIn = (area: "home" | "gallery" | "banner", key: string) => {
		const current = placements.data ?? { home: [], gallery: [], banner: [] };
		const list = new Set(current[area] ?? []);
		if (list.has(key)) list.delete(key);
		else list.add(key);
		savePlacement.mutate({ ...current, [area]: [...list] });
	};
	return (
		<section className="space-y-6">
			<div>
				<h1 className="font-serif text-4xl">{t("admin.photos")}</h1>
				<p className="mt-2 text-sm text-deep-brown/70">{t("admin.photosHelp")}</p>
			</div>
			<div className="rounded-2xl border border-nude bg-white/55 p-4 space-y-3">
				<h2 className="font-medium">{t("admin.uploadToPlacement")}</h2>
				<select
					className="rounded-xl border border-nude px-3 py-2 text-sm"
					value={placement}
					onChange={(e) => setPlacement(e.target.value as typeof placement)}
				>
					<option value="gallery">Gallery page</option>
					<option value="home">Home strip</option>
					<option value="banner">Hero banner</option>
					<option value="service">Service image</option>
				</select>
				<input
					type="file"
					accept="image/*"
					onChange={(e) => {
						const file = e.target.files?.[0];
						if (file) void upload(file);
					}}
				/>
			</div>
			<div className="rounded-2xl border border-nude bg-white/55 p-4 space-y-3">
				<h2 className="font-medium">{t("admin.photoLibrary")}</h2>
				<ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
					{(objects.data?.objects ?? [])
						.filter((o) => o.url.startsWith("/cdn/"))
						.map((obj) => (
							<li key={obj.id} className="rounded-xl border border-nude/70 p-2 text-xs">
								<img src={obj.url} alt="" className="mb-2 aspect-square w-full rounded-lg object-cover" />
								<p className="truncate">{obj.objectKey}</p>
								<p className="text-deep-brown/55">{obj.purpose}</p>
								<div className="mt-2 flex flex-wrap gap-1">
									{(["home", "gallery", "banner"] as const).map((area) => {
										const on = (placements.data?.[area] ?? []).includes(obj.objectKey);
										return (
											<button
												key={area}
												type="button"
												className={`rounded-lg px-2 py-1 ${on ? "bg-nude" : "border border-nude"}`}
												onClick={() => toggleIn(area, obj.objectKey)}
											>
												{area}
											</button>
										);
									})}
								</div>
							</li>
						))}
				</ul>
			</div>
			<div className="rounded-2xl border border-nude bg-white/55 p-4 space-y-3">
				<h2 className="font-medium">Before / after preview</h2>
				<p className="text-sm text-deep-brown/70">Private comparison tool for studio use.</p>
				<div className="flex gap-2">
					<input
						type="file"
						accept="image/*"
						onChange={(e) => {
							const file = e.target.files?.[0];
							if (file) setBefore(URL.createObjectURL(file));
						}}
					/>
					<input
						type="file"
						accept="image/*"
						onChange={(e) => {
							const file = e.target.files?.[0];
							if (file) setAfter(URL.createObjectURL(file));
						}}
					/>
				</div>
				{before && after ? (
					<div className="relative h-80 overflow-hidden rounded-2xl">
						<img src={after} alt="" className="absolute inset-0 h-full w-full object-cover" />
						<img
							src={before}
							alt=""
							className="absolute inset-0 h-full object-cover"
							style={{ width: `${pos}%` }}
						/>
						<input
							type="range"
							className="absolute inset-x-8 bottom-3"
							value={pos}
							onChange={(event) => setPos(Number(event.target.value))}
						/>
					</div>
				) : null}
			</div>
		</section>
	);
}

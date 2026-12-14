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
import { parseSpreadsheet } from "@/lib/spreadsheet";

function useToken() {
	const { getToken } = useAuth();
	return getToken;
}

const inputClass = "w-full rounded-xl border border-nude bg-white px-3 py-2 text-sm";
const REASONS = [
	"Client request",
	"Studio capacity",
	"Late arrival / no-show policy",
	"Health / aftercare",
	"Payment issue",
	"Other",
] as const;

function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
	return (
		<div className={`rounded-2xl border border-nude bg-white/55 p-4 ${className}`}>{children}</div>
	);
}

function PieChart({
	slices,
}: {
	slices: Array<{ label: string; value: number; color: string }>;
}) {
	const total = slices.reduce((sum, s) => sum + s.value, 0) || 1;
	let angle = 0;
	const paths = slices.map((slice) => {
		const portion = slice.value / total;
		const start = angle;
		angle += portion * Math.PI * 2;
		const x1 = 50 + 40 * Math.cos(start);
		const y1 = 50 + 40 * Math.sin(start);
		const x2 = 50 + 40 * Math.cos(angle);
		const y2 = 50 + 40 * Math.sin(angle);
		const large = portion > 0.5 ? 1 : 0;
		return (
			<path
				key={slice.label}
				d={`M50 50 L${x1} ${y1} A40 40 0 ${large} 1 ${x2} ${y2} Z`}
				fill={slice.color}
			/>
		);
	});
	return (
		<div className="flex flex-wrap items-center gap-4">
			<svg viewBox="0 0 100 100" className="h-36 w-36">
				{paths}
			</svg>
			<ul className="space-y-1 text-sm">
				{slices.map((s) => (
					<li key={s.label} className="flex items-center gap-2">
						<span className="inline-block size-2.5 rounded-sm" style={{ background: s.color }} />
						{s.label}: {egpFromPiasters(s.value)} EGP
					</li>
				))}
			</ul>
		</div>
	);
}

function BarChart({ points }: { points: Array<{ day: string; cash: number }> }) {
	const max = Math.max(1, ...points.map((p) => p.cash));
	return (
		<div className="flex h-40 items-end gap-1">
			{points.map((p) => (
				<div key={p.day} className="flex flex-1 flex-col items-center gap-1">
					<div
						className="w-full rounded-t bg-rose-brown/80"
						style={{ height: `${Math.max(4, (p.cash / max) * 100)}%` }}
						title={`${p.day}: ${egpFromPiasters(p.cash)} EGP`}
					/>
					<span className="text-[9px] text-deep-brown/50">{p.day.slice(8)}</span>
				</div>
			))}
		</div>
	);
}

type OverviewData = {
	today: string;
	stats: {
		confirmedToday: number;
		pendingToday: number;
		rescheduleRequests: number;
		todaysTotal: number;
	};
	todaysAppointments: Array<{
		id: string;
		startsAt: string;
		status: string;
		publicRef: string;
		customerName: string;
		serviceNameEn: string;
	}>;
	rescheduleRequests: Array<{
		id: string;
		startsAt: string;
		publicRef: string;
		notes: string | null;
		customerName: string;
		customerPhone: string | null;
		serviceNameEn: string;
		serviceId?: string;
	}>;
	tasks: {
		followUps: Array<{
			id: string;
			dueAt: string;
			customerName: string;
			customerPhone: string | null;
			channel: string;
		}>;
		waitlist: Array<{
			id: string;
			customerName: string;
			serviceNameEn: string;
			preferredWindow: string | null;
		}>;
	};
	cash: {
		monthCollectedPiasters: number;
		monthExpensesPiasters: number;
		monthSurplusPiasters: number;
		refundsPiasters: number;
		revenueByService: Array<{ slug: string; piasters: number; n: number }>;
		daily: Array<{ day: string; cash: number }>;
	};
};

export function AdminDashboardPage() {
	const { t } = useTranslation();
	const getToken = useToken();
	const query = useQuery({
		queryKey: ["admin-overview"],
		queryFn: () => adminJson<OverviewData>("/api/admin/overview", getToken),
		refetchInterval: 30_000,
	});
	const data = query.data;
	const pie = useMemo(() => {
		const cash = data?.cash;
		if (!cash) return [];
		return [
			{ label: "Collected", value: cash.monthCollectedPiasters, color: "#C4A094" },
			{ label: "Expenses", value: cash.monthExpensesPiasters, color: "#3A2F2C" },
			{ label: "Refunds", value: cash.refundsPiasters, color: "#E8D9CF" },
		].filter((s) => s.value > 0);
	}, [data]);

	return (
		<section className="space-y-6">
			<div>
				<h1 className="font-serif text-4xl">{t("admin.overview")}</h1>
				<p className="mt-1 text-sm text-deep-brown/70">{t("admin.overviewHelp")}</p>
			</div>
			<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
				{[
					{
						label: t("admin.statConfirmedToday"),
						value: data?.stats.confirmedToday ?? "—",
						to: "/admin/appointments?status=confirmed",
					},
					{
						label: t("admin.statPendingToday"),
						value: data?.stats.pendingToday ?? "—",
						to: "/admin/appointments?status=pending_approval",
					},
					{
						label: t("admin.statReschedule"),
						value: data?.stats.rescheduleRequests ?? "—",
						to: "/admin/appointments?queue=reschedule",
					},
					{
						label: t("admin.statMonthCash"),
						value: data
							? `${egpFromPiasters(data.cash.monthCollectedPiasters)} EGP`
							: "—",
						to: "/admin/reports",
					},
				].map((card) => (
					<Link key={card.label} to={card.to}>
						<Panel className="transition hover:border-champagne">
							<p className="text-xs uppercase tracking-wide text-deep-brown/55">{card.label}</p>
							<p className="mt-2 font-serif text-3xl">{card.value}</p>
						</Panel>
					</Link>
				))}
			</div>

			<div className="grid gap-4 lg:grid-cols-2">
				<Panel>
					<div className="mb-3 flex items-center justify-between">
						<h2 className="font-medium">{t("admin.cashFlow")}</h2>
						<Link to="/admin/reports" className="text-sm underline">
							{t("admin.reports")}
						</Link>
					</div>
					{data?.cash.daily?.length ? <BarChart points={data.cash.daily} /> : (
						<p className="text-sm text-deep-brown/60">{t("admin.empty")}</p>
					)}
				</Panel>
				<Panel>
					<h2 className="mb-3 font-medium">{t("admin.cashMix")}</h2>
					{pie.length ? <PieChart slices={pie} /> : (
						<p className="text-sm text-deep-brown/60">{t("admin.empty")}</p>
					)}
				</Panel>
			</div>

			<div className="grid gap-4 lg:grid-cols-2">
				<Panel>
					<div className="mb-3 flex items-center justify-between">
						<h2 className="font-medium">{t("admin.rescheduleQueue")}</h2>
						<Link to="/admin/appointments?queue=reschedule" className="text-sm underline">
							{t("admin.open")}
						</Link>
					</div>
					<ul className="space-y-2 text-sm">
						{(data?.rescheduleRequests ?? []).slice(0, 5).map((row) => (
							<li key={row.id} className="rounded-xl border border-nude/70 px-3 py-2">
								<p className="font-medium">
									{row.customerName} · {row.publicRef}
								</p>
								<p className="text-deep-brown/65">
									{row.serviceNameEn} ·{" "}
									{new Date(row.startsAt).toLocaleString(undefined, { timeZone: "Africa/Cairo" })}
								</p>
							</li>
						))}
						{!(data?.rescheduleRequests.length) ? (
							<p className="text-deep-brown/60">{t("admin.noReschedule")}</p>
						) : null}
					</ul>
				</Panel>
				<Panel>
					<h2 className="mb-3 font-medium">{t("admin.taskList")}</h2>
					<ul className="space-y-2 text-sm">
						{(data?.tasks.followUps ?? []).slice(0, 4).map((task) => (
							<li key={task.id}>
								Follow-up · {task.customerName} ·{" "}
								{new Date(task.dueAt).toLocaleDateString()} · {task.channel}
							</li>
						))}
						{(data?.tasks.waitlist ?? []).slice(0, 4).map((task) => (
							<li key={task.id}>
								Waitlist · {task.customerName} · {task.serviceNameEn}
								{task.preferredWindow ? ` · ${task.preferredWindow}` : ""}
							</li>
						))}
						{!(data?.tasks.followUps.length || data?.tasks.waitlist.length) ? (
							<p className="text-deep-brown/60">{t("admin.noTasks")}</p>
						) : null}
					</ul>
					<div className="mt-3 flex flex-wrap gap-2 text-sm">
						<Link className="underline" to="/admin/follow-ups">
							{t("admin.followups")}
						</Link>
						<Link className="underline" to="/admin/waitlist">
							{t("admin.waitlist")}
						</Link>
					</div>
				</Panel>
			</div>

			<Panel>
				<h2 className="mb-3 font-medium">{t("admin.todaysSessions")}</h2>
				<ul className="space-y-2 text-sm">
					{(data?.todaysAppointments ?? []).map((row) => (
						<li key={row.id} className="flex flex-wrap justify-between gap-2 border-b border-nude/40 py-2">
							<span>
								{new Date(row.startsAt).toLocaleTimeString(undefined, {
									timeZone: "Africa/Cairo",
									timeStyle: "short",
								})}{" "}
								· {row.customerName} · {row.serviceNameEn}
							</span>
							<span className="text-deep-brown/60">{row.status}</span>
						</li>
					))}
					{!(data?.todaysAppointments.length) ? (
						<p className="text-deep-brown/60">{t("admin.empty")}</p>
					) : null}
				</ul>
			</Panel>
		</section>
	);
}

type ApptRow = {
	id: string;
	startsAt: string;
	status: string;
	publicRef: string;
	customerName: string;
	customerPhone: string | null;
	serviceNameAr: string;
	serviceNameEn: string;
	unitPricePiasters: number;
	notes?: string | null;
	serviceId?: string;
};

export function AdminAppointmentsControlPage() {
	const { t, i18n } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const params = new URLSearchParams(window.location.search);
	const [status, setStatus] = useState(params.get("status") ?? "");
	const [queue, setQueue] = useState(params.get("queue") ?? "");
	const [active, setActive] = useState<ApptRow | null>(null);
	const [nextStatus, setNextStatus] = useState("");
	const [reason, setReason] = useState("");
	const [date, setDate] = useState("");
	const [slot, setSlot] = useState("");
	const [error, setError] = useState("");

	const listQuery = useQuery({
		queryKey: ["admin-appointments", status],
		queryFn: () =>
			adminJson<{ appointments: ApptRow[] }>(
				`/api/admin/appointments${status ? `?status=${status}` : ""}`,
				getToken,
			),
	});
	const overview = useQuery({
		queryKey: ["admin-overview"],
		queryFn: () => adminJson<OverviewData>("/api/admin/overview", getToken),
		enabled: queue === "reschedule",
	});

	const services = useQuery({
		queryKey: ["admin-services"],
		queryFn: () =>
			adminJson<{ services: Array<{ id: string; nameEn: string }> }>("/api/admin/services", getToken),
	});

	const slots = useQuery({
		queryKey: ["slots", active?.id, date],
		enabled: Boolean(active && date && nextStatus === "rescheduled"),
		queryFn: async () => {
			const service =
				services.data?.services.find((s) => s.nameEn === active?.serviceNameEn) ??
				services.data?.services[0];
			if (!service) return { slots: [] as Array<{ startsAt: string }> };
			const response = await fetch(
				`/api/public/booking/slots?serviceId=${service.id}&date=${date}`,
			);
			return (await response.json()) as { slots: Array<{ startsAt: string }> };
		},
	});

	const rows =
		queue === "reschedule"
			? (overview.data?.rescheduleRequests as unknown as ApptRow[] | undefined) ?? []
			: listQuery.data?.appointments ?? [];

	const save = useMutation({
		mutationFn: async () => {
			if (!active || !nextStatus || !reason.trim()) {
				throw new Error(t("admin.actionRequired"));
			}
			const body: Record<string, unknown> = {
				status: nextStatus === "rescheduled" ? "confirmed" : nextStatus,
				reason: reason.trim(),
				clearRescheduleRequest: true,
			};
			if (nextStatus === "rescheduled") {
				if (!slot) throw new Error(t("admin.slotRequired"));
				body.startsAt = slot;
				body.status = "confirmed";
			}
			return adminJson(`/api/admin/appointments/${active.id}`, getToken, {
				method: "PATCH",
				body: JSON.stringify(body),
			});
		},
		onSuccess: () => {
			setActive(null);
			setReason("");
			setNextStatus("");
			setSlot("");
			setError("");
			void queryClient.invalidateQueries({ queryKey: ["admin-appointments"] });
			void queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
		},
		onError: (err) => setError(err instanceof Error ? err.message : "failed"),
	});

	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.appointments")}</h1>
			<p className="text-sm text-deep-brown/70">{t("admin.appointmentsHelp")}</p>
			<div className="flex flex-wrap gap-2">
				<select className={inputClass} value={status} onChange={(e) => { setStatus(e.target.value); setQueue(""); }}>
					<option value="">{t("admin.filterAll")}</option>
					{["pending_approval", "confirmed", "completed", "cancelled", "no_show", "rescheduled"].map(
						(value) => (
							<option key={value} value={value}>
								{value}
							</option>
						),
					)}
				</select>
				<Button
					type="button"
					variant={queue === "reschedule" ? "default" : "outline"}
					onClick={() => setQueue(queue === "reschedule" ? "" : "reschedule")}
				>
					{t("admin.rescheduleQueue")} ({overview.data?.stats.rescheduleRequests ?? "…"})
				</Button>
			</div>
			<ul className="space-y-3">
				{rows.map((row) => (
					<li key={row.id}>
						<Panel className="flex flex-wrap items-start justify-between gap-3">
							<div>
								<p className="font-medium">
									{i18n.language === "ar" ? row.serviceNameAr : row.serviceNameEn}
								</p>
								<p className="text-sm text-deep-brown/70">
									{row.customerName}
									{row.customerPhone ? ` · ${row.customerPhone}` : ""}
								</p>
								<p className="text-xs text-deep-brown/55">
									{row.publicRef} ·{" "}
									{new Date(row.startsAt).toLocaleString(undefined, { timeZone: "Africa/Cairo" })}{" "}
									· {egpFromPiasters(row.unitPricePiasters ?? 0)} EGP · {row.status}
								</p>
								{row.notes?.includes("RESCHEDULE_REQUEST") ? (
									<p className="mt-1 text-xs text-rose-brown">{t("admin.clientRescheduleAsk")}</p>
								) : null}
							</div>
							<Button
								type="button"
								onClick={() => {
									setActive(row);
									setNextStatus("");
									setReason("");
									setDate(row.startsAt.slice(0, 10));
								}}
							>
								{t("admin.takeAction")}
							</Button>
						</Panel>
					</li>
				))}
			</ul>

			{active ? (
				<div className="fixed inset-0 z-50 flex items-end justify-center bg-deep-brown/40 p-4 sm:items-center">
					<div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-ivory p-5 shadow-xl">
						<h2 className="font-serif text-2xl">{t("admin.takeAction")}</h2>
						<p className="mt-1 text-sm text-deep-brown/70">
							{active.publicRef} · {active.customerName}
						</p>
						<div className="mt-4 space-y-3">
							<label className="block text-sm">
								{t("admin.newStatus")}
								<select
									className={`${inputClass} mt-1`}
									value={nextStatus}
									onChange={(e) => setNextStatus(e.target.value)}
								>
									<option value="">{t("admin.selectStatus")}</option>
									<option value="confirmed">{t("admin.approveConfirm")}</option>
									<option value="cancelled">{t("book.cancel")}</option>
									<option value="completed">completed</option>
									<option value="no_show">no_show</option>
									<option value="rescheduled">{t("book.reschedule")}</option>
								</select>
							</label>
							<label className="block text-sm">
								{t("admin.reason")}
								<select
									className={`${inputClass} mt-1`}
									value={reason}
									onChange={(e) => setReason(e.target.value)}
								>
									<option value="">{t("admin.selectReason")}</option>
									{REASONS.map((r) => (
										<option key={r} value={r}>
											{r}
										</option>
									))}
								</select>
							</label>
							{nextStatus === "rescheduled" ? (
								<>
									<label className="block text-sm">
										{t("admin.date")}
										<input
											type="date"
											className={`${inputClass} mt-1`}
											value={date}
											onChange={(e) => setDate(e.target.value)}
										/>
									</label>
									<label className="block text-sm">
										{t("admin.pickSlot")}
										<select
											className={`${inputClass} mt-1`}
											value={slot}
											onChange={(e) => setSlot(e.target.value)}
										>
											<option value="">{t("admin.selectSlot")}</option>
											{(slots.data?.slots ?? []).map((s) => (
												<option key={s.startsAt} value={s.startsAt}>
													{new Date(s.startsAt).toLocaleTimeString(undefined, {
														timeZone: "Africa/Cairo",
														timeStyle: "short",
													})}
												</option>
											))}
										</select>
									</label>
								</>
							) : null}
							{error ? <p className="text-sm text-rose-brown">{error}</p> : null}
							<div className="flex gap-2">
								<Button type="button" onClick={() => save.mutate()} disabled={save.isPending}>
									{t("admin.saveAction")}
								</Button>
								<Button type="button" variant="outline" onClick={() => setActive(null)}>
									Close
								</Button>
							</div>
						</div>
					</div>
				</div>
			) : null}
		</section>
	);
}

export function AdminCalendarControlPage() {
	const { t } = useTranslation();
	const getToken = useToken();
	const [mode, setMode] = useState<"calendar" | "list">("calendar");
	const [cursor, setCursor] = useState(() => {
		const d = new Date();
		return new Date(d.getFullYear(), d.getMonth(), 1);
	});
	const from = cursor.toISOString().slice(0, 10);
	const toDate = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
	const to = toDate.toISOString().slice(0, 10);
	const query = useQuery({
		queryKey: ["calendar", from, to],
		queryFn: () =>
			adminJson<{
				appointments: Array<{
					id: string;
					startsAt: string;
					publicRef: string;
					status: string;
					customerName: string;
					serviceNameEn?: string;
				}>;
			}>(`/api/admin/calendar?view=month&from=${from}&to=${to}`, getToken),
	});
	type CalRow = {
		id: string;
		startsAt: string;
		publicRef: string;
		status: string;
		customerName: string;
		serviceNameEn?: string;
	};
	const byDay = useMemo(() => {
		const map = new Map<string, CalRow[]>();
		for (const row of query.data?.appointments ?? []) {
			const key = row.startsAt.slice(0, 10);
			const list = map.get(key) ?? [];
			list.push(row);
			map.set(key, list);
		}
		return map;
	}, [query.data]);
	const daysInMonth = toDate.getDate();
	const startWeekday = new Date(cursor.getFullYear(), cursor.getMonth(), 1).getDay();

	return (
		<section className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h1 className="font-serif text-4xl">{t("admin.calendar")}</h1>
				<div className="flex gap-2">
					<Button type="button" variant={mode === "calendar" ? "default" : "outline"} onClick={() => setMode("calendar")}>
						{t("admin.calendarView")}
					</Button>
					<Button type="button" variant={mode === "list" ? "default" : "outline"} onClick={() => setMode("list")}>
						{t("admin.listView")}
					</Button>
				</div>
			</div>
			<div className="flex items-center gap-2">
				<Button
					type="button"
					variant="outline"
					onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
				>
					←
				</Button>
				<p className="font-medium">
					{cursor.toLocaleString(undefined, { month: "long", year: "numeric" })}
				</p>
				<Button
					type="button"
					variant="outline"
					onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
				>
					→
				</Button>
			</div>
			{mode === "list" ? (
				<ul className="space-y-2">
					{(query.data?.appointments ?? []).map((row) => (
						<li key={row.id} className="rounded-xl border border-nude p-3 text-sm">
							{row.publicRef} · {row.customerName} · {row.status} ·{" "}
							{new Date(row.startsAt).toLocaleString(undefined, { timeZone: "Africa/Cairo" })}
						</li>
					))}
				</ul>
			) : (
				<div className="grid grid-cols-7 gap-1 text-sm">
					{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
						<div key={d} className="px-1 py-2 text-center text-xs text-deep-brown/55">
							{d}
						</div>
					))}
					{Array.from({ length: startWeekday }).map((_, i) => (
						<div key={`pad-${i}`} />
					))}
					{Array.from({ length: daysInMonth }).map((_, i) => {
						const day = i + 1;
						const iso = new Date(cursor.getFullYear(), cursor.getMonth(), day)
							.toISOString()
							.slice(0, 10);
						const items = byDay.get(iso) ?? [];
						return (
							<div key={iso} className="min-h-24 rounded-xl border border-nude/70 bg-white/40 p-1.5">
								<p className="text-xs font-medium">{day}</p>
								<ul className="mt-1 space-y-0.5">
									{items.slice(0, 3).map((item) => (
										<li key={item.id} className="truncate rounded bg-nude/50 px-1 text-[10px]">
											{new Date(item.startsAt).toLocaleTimeString(undefined, {
												timeZone: "Africa/Cairo",
												hour: "2-digit",
												minute: "2-digit",
											})}{" "}
											{item.customerName}
										</li>
									))}
									{items.length > 3 ? (
										<li className="text-[10px] text-deep-brown/55">+{items.length - 3}</li>
									) : null}
								</ul>
							</div>
						);
					})}
				</div>
			)}
		</section>
	);
}

export function AdminFollowUpsPage() {
	const { t } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const query = useQuery({
		queryKey: ["admin-followups"],
		queryFn: () =>
			adminJson<{
				followUps: Array<{
					id: string;
					dueAt: string;
					status: string;
					channel: string;
					customerName: string;
					customerPhone: string | null;
				}>;
				hint?: string;
			}>("/api/admin/follow-ups", getToken),
	});
	const patch = useMutation({
		mutationFn: ({ id, status }: { id: string; status: string }) =>
			adminJson(`/api/admin/follow-ups/${id}`, getToken, {
				method: "PATCH",
				body: JSON.stringify({ status }),
			}),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-followups"] }),
	});
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.followups")}</h1>
			<p className="text-sm text-deep-brown/70">{query.data?.hint ?? t("admin.followupsHelp")}</p>
			<ul className="space-y-2">
				{(query.data?.followUps ?? []).map((row) => (
					<li key={row.id}>
						<Panel className="flex flex-wrap items-center justify-between gap-2 text-sm">
							<div>
								<p className="font-medium">{row.customerName}</p>
								<p className="text-deep-brown/65">
									{new Date(row.dueAt).toLocaleString()} · {row.channel} · {row.status}
									{row.customerPhone ? ` · ${row.customerPhone}` : ""}
								</p>
							</div>
							{row.status === "scheduled" ? (
								<Button type="button" size="sm" onClick={() => patch.mutate({ id: row.id, status: "done" })}>
									{t("admin.markDone")}
								</Button>
							) : null}
						</Panel>
					</li>
				))}
			</ul>
			{!query.isPending && !(query.data?.followUps.length) ? (
				<p className="text-sm text-deep-brown/60">{t("admin.emptyCreateHint")}</p>
			) : null}
		</section>
	);
}

export function AdminWaitlistPage() {
	const { t, i18n } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const query = useQuery({
		queryKey: ["admin-waitlist"],
		queryFn: () =>
			adminJson<{
				waitlist: Array<{
					id: string;
					status: string;
					preferredWindow: string | null;
					customerName: string;
					customerPhone: string | null;
					serviceNameAr: string;
					serviceNameEn: string;
				}>;
				hint?: string;
			}>("/api/admin/waitlist", getToken),
	});
	const patch = useMutation({
		mutationFn: ({ id, status }: { id: string; status: string }) =>
			adminJson(`/api/admin/waitlist/${id}`, getToken, {
				method: "PATCH",
				body: JSON.stringify({ status }),
			}),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-waitlist"] }),
	});
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.waitlist")}</h1>
			<p className="text-sm text-deep-brown/70">{query.data?.hint ?? t("admin.waitlistHelp")}</p>
			<ul className="space-y-2">
				{(query.data?.waitlist ?? []).map((row) => (
					<li key={row.id}>
						<Panel className="flex flex-wrap items-center justify-between gap-2 text-sm">
							<div>
								<p className="font-medium">{row.customerName}</p>
								<p className="text-deep-brown/65">
									{i18n.language === "ar" ? row.serviceNameAr : row.serviceNameEn} · {row.status}
									{row.preferredWindow ? ` · ${row.preferredWindow}` : ""}
								</p>
							</div>
							<select
								className="rounded-lg border border-nude px-2 py-1"
								value={row.status}
								onChange={(e) => patch.mutate({ id: row.id, status: e.target.value })}
							>
								{["waiting", "offered", "booked", "cancelled"].map((s) => (
									<option key={s} value={s}>
										{s}
									</option>
								))}
							</select>
						</Panel>
					</li>
				))}
			</ul>
			{!query.isPending && !(query.data?.waitlist.length) ? (
				<p className="text-sm text-deep-brown/60">{t("admin.emptyCreateHint")}</p>
			) : null}
		</section>
	);
}

export function AdminNotificationsPage() {
	const { t } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const query = useQuery({
		queryKey: ["admin-notifications"],
		queryFn: () =>
			adminJson<{
				notifications: Array<{
					id: string;
					channel: string;
					kind: string;
					status: string;
					attempts: number;
					lastError: string | null;
					createdAt: string;
					payload: Record<string, unknown>;
				}>;
				summary: { queued: number; sent: number; failed: number };
			}>("/api/admin/notifications", getToken),
	});
	const process = useMutation({
		mutationFn: () =>
			adminJson("/api/admin/notifications/process", getToken, { method: "POST" }),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-notifications"] }),
	});
	return (
		<section className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h1 className="font-serif text-4xl">{t("admin.notifications")}</h1>
				<Button type="button" onClick={() => process.mutate()} disabled={process.isPending}>
					{t("admin.processQueue")}
				</Button>
			</div>
			{query.data?.summary ? (
				<p className="text-sm text-deep-brown/70">
					Queued {query.data.summary.queued} · Sent {query.data.summary.sent} · Failed{" "}
					{query.data.summary.failed}
				</p>
			) : null}
			<ul className="space-y-2">
				{(query.data?.notifications ?? []).map((n) => (
					<li key={n.id}>
						<Panel className="text-sm">
							<p className="font-medium">
								{n.kind} · {n.channel} · {n.status}
							</p>
							<p className="text-deep-brown/60">
								{new Date(n.createdAt).toLocaleString()} · attempts {n.attempts}
								{n.lastError ? ` · ${n.lastError}` : ""}
							</p>
							{n.payload?.publicRef ? (
								<p className="text-deep-brown/70">Ref {String(n.payload.publicRef)}</p>
							) : null}
						</Panel>
					</li>
				))}
			</ul>
			{!query.isPending && !(query.data?.notifications.length) ? (
				<p className="text-sm text-deep-brown/60">{t("admin.notificationsEmpty")}</p>
			) : null}
		</section>
	);
}

export function AdminInventoryControlPage() {
	const { t } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const [sku, setSku] = useState("");
	const [name, setName] = useState("");
	const [qty, setQty] = useState("0");
	const [msg, setMsg] = useState("");
	const query = useQuery({
		queryKey: ["admin-inventory"],
		queryFn: () =>
			adminJson<{ items: Array<{ id: string; sku: string; name: string; quantityOnHand: number }> }>(
				"/api/admin/inventory",
				getToken,
			),
	});
	const create = useMutation({
		mutationFn: () =>
			adminJson("/api/admin/inventory", getToken, {
				method: "POST",
				body: JSON.stringify({ sku, name, quantityOnHand: Number(qty) || 0 }),
			}),
		onSuccess: () => {
			setSku("");
			setName("");
			setQty("0");
			void queryClient.invalidateQueries({ queryKey: ["admin-inventory"] });
		},
	});
	const onUpload = async (file: File) => {
		const rows = await parseSpreadsheet(file);
		const mapped = rows.map((row) => ({
			sku: String(row.sku ?? ""),
			name: String(row.name ?? row.item ?? ""),
			quantityOnHand: Number(row.quantityOnHand ?? row.qty ?? 0),
		})).filter((r) => r.sku && r.name);
		const result = await adminJson<{ upserted: number }>("/api/admin/inventory/bulk", getToken, {
			method: "POST",
			body: JSON.stringify({ rows: mapped }),
		});
		setMsg(t("admin.bulkUpserted", { count: result.upserted }));
		void queryClient.invalidateQueries({ queryKey: ["admin-inventory"] });
	};
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.inventory")}</h1>
			<p className="text-sm text-deep-brown/70">{t("admin.inventoryUploadHelp")}</p>
			<a className="text-sm underline" href="/templates/inventory-upload.csv" download>
				{t("admin.downloadWorksheet")}
			</a>
			<input
				type="file"
				accept=".csv,.tsv"
				onChange={(e) => {
					const file = e.target.files?.[0];
					if (file) void onUpload(file);
				}}
			/>
			{msg ? <p className="text-sm">{msg}</p> : null}
			<Panel>
				<form
					className="grid gap-3 md:grid-cols-4"
					onSubmit={(e) => {
						e.preventDefault();
						create.mutate();
					}}
				>
					<input className={inputClass} placeholder="SKU" value={sku} onChange={(e) => setSku(e.target.value)} required />
					<input className={inputClass} placeholder={t("admin.itemName")} value={name} onChange={(e) => setName(e.target.value)} required />
					<input className={inputClass} type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value)} />
					<Button type="submit">{t("admin.addItem")}</Button>
				</form>
			</Panel>
			<ul className="space-y-2">
				{(query.data?.items ?? []).map((item) => (
					<li key={item.id}>
						<Panel className="flex justify-between text-sm">
							<span>
								{item.name} · {item.sku}
							</span>
							<span>{item.quantityOnHand}</span>
						</Panel>
					</li>
				))}
			</ul>
		</section>
	);
}

export function AdminRecipesPage() {
	const { t } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const [serviceId, setServiceId] = useState("");
	const [sku, setSku] = useState("");
	const [name, setName] = useState("");
	const [qty, setQty] = useState("1");
	const [msg, setMsg] = useState("");
	const services = useQuery({
		queryKey: ["admin-services"],
		queryFn: () =>
			adminJson<{ services: Array<{ id: string; slug: string; nameEn: string }> }>(
				"/api/admin/services",
				getToken,
			),
	});
	const recipes = useQuery({
		queryKey: ["admin-recipes"],
		queryFn: () =>
			adminJson<{
				recipes: Record<string, { items: Array<{ sku: string; name: string; quantity: number }> }>;
			}>("/api/admin/recipes", getToken),
	});
	const save = useMutation({
		mutationFn: async () => {
			const current = recipes.data?.recipes?.[serviceId]?.items ?? [];
			const items = [...current.filter((i) => i.sku !== sku), { sku, name, quantity: Number(qty) || 1 }];
			return adminJson(`/api/admin/recipes/${serviceId}`, getToken, {
				method: "PUT",
				body: JSON.stringify({ items }),
			});
		},
		onSuccess: () => {
			setSku("");
			setName("");
			void queryClient.invalidateQueries({ queryKey: ["admin-recipes"] });
		},
	});
	const onUpload = async (file: File) => {
		const rows = await parseSpreadsheet(file);
		const mapped = rows.map((row) => ({
			serviceSlug: String(row.serviceSlug ?? ""),
			sku: String(row.sku ?? ""),
			name: String(row.name ?? ""),
			quantity: Number(row.quantity ?? 1),
			unit: row.unit ? String(row.unit) : undefined,
		})).filter((r) => r.serviceSlug && r.sku);
		await adminJson("/api/admin/recipes/bulk", getToken, {
			method: "POST",
			body: JSON.stringify({ rows: mapped }),
		});
		setMsg(t("admin.recipesImported"));
		void queryClient.invalidateQueries({ queryKey: ["admin-recipes"] });
	};
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.recipes")}</h1>
			<p className="text-sm text-deep-brown/70">{t("admin.recipesHelp")}</p>
			<a className="text-sm underline" href="/templates/recipes-upload.csv" download>
				{t("admin.downloadWorksheet")}
			</a>
			<input
				type="file"
				accept=".csv,.tsv"
				onChange={(e) => {
					const file = e.target.files?.[0];
					if (file) void onUpload(file);
				}}
			/>
			{msg ? <p className="text-sm">{msg}</p> : null}
			<Panel>
				<form
					className="grid gap-3 md:grid-cols-5"
					onSubmit={(e) => {
						e.preventDefault();
						save.mutate();
					}}
				>
					<select className={inputClass} value={serviceId} onChange={(e) => setServiceId(e.target.value)} required>
						<option value="">{t("admin.selectService")}</option>
						{(services.data?.services ?? []).map((s) => (
							<option key={s.id} value={s.id}>
								{s.nameEn}
							</option>
						))}
					</select>
					<input className={inputClass} placeholder="SKU" value={sku} onChange={(e) => setSku(e.target.value)} required />
					<input className={inputClass} placeholder={t("admin.itemName")} value={name} onChange={(e) => setName(e.target.value)} required />
					<input className={inputClass} type="number" min={0.01} step="0.01" value={qty} onChange={(e) => setQty(e.target.value)} />
					<Button type="submit">{t("admin.saveRecipeItem")}</Button>
				</form>
			</Panel>
			{(services.data?.services ?? []).map((service) => {
				const items = recipes.data?.recipes?.[service.id]?.items ?? [];
				if (!items.length) return null;
				return (
					<Panel key={service.id}>
						<p className="font-medium">{service.nameEn}</p>
						<ul className="mt-2 space-y-1 text-sm">
							{items.map((item) => (
								<li key={item.sku}>
									{item.name} ({item.sku}) × {item.quantity}
								</li>
							))}
						</ul>
					</Panel>
				);
			})}
		</section>
	);
}

export function AdminPromotionsControlPage() {
	const { t } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const [count, setCount] = useState("10");
	const [prefix, setPrefix] = useState("GLOW");
	const [percent, setPercent] = useState("15");
	const query = useQuery({
		queryKey: ["admin-promotions"],
		queryFn: () =>
			adminJson<{
				promotions: Array<{ id: string; code: string; percentOff: number | null; amountOffPiasters: number | null; isActive: boolean }>;
			}>("/api/admin/promotions", getToken),
	});
	const generate = useMutation({
		mutationFn: () =>
			adminJson("/api/admin/promotions/generate", getToken, {
				method: "POST",
				body: JSON.stringify({
					count: Number(count) || 1,
					prefix,
					percentOff: Number(percent) || undefined,
				}),
			}),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-promotions"] }),
	});
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.promotions")}</h1>
			<p className="text-sm text-deep-brown/70">{t("admin.promoGenerateHelp")}</p>
			<Panel>
				<form
					className="grid gap-3 md:grid-cols-4"
					onSubmit={(e) => {
						e.preventDefault();
						generate.mutate();
					}}
				>
					<input className={inputClass} type="number" min={1} max={100} value={count} onChange={(e) => setCount(e.target.value)} />
					<input className={inputClass} value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="PREFIX" />
					<input className={inputClass} type="number" min={1} max={100} value={percent} onChange={(e) => setPercent(e.target.value)} />
					<Button type="submit">{t("admin.generatePromos")}</Button>
				</form>
			</Panel>
			<ul className="space-y-2">
				{(query.data?.promotions ?? []).map((p) => (
					<li key={p.id}>
						<Panel className="text-sm">
							{p.code}
							{p.percentOff != null ? ` · ${p.percentOff}%` : ""}
							{p.amountOffPiasters != null ? ` · ${egpFromPiasters(p.amountOffPiasters)} EGP` : ""}
							{p.isActive ? "" : " · inactive"}
						</Panel>
					</li>
				))}
			</ul>
		</section>
	);
}

export function AdminAuditControlPage() {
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
					userAgent: string | null;
					requestId: string | null;
					createdAt: string;
					device?: string | null;
					sessionHint?: string | null;
				}>;
				hint?: string;
			}>("/api/admin/audit", getToken),
		refetchInterval: 20_000,
	});
	return (
		<section className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h1 className="font-serif text-4xl">{t("admin.audit")}</h1>
				<Button
					type="button"
					variant="outline"
					onClick={() => void adminDownload("/api/admin/audit?format=csv", getToken, "audit-log.csv")}
				>
					{t("admin.exportCsv")}
				</Button>
			</div>
			<p className="text-sm text-deep-brown/70">{query.data?.hint ?? t("admin.auditHelp")}</p>
			<ul className="space-y-2">
				{(query.data?.logs ?? []).map((log) => (
					<li key={log.id}>
						<Panel>
							<p className="font-medium">{log.action}</p>
							<p className="text-xs text-deep-brown/60">
								{log.entityType}
								{log.entityId ? ` · ${log.entityId.slice(0, 8)}` : ""} ·{" "}
								{new Date(log.createdAt).toLocaleString()}
							</p>
							<p className="mt-1 text-xs text-deep-brown/55">
								IP {log.ip ?? "—"} · device {(log.device ?? log.userAgent ?? "—").slice(0, 80)} · session{" "}
								{(log.sessionHint ?? log.requestId ?? "—").slice(0, 24)}
							</p>
						</Panel>
					</li>
				))}
			</ul>
		</section>
	);
}

export function AdminSettingsControlPage() {
	const { t } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const query = useQuery({
		queryKey: ["admin-settings"],
		queryFn: () =>
			adminJson<{
				business: Record<string, unknown>;
				runtime: Record<string, string | boolean>;
			}>("/api/admin/settings", getToken),
	});
	const [form, setForm] = useState({
		bookingRequiresApproval: true,
		minLeadHours: 24,
		cancelBeforeHours: 24,
		defaultSlotMinutes: 60,
		publicShowPrices: true,
		whatsappNotifications: true,
	});
	useEffect(() => {
		if (!query.data) return;
		const b = query.data.business;
		setForm({
			bookingRequiresApproval: Boolean(b.bookingRequiresApproval ?? true),
			minLeadHours: Number(b.minLeadHours ?? 24),
			cancelBeforeHours: Number(b.cancelBeforeHours ?? 24),
			defaultSlotMinutes: Number(b.defaultSlotMinutes ?? 60),
			publicShowPrices: Boolean(b.publicShowPrices ?? true),
			whatsappNotifications: Boolean(b.whatsappNotifications ?? true),
		});
	}, [query.data]);

	const save = useMutation({
		mutationFn: () =>
			adminJson("/api/admin/settings/business.controls", getToken, {
				method: "PUT",
				body: JSON.stringify({ value: form }),
			}),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-settings"] }),
	});

	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.settings")}</h1>
			<p className="text-sm text-deep-brown/70">{t("admin.settingsBusinessHelp")}</p>
			{query.data?.runtime ? (
				<Panel>
					<h2 className="mb-2 text-sm uppercase tracking-wide text-rose-brown">{t("admin.runtime")}</h2>
					<dl className="grid gap-2 text-sm md:grid-cols-2">
						{Object.entries(query.data.runtime).map(([key, value]) => (
							<div key={key}>
								<dt className="text-deep-brown/55">{key}</dt>
								<dd>{String(value)}</dd>
							</div>
						))}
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
					<label className="flex items-center gap-2 text-sm md:col-span-2">
						<input
							type="checkbox"
							checked={form.bookingRequiresApproval}
							onChange={(e) => setForm({ ...form, bookingRequiresApproval: e.target.checked })}
						/>
						{t("admin.bookingRequiresApproval")}
					</label>
					<label className="flex items-center gap-2 text-sm md:col-span-2">
						<input
							type="checkbox"
							checked={form.publicShowPrices}
							onChange={(e) => setForm({ ...form, publicShowPrices: e.target.checked })}
						/>
						{t("admin.publicShowPrices")}
					</label>
					<label className="flex items-center gap-2 text-sm md:col-span-2">
						<input
							type="checkbox"
							checked={form.whatsappNotifications}
							onChange={(e) => setForm({ ...form, whatsappNotifications: e.target.checked })}
						/>
						{t("admin.whatsappNotifications")}
					</label>
					<label className="block text-sm">
						{t("admin.minLeadHours")}
						<input
							className={`${inputClass} mt-1`}
							type="number"
							value={form.minLeadHours}
							onChange={(e) => setForm({ ...form, minLeadHours: Number(e.target.value) })}
						/>
					</label>
					<label className="block text-sm">
						{t("admin.cancelBeforeHours")}
						<input
							className={`${inputClass} mt-1`}
							type="number"
							value={form.cancelBeforeHours}
							onChange={(e) => setForm({ ...form, cancelBeforeHours: Number(e.target.value) })}
						/>
					</label>
					<label className="block text-sm">
						{t("admin.defaultSlotMinutes")}
						<input
							className={`${inputClass} mt-1`}
							type="number"
							value={form.defaultSlotMinutes}
							onChange={(e) => setForm({ ...form, defaultSlotMinutes: Number(e.target.value) })}
						/>
					</label>
					<div className="md:col-span-2">
						<Button type="submit" disabled={save.isPending}>
							{t("admin.saveSettings")}
						</Button>
						{save.isSuccess ? <span className="ms-3 text-sm">{t("admin.saved")}</span> : null}
					</div>
				</form>
			</Panel>
		</section>
	);
}

export function AdminReportsCashPage() {
	const { t } = useTranslation();
	const getToken = useToken();
	const monthStart = useMemo(
		() => new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10),
		[],
	);
	const [from, setFrom] = useState(monthStart);
	const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
	const overview = useQuery({
		queryKey: ["admin-overview"],
		queryFn: () => adminJson<OverviewData>("/api/admin/overview", getToken),
	});
	const query = useQuery({
		queryKey: ["reports", from, to],
		queryFn: () =>
			adminJson<Record<string, unknown>>(`/api/admin/reports?from=${from}&to=${to}`, getToken),
	});
	const pie = [
		{
			label: "Cash",
			value: Number(query.data?.cashCollectedPiasters ?? 0),
			color: "#C4A094",
		},
		{
			label: "Expenses",
			value: Number(query.data?.expensesPiasters ?? 0),
			color: "#3A2F2C",
		},
		{
			label: "Refunds",
			value: Number(query.data?.refundsPiasters ?? 0),
			color: "#E8D9CF",
		},
	].filter((s) => s.value > 0);

	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.reports")}</h1>
			<p className="text-sm text-deep-brown/70">{t("admin.noAccountingProfit")}</p>
			<div className="flex flex-wrap gap-3">
				<input className={inputClass} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
				<input className={inputClass} type="date" value={to} onChange={(e) => setTo(e.target.value)} />
				<Button
					type="button"
					onClick={() =>
						void adminDownload(
							`/api/admin/reports?from=${from}&to=${to}&format=csv`,
							getToken,
							`cash-report-${from}_${to}.csv`,
						)
					}
				>
					{t("admin.exportCsv")}
				</Button>
			</div>
			<div className="grid gap-4 lg:grid-cols-2">
				<Panel>
					<h2 className="mb-2 font-medium">{t("admin.cashFlow")}</h2>
					{overview.data?.cash.daily?.length ? (
						<BarChart points={overview.data.cash.daily} />
					) : (
						<p className="text-sm text-deep-brown/60">{t("admin.empty")}</p>
					)}
				</Panel>
				<Panel>
					<h2 className="mb-2 font-medium">{t("admin.cashMix")}</h2>
					{pie.length ? <PieChart slices={pie} /> : <p className="text-sm">{t("admin.empty")}</p>}
				</Panel>
			</div>
			<div className="grid gap-3 sm:grid-cols-2">
				{(
					[
						["cashCollectedPiasters", "Cash collected"],
						["expensesPiasters", "Expenses"],
						["refundsPiasters", "Refunds"],
						["netOperatingCashSurplusPiasters", "Operating surplus"],
						["earnedRevenuePiasters", "Earned revenue"],
						["outstandingBalancesPiasters", "Outstanding"],
					] as const
				).map(([key, label]) => (
					<Panel key={key}>
						<p className="text-xs uppercase text-deep-brown/55">{label}</p>
						<p className="mt-1 text-2xl">
							{typeof query.data?.[key] === "number"
								? `${egpFromPiasters(query.data[key] as number)} EGP`
								: "—"}
						</p>
					</Panel>
				))}
			</div>
		</section>
	);
}

// silence unused import if tree-shaken oddly
void piastersFromEgp;

import { useAuth } from "@clerk/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
	adminDownload,
	adminJson,
	egpFromPiasters,
	piastersFromEgp,
} from "@/lib/admin-api";
import { parseSpreadsheet } from "@/lib/spreadsheet";
import { prepareImage } from "@/lib/image-prepare";
import { RescheduleDetails } from "@/components/reschedule-details";
import { publicReschedule } from "../../shared/reschedule-note";
import {
	cairoDayKey,
	formatStudioDateTime,
	formatStudioDay,
	formatStudioMonth,
	formatStudioTime,
	localDateIso,
} from "@/lib/studio-time";
import { serviceColor, serviceInk } from "../../shared/service-colors";
import { AdminSection } from "@/components/admin-section";
import { AdminCreateFold } from "@/components/admin-fold";

function useToken() {
	const { getToken } = useAuth();
	return getToken;
}

const inputClass = "w-full rounded-xl border border-nude bg-white px-3 py-2 text-sm";
const REASONS = [
	"workLoad",
	"clientRequest",
	"studioCapacity",
	"lateArrival",
	"health",
	"payment",
	"other",
] as const;
const APPOINTMENT_STATUSES = [
	"pending_approval",
	"confirmed",
	"completed",
	"cancelled",
	"no_show",
	"rescheduled",
] as const;
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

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
		<div className={`rounded-2xl border border-rose-brown/25 bg-white p-4 shadow-sm ${className}`} style={style}>
			{children}
		</div>
	);
}

function PieChart({
	slices,
}: {
	slices: Array<{ label: string; value: number; color: string }>;
}) {
	const { t } = useTranslation();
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
						{s.label}: {egpFromPiasters(s.value)} {t("book.egp")}
					</li>
				))}
			</ul>
		</div>
	);
}

type CashDay = {
	day: string;
	cash: number;
	incoming?: number;
	outgoing?: number;
	future?: boolean;
};

function CashFlowChart({ points }: { points: CashDay[] }) {
	const { t } = useTranslation();
	const width = 640;
	const height = 240;
	const pad = { top: 18, right: 10, bottom: 32, left: 10 };
	const innerW = width - pad.left - pad.right;
	const innerH = height - pad.top - pad.bottom;
	const rows = points.map((point) => ({
		...point,
		incoming: point.incoming ?? Math.max(point.cash, 0),
		outgoing: point.outgoing ?? Math.max(-point.cash, 0),
	}));
	let peak = 1;
	let balance = 0;
	for (const row of rows) {
		if (row.future) continue;
		balance += row.cash;
		peak = Math.max(peak, row.incoming, row.outgoing, Math.abs(balance));
	}
	const max = peak;
	const zeroY = pad.top + innerH / 2;
	const scale = (innerH / 2 - 6) / max;
	const slot = innerW / Math.max(rows.length, 1);
	let running = 0;
	const line = rows
		.filter((row) => !row.future)
		.map((row, index) => {
			running += row.cash;
			const x = pad.left + slot * index + slot / 2;
			const y = zeroY - running * scale;
			return `${index === 0 ? "M" : "L"}${x} ${y}`;
		})
		.join(" ");
	const incomingTotal = rows.reduce((sum, row) => sum + row.incoming, 0);
	const outgoingTotal = rows.reduce((sum, row) => sum + row.outgoing, 0);
	const net = incomingTotal - outgoingTotal;
	return (
		<div className="space-y-3">
			<div className="grid gap-2 sm:grid-cols-3">
				<p className="rounded-xl bg-[#f7f1ec] px-3 py-2 text-sm">
					{t("admin.moneyIn")}: {egpFromPiasters(incomingTotal)} {t("book.egp")}
				</p>
				<p className="rounded-xl bg-[#f7f1ec] px-3 py-2 text-sm">
					{t("admin.moneyOut")}: {egpFromPiasters(outgoingTotal)} {t("book.egp")}
				</p>
				<p className={`rounded-xl px-3 py-2 text-sm ${net < 0 ? "bg-[#f8e8e4] text-rose-brown" : "bg-[#eef6f1]"}`}>
					{t("admin.monthNet")}: {egpFromPiasters(net)} {t("book.egp")}
				</p>
			</div>
			<svg
				viewBox={`0 0 ${width} ${height}`}
				className="h-56 w-full"
				direction="ltr"
				role="img"
				aria-label={t("admin.cashFlow")}
			>
				<line x1={pad.left} x2={width - pad.right} y1={zeroY} y2={zeroY} stroke="#e8d9cf" />
				{rows.map((row, index) => {
					const x = pad.left + slot * index + slot * 0.18;
					const barW = Math.max(2, slot * 0.64);
					const inH = row.incoming * scale;
					const outH = row.outgoing * scale;
					const day = Number(row.day.slice(8));
					const showLabel = day === 1 || day === rows.length || day % 5 === 0;
					return (
						<g key={row.day}>
							<title>
								{row.day}: {t("admin.moneyIn")} {egpFromPiasters(row.incoming)} · {t("admin.moneyOut")}{" "}
								{egpFromPiasters(row.outgoing)} · {t("admin.monthNet")} {egpFromPiasters(row.cash)} {t("book.egp")}
							</title>
							{row.future ? (
								<rect x={x} y={zeroY - 2} width={barW} height={4} rx={1} fill="#e8d9cf" />
							) : (
								<>
									{inH > 0 ? (
										<rect x={x} y={zeroY - inH} width={barW} height={inH} rx={1} fill="#2F6F6A" />
									) : null}
									{outH > 0 ? (
										<rect x={x} y={zeroY} width={barW} height={outH} rx={1} fill="#8C4A3A" />
									) : null}
									{inH === 0 && outH === 0 ? (
										<rect x={x} y={zeroY - 1.5} width={barW} height={3} rx={1} fill="#e8d9cf" />
									) : null}
								</>
							)}
							{showLabel ? (
								<text x={x + barW / 2} y={height - 10} textAnchor="middle" fontSize="9" fill="#3a2f2c99">
									{day}
								</text>
							) : null}
						</g>
					);
				})}
				{line ? <path d={line} fill="none" stroke="#3A2F2C" strokeWidth="1.6" /> : null}
			</svg>
			<div className="flex flex-wrap gap-3 text-xs text-deep-brown/70">
				<span className="flex items-center gap-1">
					<span className="inline-block size-2.5 rounded-sm bg-[#2F6F6A]" />
					{t("admin.moneyIn")}
				</span>
				<span className="flex items-center gap-1">
					<span className="inline-block size-2.5 rounded-sm bg-[#8C4A3A]" />
					{t("admin.moneyOut")}
				</span>
				<span className="flex items-center gap-1">
					<span className="inline-block h-0.5 w-4 bg-deep-brown" />
					{t("admin.runningNet")}
				</span>
				<span>{t("admin.cashFlowDays")}</span>
			</div>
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
		serviceNameAr: string;
		serviceSlug?: string;
		serviceColor?: string | null;
	}>;
	rescheduleRequests: Array<{
		id: string;
		startsAt: string;
		publicRef: string;
		notes: string | null;
		customerName: string;
		customerPhone: string | null;
		serviceNameEn: string;
		serviceNameAr: string;
		serviceSlug?: string;
		serviceColor?: string | null;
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
	inventory?: {
		valuePiasters: number;
		lowStockCount: number;
		purchaseCount: number;
		purchasePiasters: number;
		visitsConsumed: number;
	};
	cash: {
		monthCollectedPiasters: number;
		monthExpensesPiasters: number;
		monthSurplusPiasters: number;
		refundsPiasters: number;
		revenueByService: Array<{ slug: string; piasters: number; n: number }>;
		daily: Array<{
			day: string;
			cash: number;
			incoming?: number;
			outgoing?: number;
			future?: boolean;
		}>;
	};
};

export function AdminDashboardPage() {
	const { t, i18n } = useTranslation();
	const getToken = useToken();
	const query = useQuery({
		queryKey: ["admin-overview"],
		queryFn: () => adminJson<OverviewData>("/api/admin/overview", getToken),
		staleTime: 0,
		refetchOnWindowFocus: true,
		refetchInterval: 5_000,
	});
	const data = query.data;
	const pie = useMemo(() => {
		const cash = data?.cash;
		if (!cash) return [];
		return [
			{ label: t("admin.moneyIn"), value: cash.monthCollectedPiasters, color: "#C4A094" },
			{ label: t("admin.moneyOut"), value: cash.monthExpensesPiasters, color: "#3A2F2C" },
			{ label: t("admin.refunds"), value: cash.refundsPiasters, color: "#E8D9CF" },
		].filter((s) => s.value > 0);
	}, [data, t]);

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
							? `${egpFromPiasters(data.cash.monthCollectedPiasters)} ${t("book.egp")}`
							: "—",
						to: "/admin/finance",
					},
					{
						label: t("admin.moneyOut"),
						value: data
							? `${egpFromPiasters(data.cash.monthExpensesPiasters)} ${t("book.egp")}`
							: "—",
						to: "/admin/finance",
					},
					{
						label: t("admin.monthNet"),
						value: data
							? `${egpFromPiasters(data.cash.monthSurplusPiasters)} ${t("book.egp")}`
							: "—",
						to: "/admin/reports",
					},
					{
						label: t("admin.purchaseCount"),
						value: data?.inventory ? String(data.inventory.purchaseCount) : "—",
						to: "/admin/inventory",
					},
					{
						label: t("admin.materialPurchases"),
						value: data?.inventory
							? `${egpFromPiasters(data.inventory.purchasePiasters)} ${t("book.egp")}`
							: "—",
						to: "/admin/finance",
					},
					{
						label: t("admin.inventoryValue"),
						value: data?.inventory
							? `${egpFromPiasters(data.inventory.valuePiasters)} ${t("book.egp")}`
							: "—",
						to: "/admin/inventory",
					},
					{
						label: t("admin.lowStock"),
						value: data?.inventory ? String(data.inventory.lowStockCount) : "—",
						to: "/admin/inventory",
					},
					{
						label: t("admin.visitsConsumed"),
						value: data?.inventory ? String(data.inventory.visitsConsumed) : "—",
						to: "/admin/recipes",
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
					{data?.cash.daily?.length ? <CashFlowChart points={data.cash.daily} /> : (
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
							<li
								key={row.id}
								className="rounded-xl border border-nude/70 border-s-4 px-3 py-2"
								style={{ borderInlineStartColor: rowColor(row) }}
							>
								<p className="font-medium">
									{row.customerName} · {row.publicRef}
								</p>
								<p className="text-deep-brown/65">
									<span style={{ color: rowColor(row) }}>
										{i18n.language === "ar" ? row.serviceNameAr : row.serviceNameEn}
									</span>{" "}
									· {formatStudioDateTime(row.startsAt, i18n.language)}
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
						<li
							key={row.id}
							className="flex flex-wrap items-center justify-between gap-2 border-b border-nude/40 py-2"
						>
							<span className="flex items-center gap-2">
								<span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: rowColor(row) }} />
								<span className="w-16 shrink-0 text-xs font-medium">
									{formatStudioTime(row.startsAt, i18n.language)}
								</span>
								<span>
									{row.customerName} ·{" "}
									<span style={{ color: rowColor(row) }}>
										{i18n.language === "ar" ? row.serviceNameAr : row.serviceNameEn}
									</span>
								</span>
							</span>
							<span className="text-deep-brown/60">
								{t(`portal.status.${row.status}`, { defaultValue: row.status })}
							</span>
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
	serviceSlug?: string;
	serviceColor?: string | null;
	unitPricePiasters: number;
	notes?: string | null;
	serviceId?: string;
};

function rowColor(row: { serviceSlug?: string; serviceColor?: string | null }) {
	return serviceColor(row.serviceSlug ?? "service", row.serviceColor);
}

function serviceGroups(rows: ApptRow[]) {
	const map = new Map<string, ApptRow[]>();
	for (const row of rows) {
		const key = row.serviceSlug ?? row.serviceNameEn;
		const list = map.get(key) ?? [];
		list.push(row);
		map.set(key, list);
	}
	return [...map.values()].sort((a, b) => a[0].startsAt.localeCompare(b[0].startsAt));
}

export function AdminAppointmentsControlPage() {
	const { t, i18n } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const [params] = useSearchParams();
	const [status, setStatus] = useState(params.get("status") ?? "");
	const [serviceFilter, setServiceFilter] = useState("");
	const [queue, setQueue] = useState(params.get("queue") ?? "");
	const [view, setView] = useState<"tasks" | "list" | "large" | "small">(() => {
		const saved = localStorage.getItem("esraa-pmu-appointment-view");
		return saved === "tasks" || saved === "list" || saved === "large" || saved === "small" ? saved : "list";
	});
	const [active, setActive] = useState<ApptRow | null>(null);
	const [nextStatus, setNextStatus] = useState("");
	const [reason, setReason] = useState("");
	const [details, setDetails] = useState("");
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
			adminJson<{
				services: Array<{
					id: string;
					slug: string;
					nameEn: string;
					nameAr: string;
					color: string;
					categorySlug: string;
				}>;
				categories: Array<{ slug: string; nameEn: string; nameAr: string; sortOrder?: number }>;
			}>("/api/admin/services", getToken),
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

	const rows = (
		queue === "reschedule"
			? (overview.data?.rescheduleRequests as unknown as ApptRow[] | undefined) ?? []
			: listQuery.data?.appointments ?? []
	).filter((row) => !serviceFilter || row.serviceSlug === serviceFilter);
	const dayGroups = useMemo(() => {
		const map = new Map<string, ApptRow[]>();
		for (const row of [...rows].sort((a, b) => a.startsAt.localeCompare(b.startsAt))) {
			const key = cairoDayKey(row.startsAt);
			const list = map.get(key) ?? [];
			list.push(row);
			map.set(key, list);
		}
		return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
	}, [rows]);
	const focusId = params.get("id");
	const focused = useQuery({
		queryKey: ["admin-appointment", focusId],
		enabled: Boolean(focusId),
		queryFn: () => adminJson<{ appointment: ApptRow }>(`/api/admin/appointments/${focusId}`, getToken),
	});
	const openedFocus = useRef<string | null>(null);
	useEffect(() => {
		if (!focusId || openedFocus.current === focusId) return;
		const row = focused.data?.appointment ?? rows.find((item) => item.id === focusId);
		if (!row) return;
		openedFocus.current = focusId;
		setActive(row);
		setNextStatus("");
		setReason("");
		setDetails("");
		setDate(row.startsAt.slice(0, 10));
	}, [focusId, focused.data, rows]);
	const chooseView = (next: "tasks" | "list" | "large" | "small") => {
		setView(next);
		localStorage.setItem("esraa-pmu-appointment-view", next);
	};
	const openRow = (row: ApptRow) => {
		setActive(row);
		setNextStatus("");
		setReason("");
		setDetails("");
		setDate(row.startsAt.slice(0, 10));
	};

	const save = useMutation({
		mutationFn: async () => {
			if (!active || !nextStatus) {
				throw new Error(t("admin.actionRequired"));
			}
			const customerReason = nextStatus === "rescheduled" ? details.trim() : reason.trim();
			if (customerReason.length < 2) {
				throw new Error(
					nextStatus === "rescheduled" ? t("admin.rescheduleDetailsRequired") : t("admin.actionRequired"),
				);
			}
			const body: Record<string, unknown> = {
				status: nextStatus === "rescheduled" ? "confirmed" : nextStatus,
				reason: customerReason,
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
			setDetails("");
			setNextStatus("");
			setSlot("");
			setError("");
			void queryClient.invalidateQueries({ queryKey: ["admin-appointments"] });
			void queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
			void queryClient.invalidateQueries({ queryKey: ["calendar"] });
		},
		onError: (err) => setError(err instanceof Error ? err.message : "failed"),
	});

	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.appointments")}</h1>
			<p className="text-sm text-deep-brown/70">{t("admin.appointmentsHelp")}</p>
			<p className="text-sm text-deep-brown/70">{t("admin.appointmentsGroupedHelp")}</p>
			<div className="flex flex-wrap gap-2">
				<Button
					type="button"
					size="sm"
					variant={!status && queue !== "reschedule" ? "default" : "outline"}
					onClick={() => {
						setStatus("");
						setQueue("");
					}}
				>
					{t("admin.filterAll")}
				</Button>
				{APPOINTMENT_STATUSES.map((value) => (
					<Button
						key={value}
						type="button"
						size="sm"
						variant={status === value ? "default" : "outline"}
						onClick={() => {
							setStatus(value);
							setQueue("");
						}}
					>
						{t(`portal.status.${value}`)}
					</Button>
				))}
				<Button
					type="button"
					size="sm"
					variant={queue === "reschedule" ? "default" : "outline"}
					onClick={() => setQueue(queue === "reschedule" ? "" : "reschedule")}
				>
					{t("admin.rescheduleQueue")} ({overview.data?.stats.rescheduleRequests ?? "…"})
				</Button>
			</div>
			<details className="rounded-xl border border-rose-brown/25 bg-white px-3 py-2">
				<summary className="cursor-pointer text-sm">{t("admin.colorDefinition")}</summary>
				<div className="mt-2 space-y-2">
				{[...(services.data?.categories ?? [])]
					.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
					.map((category) => {
					const items = (services.data?.services ?? []).filter((service) => service.categorySlug === category.slug);
					if (!items.length) return null;
					return (
						<div key={category.slug} className="flex flex-wrap items-center gap-2">
							<p className="text-xs text-deep-brown/55">
								{i18n.language === "ar" ? category.nameAr : category.nameEn}
							</p>
							{items.map((service) => (
								<button
									key={service.id}
									type="button"
									className="rounded-full px-3 py-1 text-xs"
									style={{
										backgroundColor: service.color,
										color: serviceInk(service.color),
										outline: serviceFilter === service.slug ? "2px solid #3A2F2C" : undefined,
									}}
									onClick={() => setServiceFilter(serviceFilter === service.slug ? "" : service.slug)}
								>
									{i18n.language === "ar" ? service.nameAr : service.nameEn}
								</button>
							))}
						</div>
					);
				})}
				</div>
			</details>
			<div className="flex flex-wrap gap-2">
				{(
					[
						["tasks", t("admin.taskView")],
						["list", t("admin.listView")],
						["large", t("admin.largeTiles")],
						["small", t("admin.smallTiles")],
					] as const
				).map(([value, label]) => (
					<Button
						key={value}
						type="button"
						size="sm"
						variant={view === value ? "default" : "outline"}
						onClick={() => chooseView(value)}
					>
						{label}
					</Button>
				))}
			</div>
			<div className="space-y-5">
				{!dayGroups.length ? <p className="text-sm text-deep-brown/60">{t("admin.empty")}</p> : null}
				{dayGroups.map(([day, dayRows]) => (
					<section key={day} className="space-y-3">
						<h2 className="font-medium">{formatStudioDay(day, i18n.language)}</h2>
						{serviceGroups(dayRows).map((group) => {
							const color = rowColor(group[0]);
							const serviceName =
								i18n.language === "ar" ? group[0].serviceNameAr : group[0].serviceNameEn;
							return (
								<div key={group[0].serviceSlug ?? serviceName} className="space-y-2">
									<p className="flex items-center gap-2 text-sm font-medium" style={{ color }}>
										<span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
										{serviceName}
										<span className="text-deep-brown/45">{group.length}</span>
									</p>
									{view === "tasks" ? (
										<ul className="divide-y divide-nude/60 overflow-hidden rounded-2xl border border-nude bg-white/55">
											{group.map((row) => (
												<li key={row.id}>
													<button
														type="button"
														className="flex w-full items-stretch gap-3 text-start text-sm"
														onClick={() => openRow(row)}
													>
														<span className="w-1.5 shrink-0" style={{ backgroundColor: color }} />
														<span className="flex flex-1 flex-wrap items-center justify-between gap-2 py-2 pe-3">
															<span className="flex items-center gap-3">
																<span className="w-16 shrink-0 text-xs font-medium">
																	{formatStudioTime(row.startsAt, i18n.language)}
																</span>
																<span>{row.customerName}</span>
															</span>
															<span className="text-deep-brown/60">
																{t(`portal.status.${row.status}`, { defaultValue: row.status })}
															</span>
														</span>
													</button>
												</li>
											))}
										</ul>
									) : null}
									{view === "list" ? (
										<ul className="space-y-2">
											{group.map((row) => (
												<li key={row.id}>
													<Panel
														className="flex flex-wrap items-start justify-between gap-3 border-s-4"
														style={{ borderInlineStartColor: color }}
													>
														<div className="flex gap-3">
															<span
																className="mt-1 h-3 w-3 shrink-0 rounded-full"
																style={{ backgroundColor: color }}
															/>
															<div>
																<p className="font-medium" style={{ color }}>
																	{formatStudioTime(row.startsAt, i18n.language)} · {row.customerName}
																</p>
																<p className="text-sm text-deep-brown/70">
																	{row.customerPhone ? row.customerPhone : serviceName}
																</p>
																<p className="text-xs text-deep-brown/55">
																	{row.publicRef} · {egpFromPiasters(row.unitPricePiasters ?? 0)}{" "}
																	{t("book.egp")} ·{" "}
																	{t(`portal.status.${row.status}`, { defaultValue: row.status })}
																</p>
																{row.notes?.includes("RESCHEDULE_REQUEST") ? (
																	<p className="mt-1 text-xs text-rose-brown">{t("admin.clientRescheduleAsk")}</p>
																) : null}
																{publicReschedule(row.notes) ? (
																	<p className="mt-1 text-xs text-rose-brown">{t("portal.status.rescheduled")}</p>
																) : null}
															</div>
														</div>
														<Button type="button" onClick={() => openRow(row)}>
															{t("admin.takeAction")}
														</Button>
													</Panel>
												</li>
											))}
										</ul>
									) : null}
									{view === "large" ? (
										<div className="grid gap-3 md:grid-cols-2">
											{group.map((row) => (
												<button key={row.id} type="button" className="text-start" onClick={() => openRow(row)}>
													<Panel className="min-h-36 space-y-2 border-s-4" style={{ borderInlineStartColor: color }}>
														<p className="text-xs font-medium" style={{ color }}>
															{formatStudioTime(row.startsAt, i18n.language)}
														</p>
														<p className="font-serif text-2xl">{row.customerName}</p>
														<p className="text-sm text-deep-brown/65">{serviceName}</p>
														<p className="text-sm">
															{row.publicRef} · {t(`portal.status.${row.status}`, { defaultValue: row.status })}
														</p>
													</Panel>
												</button>
											))}
										</div>
									) : null}
									{view === "small" ? (
										<div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
											{group.map((row) => (
												<button key={row.id} type="button" className="text-start" onClick={() => openRow(row)}>
													<Panel className="min-h-24 space-y-1 border-s-4 p-3" style={{ borderInlineStartColor: color }}>
														<p className="text-xs font-medium" style={{ color }}>
															{formatStudioTime(row.startsAt, i18n.language)}
														</p>
														<p className="truncate text-sm font-medium">{row.customerName}</p>
														<p className="truncate text-xs text-deep-brown/55">{serviceName}</p>
													</Panel>
												</button>
											))}
										</div>
									) : null}
								</div>
							);
						})}
					</section>
				))}
			</div>

			{active ? (
				<div className="fixed inset-0 z-50 flex items-end justify-center bg-deep-brown/40 p-4 sm:items-center">
					<div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-ivory p-5 shadow-xl">
						<h2 className="font-serif text-2xl">{t("admin.takeAction")}</h2>
						<p className="mt-1 text-sm text-deep-brown/70">
							{active.publicRef} · {active.customerName}
						</p>
						<p className="mt-2 flex items-center gap-2 text-sm font-medium" style={{ color: rowColor(active) }}>
							<span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: rowColor(active) }} />
							{i18n.language === "ar" ? active.serviceNameAr : active.serviceNameEn} ·{" "}
							{formatStudioTime(active.startsAt, i18n.language)}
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
									<option value="completed">{t("portal.status.completed")}</option>
									<option value="no_show">{t("portal.status.no_show")}</option>
									<option value="rescheduled">{t("book.reschedule")}</option>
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
													{formatStudioTime(s.startsAt, i18n.language)}
												</option>
											))}
										</select>
									</label>
									<label className="block text-sm">
										{t("admin.rescheduleDetails")}
										<textarea
											className={`${inputClass} mt-1 min-h-20`}
											value={details}
											onChange={(e) => setDetails(e.target.value)}
											required
										/>
									</label>
									<div className="flex flex-wrap gap-2">
										{REASONS.map((item) => (
											<button
												key={item}
												type="button"
												className="rounded-full border border-nude px-3 py-1 text-xs"
												onClick={() => setDetails(t(`admin.reasons.${item}`))}
											>
												{t(`admin.reasons.${item}`)}
											</button>
										))}
									</div>
									{slot && details.trim().length >= 2 ? (
										<div className="rounded-xl border border-champagne/50 bg-white/70 p-3">
											<p className="mb-2 text-xs text-deep-brown/55">{t("admin.customerPreview")}</p>
											<RescheduleDetails
												previousStartsAt={active.startsAt}
												nextStartsAt={slot}
												reason={details.trim()}
											/>
										</div>
									) : null}
								</>
							) : (
								<label className="block text-sm">
									{t("admin.reason")}
									<select
										className={`${inputClass} mt-1`}
										value={reason}
										onChange={(e) => setReason(e.target.value)}
									>
										<option value="">{t("admin.selectReason")}</option>
										{REASONS.map((item) => (
											<option key={item} value={t(`admin.reasons.${item}`)}>
												{t(`admin.reasons.${item}`)}
											</option>
										))}
									</select>
								</label>
							)}
							{error ? <p className="text-sm text-rose-brown">{error}</p> : null}
							<div className="flex gap-2">
								<Button type="button" onClick={() => save.mutate()} disabled={save.isPending}>
									{t("admin.saveAction")}
								</Button>
								<Button type="button" variant="outline" onClick={() => setActive(null)}>
									{t("admin.close")}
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
	const { t, i18n } = useTranslation();
	const getToken = useToken();
	const [mode, setMode] = useState<"calendar" | "list">("calendar");
	const [cursor, setCursor] = useState(() => {
		const d = new Date();
		return new Date(d.getFullYear(), d.getMonth(), 1);
	});
	const from = localDateIso(cursor);
	const toDate = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
	const to = localDateIso(toDate);
	const services = useQuery({
		queryKey: ["admin-services"],
		queryFn: () =>
			adminJson<{
				services: Array<{
					slug: string;
					nameEn: string;
					nameAr: string;
					color: string;
					categorySlug: string;
				}>;
				categories: Array<{ slug: string; nameEn: string; nameAr: string; sortOrder?: number }>;
			}>("/api/admin/services", getToken),
	});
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
					serviceNameAr?: string;
					serviceSlug?: string;
					serviceColor?: string | null;
					kind?: string;
				}>;
				followUps?: Array<{
					id: string;
					dueAt: string;
					customerName: string;
					messageKey: string | null;
				}>;
				waitlist?: Array<{
					id: string;
					preferredWindow: string | null;
					customerName: string;
					serviceNameEn: string;
					serviceNameAr: string;
					serviceSlug?: string;
					serviceColor?: string | null;
				}>;
			}>(`/api/admin/calendar?view=month&from=${from}&to=${to}`, getToken),
	});
	type CalRow = {
		id: string;
		startsAt: string;
		label: string;
		href: string;
		color?: string;
		tone: "booking" | "treatment" | "followup" | "waitlist";
	};
	const byDay = useMemo(() => {
		const map = new Map<string, CalRow[]>();
		const add = (key: string, row: CalRow) => {
			const list = map.get(key) ?? [];
			list.push(row);
			map.set(key, list);
		};
		for (const row of query.data?.appointments ?? []) {
			const service =
				i18n.language === "ar" ? row.serviceNameAr || row.serviceNameEn : row.serviceNameEn;
			add(cairoDayKey(row.startsAt), {
				id: row.id,
				startsAt: row.startsAt,
				href: `/admin/appointments?id=${row.id}`,
				color: serviceColor(row.serviceSlug ?? "service", row.serviceColor),
				tone: row.kind === "treatment" ? "treatment" : "booking",
				label: `${formatStudioTime(row.startsAt, i18n.language)} ${row.customerName}${
					row.kind === "treatment" ? ` · ${t("admin.treatments")}` : service ? ` · ${service}` : ""
				}`,
			});
		}
		for (const row of query.data?.followUps ?? []) {
			add(cairoDayKey(row.dueAt), {
				id: row.id,
				startsAt: row.dueAt,
				href: `/admin/follow-ups?id=${row.id}`,
				tone: "followup",
				label: `${formatStudioTime(row.dueAt, i18n.language)} ${t("admin.followups")} · ${row.customerName}`,
			});
		}
		for (const row of query.data?.waitlist ?? []) {
			if (!row.preferredWindow || !/^\d{4}-\d{2}-\d{2}$/.test(row.preferredWindow)) continue;
			const service = i18n.language === "ar" ? row.serviceNameAr : row.serviceNameEn;
			add(row.preferredWindow, {
				id: row.id,
				startsAt: `${row.preferredWindow}T00:00:00`,
				href: `/admin/waitlist?id=${row.id}`,
				color: serviceColor(row.serviceSlug ?? "service", row.serviceColor),
				tone: "waitlist",
				label: `${t("admin.waitlist")} · ${row.customerName} · ${service}`,
			});
		}
		for (const list of map.values()) {
			list.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
		}
		return map;
	}, [query.data, i18n.language, t]);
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
					{formatStudioMonth(cursor, i18n.language)}
				</p>
				<Button
					type="button"
					variant="outline"
					onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
				>
					→
				</Button>
			</div>
			<p className="text-sm text-deep-brown/70">{t("admin.calendarHelp")}</p>
			<details className="rounded-xl border border-rose-brown/25 bg-white px-3 py-2">
				<summary className="cursor-pointer text-sm">{t("admin.colorDefinition")}</summary>
				<div className="mt-2 space-y-2">
					{[...(services.data?.categories ?? [])]
						.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
						.map((category) => {
							const items = (services.data?.services ?? []).filter(
								(service) => service.categorySlug === category.slug,
							);
							if (!items.length) return null;
							const shared = category.slug === "removal";
							return (
								<div key={category.slug} className="flex flex-wrap items-center gap-2">
									<p className="text-xs text-deep-brown/55">
										{i18n.language === "ar" ? category.nameAr : category.nameEn}
									</p>
									{shared ? (
										<>
											<span
												className="inline-block h-3 w-3 rounded-full"
												style={{ backgroundColor: items[0]?.color }}
											/>
											<span className="text-xs text-deep-brown/70">
												{items
													.map((service) => (i18n.language === "ar" ? service.nameAr : service.nameEn))
													.join(" · ")}
											</span>
										</>
									) : (
										items.map((service) => (
											<span key={service.slug} className="inline-flex items-center gap-1 text-xs">
												<span
													className="inline-block h-3 w-3 rounded-full"
													style={{ backgroundColor: service.color }}
												/>
												{i18n.language === "ar" ? service.nameAr : service.nameEn}
											</span>
										))
									)}
								</div>
							);
						})}
					<span className="inline-flex items-center gap-1 text-xs">
						<span className="inline-block h-3 w-3 rounded-full bg-champagne" />
						{t("admin.followupLegend")}
					</span>
				</div>
			</details>
			{mode === "list" ? (
				<ul className="space-y-2">
					{[...byDay.values()]
						.flat()
						.sort((a, b) => a.startsAt.localeCompare(b.startsAt))
						.map((row) => (
							<li key={`${row.tone}-${row.id}`}>
								<Link
									className="flex overflow-hidden rounded-xl border border-nude text-sm underline-offset-2 hover:underline"
									to={row.href}
								>
									<span
										className="w-1.5 shrink-0"
										style={{
											backgroundColor:
												row.color ?? (row.tone === "followup" ? "#E8D3B0" : "#E7D5C8"),
										}}
									/>
									<span className="p-3">{row.label}</span>
								</Link>
							</li>
						))}
				</ul>
			) : (
				<div className="grid grid-cols-7 gap-1 text-sm">
					{WEEKDAYS.map((d) => (
						<div key={d} className="px-1 py-2 text-center text-xs text-deep-brown/55">
							{t(`admin.weekdays.${d}`)}
						</div>
					))}
					{Array.from({ length: startWeekday }).map((_, i) => (
						<div key={`pad-${i}`} />
					))}
					{Array.from({ length: daysInMonth }).map((_, i) => {
						const day = i + 1;
						const iso = localDateIso(new Date(cursor.getFullYear(), cursor.getMonth(), day));
						const items = byDay.get(iso) ?? [];
						return (
							<div key={iso} className="min-h-24 rounded-xl border border-nude/70 bg-white/40 p-1.5">
								<p className="text-xs font-medium">{day}</p>
								<ul className="mt-1 space-y-0.5">
									{items.slice(0, 4).map((item) => (
										<li key={`${item.tone}-${item.id}`}>
											<Link
												to={item.href}
												className={`block truncate rounded px-1 text-[10px] ${
													item.color ? "" : item.tone === "followup" ? "bg-champagne/40" : "bg-nude/50"
												}`}
												style={
													item.color
														? {
																backgroundColor: item.color,
																color: serviceInk(item.color),
																outline:
																	item.tone === "waitlist"
																		? `1px dashed ${serviceInk(item.color)}`
																		: undefined,
															}
														: undefined
												}
											>
												{item.label}
											</Link>
										</li>
									))}
									{items.length > 4 ? (
										<li className="text-[10px] text-deep-brown/55">+{items.length - 4}</li>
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

function FollowUpCreate() {
	const { t } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const [customerId, setCustomerId] = useState("");
	const [dueAt, setDueAt] = useState("");
	const [channel, setChannel] = useState("whatsapp");
	const [purpose, setPurpose] = useState("aftercare");
	const customers = useQuery({
		queryKey: ["customers", ""],
		queryFn: () =>
			adminJson<{ customers: Array<{ id: string; displayName: string }> }>(
				"/api/admin/customers?q=",
				getToken,
			),
	});
	const create = useMutation({
		mutationFn: () =>
			adminJson("/api/admin/follow-ups", getToken, {
				method: "POST",
				body: JSON.stringify({
					customerId,
					dueAt: new Date(dueAt).toISOString(),
					channel,
					messageKey: purpose,
				}),
			}),
		onSuccess: () => {
			setDueAt("");
			void queryClient.invalidateQueries({ queryKey: ["admin-followups"] });
			void queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
			void queryClient.invalidateQueries({ queryKey: ["customer"] });
			void queryClient.invalidateQueries({ queryKey: ["calendar"] });
		},
	});
	return (
		<AdminCreateFold label={t("admin.addFollowup")}>
		<div className="rounded-2xl border border-[#8A7340]/25 bg-[#fbf7ef] p-4">
			<form
				className="grid gap-3 md:grid-cols-2"
				onSubmit={(event) => {
					event.preventDefault();
					create.mutate();
				}}
			>
				<select className={inputClass} value={customerId} onChange={(e) => setCustomerId(e.target.value)} required>
					<option value="">{t("admin.selectCustomer")}</option>
					{(customers.data?.customers ?? []).map((customer) => (
						<option key={customer.id} value={customer.id}>
							{customer.displayName}
						</option>
					))}
				</select>
				<input
					className={inputClass}
					type="datetime-local"
					value={dueAt}
					onChange={(e) => setDueAt(e.target.value)}
					required
				/>
				<select className={inputClass} value={channel} onChange={(e) => setChannel(e.target.value)}>
					<option value="whatsapp">WhatsApp</option>
					<option value="email">Email</option>
					<option value="in_app">{t("admin.inStudio")}</option>
				</select>
				<select className={inputClass} value={purpose} onChange={(e) => setPurpose(e.target.value)}>
					{(["aftercare", "checkin", "payment", "other"] as const).map((kind) => (
						<option key={kind} value={kind}>
							{t(`admin.followupKind.${kind}`)}
						</option>
					))}
				</select>
				<Button type="submit" disabled={create.isPending}>
					{t("admin.addFollowup")}
				</Button>
			</form>
		</div>
		</AdminCreateFold>
	);
}

export function AdminFollowUpsPage() {
	const { t, i18n } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const [params] = useSearchParams();
	const focusId = params.get("id");
	const query = useQuery({
		queryKey: ["admin-followups"],
		queryFn: () =>
			adminJson<{
				followUps: Array<{
					id: string;
					customerId: string;
					dueAt: string;
					status: string;
					channel: string;
					messageKey: string | null;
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
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: ["admin-followups"] });
			void queryClient.invalidateQueries({ queryKey: ["calendar"] });
		},
	});
	return (
		<section className="space-y-6">
			<AdminSection tone="followup" title={t("admin.followups")} help={t("admin.followupsHelp")}>
			<FollowUpCreate />
			<ul className="space-y-3">
				{(query.data?.followUps ?? []).map((row) => (
					<li key={row.id} id={`followup-${row.id}`}>
						<Panel
							className={`flex flex-wrap items-center justify-between gap-2 border-s-4 border-s-[#8A7340] bg-[#fbf7ef] text-sm ${focusId === row.id ? "border-rose-brown" : ""}`}
						>
							<div>
								<p className="font-medium">
									<Link className="underline" to={`/admin/customers/${row.customerId}`}>
										{row.customerName}
									</Link>
								</p>
								<p className="text-deep-brown/65">
									{formatStudioDateTime(row.dueAt, i18n.language)} ·{" "}
									{row.channel === "in_app" ? t("admin.inStudio") : row.channel === "email" ? t("admin.emailChannel") : "WhatsApp"} ·{" "}
									{t(`admin.followupStatus.${row.status}`, { defaultValue: row.status })}
									{row.messageKey
										? ` · ${t(`admin.followupKind.${row.messageKey}`, { defaultValue: row.messageKey })}`
										: ""}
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
			</AdminSection>
		</section>
	);
}

export function AdminWaitlistPage() {
	const { t, i18n } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const [params] = useSearchParams();
	const focusId = params.get("id");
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
			<p className="text-sm text-deep-brown/70">{t("admin.waitlistHelp")}</p>
			<ul className="space-y-2">
				{(query.data?.waitlist ?? []).map((row) => (
					<li key={row.id}>
						<Panel className={`flex flex-wrap items-center justify-between gap-2 text-sm ${focusId === row.id ? "border-rose-brown" : ""}`}>
							<div>
								<p className="font-medium">{row.customerName}</p>
								<p className="text-deep-brown/65">
									{i18n.language === "ar" ? row.serviceNameAr : row.serviceNameEn}
									{row.preferredWindow ? ` · ${row.preferredWindow}` : ""}
									{row.customerPhone ? ` · ${row.customerPhone}` : ""}
								</p>
								<p className="text-xs text-deep-brown/55">{t("admin.waitlistContact")}</p>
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
			<p className="text-sm text-deep-brown/70">{t("admin.notificationsHelp")}</p>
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

const INVENTORY_UNITS = ["pcs", "ml", "l", "g", "kg"] as const;
const PURCHASE_UNITS = ["pcs", "bottle", "tube", "box", "pack"] as const;

type InventoryItem = {
	id: string;
	sku: string;
	name: string;
	quantityOnHand: number;
	unit: string;
	purchaseUnit: string;
	contentPerPurchase: number;
	reorderLevel: number;
	unitCostPiasters: number | null;
	purchaseUnitCostPiasters: number | null;
	notes: string | null;
	stockValuePiasters: number;
	lots: Array<{ id: string; quantityRemaining: number; unitCostPiasters: number; receivedAt: string }>;
	priceHistory: Array<{ unitCostPiasters: number; effectiveAt: string }>;
};

export function AdminInventoryControlPage() {
	const { t } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const [sku, setSku] = useState("");
	const [name, setName] = useState("");
	const [qty, setQty] = useState("0");
	const [purchaseUnit, setPurchaseUnit] = useState("pcs");
	const [unit, setUnit] = useState("pcs");
	const [content, setContent] = useState("1");
	const [reorder, setReorder] = useState("0");
	const [cost, setCost] = useState("");
	const [totalCost, setTotalCost] = useState("");
	const [notes, setNotes] = useState("");
	const [msg, setMsg] = useState("");
	const [restockQty, setRestockQty] = useState<Record<string, string>>({});
	const [restockPrice, setRestockPrice] = useState<Record<string, string>>({});
	const [restockTotal, setRestockTotal] = useState<Record<string, string>>({});
	const [useQty, setUseQty] = useState<Record<string, string>>({});
	const [nextPrice, setNextPrice] = useState<Record<string, string>>({});
	const purchaseQty = Number(qty) || 0;
	const contentQty = Number(content) || 1;
	const stockAdded = purchaseQty * contentQty;
	const previewUnit = cost ? Number(cost) : totalCost && purchaseQty ? Number(totalCost) / purchaseQty : 0;
	const previewTotal = totalCost ? Number(totalCost) : cost && purchaseQty ? Number(cost) * purchaseQty : 0;
	const query = useQuery({
		queryKey: ["admin-inventory"],
		queryFn: () =>
			adminJson<{
				items: InventoryItem[];
				inventoryValuePiasters: number;
				receipts: Array<{
					id: string;
					sku: string;
					name: string;
					stockQuantity: number;
					purchaseQuantity: number;
					purchaseUnit: string;
					costPiasters: number;
					hasInvoice: boolean;
					reversed: boolean;
					createdAt: string;
				}>;
			}>("/api/admin/inventory", getToken),
	});
	const [openItemId, setOpenItemId] = useState<string | null>(null);
	const [confirmRestock, setConfirmRestock] = useState<InventoryItem | null>(null);
	const [restockInvoice, setRestockInvoice] = useState<Record<string, File | null>>({});
	const [reverseId, setReverseId] = useState<string | null>(null);
	const refresh = () => {
		void queryClient.invalidateQueries({ queryKey: ["admin-inventory"] });
		void queryClient.invalidateQueries({ queryKey: ["admin-recipes"] });
		void queryClient.invalidateQueries({ queryKey: ["admin-expenses"] });
		void queryClient.invalidateQueries({ queryKey: ["reports"] });
	};
	const create = useMutation({
		mutationFn: () =>
			adminJson("/api/admin/inventory", getToken, {
				method: "POST",
				body: JSON.stringify({
					sku,
					name,
					purchaseQuantity: Number(qty) || 0,
					purchaseUnit,
					unit,
					contentPerPurchase: Number(content) || 1,
					reorderLevel: Number(reorder) || 0,
					unitCostEgp: cost ? Number(cost) : undefined,
					totalCostEgp: totalCost ? Number(totalCost) : undefined,
					notes: notes || undefined,
				}),
			}),
		onSuccess: () => {
			setSku("");
			setName("");
			setQty("0");
			setCost("");
			setTotalCost("");
			setNotes("");
			refresh();
		},
		onError: () => setMsg(t("admin.unitCostRequired")),
	});
	const restock = useMutation({
		mutationFn: async ({ id }: { id: string }) => {
			const result = await adminJson<{ receiptId: string | null; quantityOnHand: number }>(
				`/api/admin/inventory/${id}/restock`,
				getToken,
				{
					method: "POST",
					body: JSON.stringify({
						purchaseQuantity: Number(restockQty[id]),
						purchaseUnitCostEgp: restockPrice[id] ? Number(restockPrice[id]) : undefined,
						totalCostEgp: restockTotal[id] ? Number(restockTotal[id]) : undefined,
					}),
				},
			);
			const invoice = restockInvoice[id];
			let invoiceFailed = false;
			if (invoice && result.receiptId) {
				try {
					const upload = invoice.type === "application/pdf" ? invoice : (await prepareImage(invoice)).file;
					const form = new FormData();
					form.set("file", upload);
					await adminJson(`/api/admin/inventory/receipts/${result.receiptId}/invoice`, getToken, {
						method: "POST",
						body: form,
					});
				} catch {
					invoiceFailed = true;
				}
			}
			return { ...result, invoiceFailed };
		},
		onSuccess: (result, variables) => {
			const item = query.data?.items.find((row) => row.id === variables.id);
			setRestockQty((prev) => ({ ...prev, [variables.id]: "" }));
			setRestockPrice((prev) => ({ ...prev, [variables.id]: "" }));
			setRestockTotal((prev) => ({ ...prev, [variables.id]: "" }));
			setRestockInvoice((prev) => ({ ...prev, [variables.id]: null }));
			setConfirmRestock(null);
			setMsg(
				result.invoiceFailed
					? t("admin.restockSavedInvoiceFailed", {
							name: item?.name ?? "",
							quantity: result.quantityOnHand,
						})
					: t("admin.restockSaved", {
							name: item?.name ?? "",
							quantity: result.quantityOnHand,
						}),
			);
			refresh();
		},
		onError: () => setMsg(t("admin.unitCostRequired")),
	});
	const reverseRestock = useMutation({
		mutationFn: (id: string) =>
			adminJson(`/api/admin/inventory/receipts/${id}/reverse`, getToken, { method: "POST" }),
		onSuccess: () => {
			setReverseId(null);
			setMsg(t("admin.restockReversed"));
			refresh();
		},
		onError: () => setMsg(t("admin.restockUsed")),
	});
	const attachInvoice = async (id: string, file: File) => {
		const upload = file.type === "application/pdf" ? file : (await prepareImage(file)).file;
		const form = new FormData();
		form.set("file", upload);
		try {
			await adminJson(`/api/admin/inventory/receipts/${id}/invoice`, getToken, {
				method: "POST",
				body: form,
			});
			setMsg(t("admin.invoiceSaved"));
			refresh();
		} catch {
			setMsg(t("admin.invoiceMissing"));
		}
	};
	const openInvoice = async (id: string) => {
		const token = await getToken();
		const response = await fetch(`/api/admin/inventory/receipts/${id}/invoice`, {
			headers: token ? { Authorization: `Bearer ${token}` } : undefined,
		});
		if (!response.ok) {
			setMsg(t("admin.invoiceMissing"));
			return;
		}
		const blob = await response.blob();
		window.open(URL.createObjectURL(blob), "_blank", "noopener");
	};
	const useStock = useMutation({
		mutationFn: ({ id }: { id: string }) =>
			adminJson(`/api/admin/inventory/${id}/move`, getToken, {
				method: "POST",
				body: JSON.stringify({ quantityDelta: -Number(useQty[id]), reason: "used" }),
			}),
		onSuccess: refresh,
	});
	const changePrice = useMutation({
		mutationFn: ({ id }: { id: string }) =>
			adminJson(`/api/admin/inventory/${id}/price`, getToken, {
				method: "PATCH",
				body: JSON.stringify({ purchaseUnitCostEgp: Number(nextPrice[id]) }),
			}),
		onSuccess: refresh,
	});
	const onUpload = async (file: File) => {
		const rows = await parseSpreadsheet(file);
		const mapped = rows.map((row) => ({
			sku: String(row.sku ?? ""),
			name: String(row.name ?? row.item ?? ""),
			quantityOnHand: Number(row.quantityOnHand ?? row.qty ?? 0),
			unit: row.unit ? String(row.unit) : undefined,
			unitCostEgp: row.unitCostEgp != null && row.unitCostEgp !== "" ? Number(row.unitCostEgp) : undefined,
		})).filter((r) => r.sku && r.name);
		const result = await adminJson<{ upserted: number }>("/api/admin/inventory/bulk", getToken, {
			method: "POST",
			body: JSON.stringify({ rows: mapped }),
		});
		setMsg(t("admin.bulkUpserted", { count: result.upserted }));
		refresh();
	};
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.inventory")}</h1>
			<p className="text-sm text-deep-brown/70">{t("admin.inventoryHelp")}</p>
			<p className="text-sm">
				{t("admin.inventoryValue")}: {egpFromPiasters(query.data?.inventoryValuePiasters ?? 0)} {t("book.egp")}
			</p>
			<AdminCreateFold label={t("admin.uploadWorksheet")}>
			<div className="space-y-2 rounded-2xl border border-rose-brown/25 bg-white p-4">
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
			</div>
			</AdminCreateFold>
			{msg ? (
				<p className="rounded-xl border border-[#2F6F6A]/30 bg-[#eef6f1] px-4 py-3 text-sm">{msg}</p>
			) : null}
			<AdminCreateFold label={t("admin.addMaterial")}>
			<Panel>
				<form
					className="grid gap-3 md:grid-cols-3"
					onSubmit={(e) => {
						e.preventDefault();
						create.mutate();
					}}
				>
					<input className={inputClass} placeholder={t("admin.materialCode")} value={sku} onChange={(e) => setSku(e.target.value)} required />
					<input className={inputClass} placeholder={t("admin.itemName")} value={name} onChange={(e) => setName(e.target.value)} required />
					<input
						className={inputClass}
						type="number"
						min={0}
						step="0.001"
						value={qty}
						onChange={(e) => {
							const next = e.target.value;
							setQty(next);
							const amount = Number(next) || 0;
							if (cost && amount) setTotalCost(String(Number(cost) * amount));
							else if (totalCost && amount) setCost(String(Number(totalCost) / amount));
						}}
						placeholder={t("admin.purchaseQty")}
					/>
					<select className={inputClass} value={purchaseUnit} onChange={(e) => setPurchaseUnit(e.target.value)}>
						{PURCHASE_UNITS.map((value) => (
							<option key={value} value={value}>{t(`admin.units.${value}`)}</option>
						))}
					</select>
					<select className={inputClass} value={unit} onChange={(e) => setUnit(e.target.value)}>
						{INVENTORY_UNITS.map((value) => (
							<option key={value} value={value}>{t(`admin.stockUnit`)}: {t(`admin.units.${value}`)}</option>
						))}
					</select>
					<input
						className={inputClass}
						type="number"
						min={0.001}
						step="0.001"
						value={content}
						onChange={(e) => setContent(e.target.value)}
						placeholder={t("admin.contentPerPurchase")}
					/>
					<input className={inputClass} type="number" min={0} step="0.001" value={reorder} onChange={(e) => setReorder(e.target.value)} placeholder={t("admin.reorderLevel")} />
					<input
						className={inputClass}
						type="number"
						min={0}
						step="0.01"
						value={cost}
						onChange={(e) => {
							const next = e.target.value;
							setCost(next);
							if (next && purchaseQty) setTotalCost(String(Number(next) * purchaseQty));
						}}
						placeholder={t("admin.unitCost")}
					/>
					<input
						className={inputClass}
						type="number"
						min={0}
						step="0.01"
						value={totalCost}
						onChange={(e) => {
							const next = e.target.value;
							setTotalCost(next);
							if (next && purchaseQty) setCost(String(Number(next) / purchaseQty));
						}}
						placeholder={t("admin.totalCost")}
					/>
					<input className={`${inputClass} md:col-span-2`} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("admin.notes")} />
					<p className="text-sm text-deep-brown/70 md:col-span-3">
						{t("admin.purchasePreview", {
							purchaseQty,
							purchaseUnit: t(`admin.units.${purchaseUnit}`),
							unitCost: previewUnit || 0,
							totalCost: previewTotal || 0,
							stockQty: stockAdded,
							stockUnit: t(`admin.units.${unit}`),
							stockCost: stockAdded ? (previewTotal / stockAdded).toFixed(2) : "0",
						})}
					</p>
					<Button type="submit">{t("admin.addMaterial")}</Button>
				</form>
			</Panel>
			</AdminCreateFold>
			<ul className="space-y-2">
				{(query.data?.items ?? []).map((item) => {
					const open = openItemId === item.id;
					return (
						<li key={item.id} className="overflow-hidden rounded-2xl border border-rose-brown/25 bg-white shadow-sm">
							<button
								type="button"
								className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-start"
								aria-expanded={open}
								onClick={() => setOpenItemId(open ? null : item.id)}
							>
								<span>
									<span className="font-medium">
										{item.name} · {item.sku}
									</span>
									<span className="mt-0.5 block text-sm text-deep-brown/65">
										{item.quantityOnHand} {t(`admin.units.${item.unit}`, { defaultValue: item.unit })}
										{item.purchaseUnitCostPiasters != null
											? ` · ${egpFromPiasters(item.purchaseUnitCostPiasters)} ${t("book.egp")}`
											: ""}
										{` · ${egpFromPiasters(item.stockValuePiasters)} ${t("book.egp")}`}
									</span>
									{item.quantityOnHand <= item.reorderLevel ? (
										<span className="mt-0.5 block text-sm text-rose-brown">{t("admin.lowStock")}</span>
									) : null}
								</span>
								<span className="text-sm underline">{open ? t("admin.foldItem") : t("admin.unfoldItem")}</span>
							</button>
							{open ? (
								<div className="space-y-4 border-t border-nude px-4 py-4">
									<div className="grid gap-3 text-sm md:grid-cols-3">
										<p>
											{t("admin.stockOnHand")}: {item.quantityOnHand}{" "}
											{t(`admin.units.${item.unit}`, { defaultValue: item.unit })}
											{item.contentPerPurchase
												? ` · ${(item.quantityOnHand / item.contentPerPurchase).toFixed(2)} ${t(`admin.units.${item.purchaseUnit}`, { defaultValue: item.purchaseUnit })}`
												: ""}
										</p>
										<p>
											{t("admin.pricePerStockUnit")}:{" "}
											{item.unitCostPiasters != null
												? `${egpFromPiasters(item.unitCostPiasters)} ${t("book.egp")}`
												: "—"}
										</p>
										<p>
											{t("admin.pricePerPurchaseUnit")}:{" "}
											{item.purchaseUnitCostPiasters != null
												? `${egpFromPiasters(item.purchaseUnitCostPiasters)} ${t("book.egp")}`
												: "—"}
										</p>
									</div>
									{item.notes ? <p className="text-sm text-deep-brown/65">{item.notes}</p> : null}
									<div>
										<p className="mb-1 text-sm font-medium">{t("admin.oldPrices")}</p>
										<ul className="space-y-1 text-sm">
											{item.lots.map((lot) => (
												<li key={lot.id}>
													{lot.quantityRemaining} × {egpFromPiasters(lot.unitCostPiasters)} {t("book.egp")}
												</li>
											))}
											{item.priceHistory.map((row, index) => (
												<li key={`${row.effectiveAt}-${index}`} className="text-deep-brown/55">
													{egpFromPiasters(row.unitCostPiasters)} {t("book.egp")}
												</li>
											))}
										</ul>
									</div>
									<div className="grid gap-2 md:grid-cols-[1fr_auto]">
										<input
											className={inputClass}
											type="number"
											min={0}
											step="0.01"
											value={nextPrice[item.id] ?? ""}
											onChange={(e) => setNextPrice((prev) => ({ ...prev, [item.id]: e.target.value }))}
											placeholder={t("admin.newPurchasePrice")}
										/>
										<Button
											type="button"
											size="sm"
											variant="outline"
											disabled={!nextPrice[item.id]}
											onClick={() => changePrice.mutate({ id: item.id })}
										>
											{t("admin.updatePrice")}
										</Button>
									</div>
									<div className="grid gap-2 md:grid-cols-3">
										<input
											className={inputClass}
											type="number"
											min={0.001}
											step="0.001"
											value={restockQty[item.id] ?? ""}
											onChange={(e) => setRestockQty((prev) => ({ ...prev, [item.id]: e.target.value }))}
											placeholder={t("admin.restockPurchaseQty")}
										/>
										<input
											className={inputClass}
											type="number"
											min={0}
											step="0.01"
											value={restockPrice[item.id] ?? ""}
											onChange={(e) => {
												const next = e.target.value;
												setRestockPrice((prev) => ({ ...prev, [item.id]: next }));
												const amount = Number(restockQty[item.id]) || 0;
												if (next && amount) {
													setRestockTotal((prev) => ({ ...prev, [item.id]: String(Number(next) * amount) }));
												}
											}}
											placeholder={t("admin.unitCost")}
										/>
										<input
											className={inputClass}
											type="number"
											min={0}
											step="0.01"
											value={restockTotal[item.id] ?? ""}
											onChange={(e) => {
												const next = e.target.value;
												setRestockTotal((prev) => ({ ...prev, [item.id]: next }));
												const amount = Number(restockQty[item.id]) || 0;
												if (next && amount) {
													setRestockPrice((prev) => ({ ...prev, [item.id]: String(Number(next) / amount) }));
												}
											}}
											placeholder={t("admin.totalCost")}
										/>
										<label className="text-xs text-deep-brown/70 md:col-span-2">
											{t("admin.invoicePlace")}
											<input
												key={`${item.id}-${restockInvoice[item.id]?.name ?? "none"}`}
												className="mt-1 block w-full text-xs"
												type="file"
												accept="image/jpeg,image/png,image/webp,application/pdf"
												onChange={(e) =>
													setRestockInvoice((prev) => ({
														...prev,
														[item.id]: e.target.files?.[0] ?? null,
													}))
												}
											/>
										</label>
										<Button
											type="button"
											size="sm"
											disabled={!Number(restockQty[item.id]) || restock.isPending}
											onClick={() => setConfirmRestock(item)}
										>
											{t("admin.restock")}
										</Button>
									</div>
									<div className="grid gap-2 md:grid-cols-[1fr_auto]">
										<input
											className={inputClass}
											type="number"
											min={0.001}
											step="0.001"
											value={useQty[item.id] ?? ""}
											onChange={(e) => setUseQty((prev) => ({ ...prev, [item.id]: e.target.value }))}
											placeholder={t("admin.useStockQty")}
										/>
										<Button
											type="button"
											size="sm"
											variant="outline"
											disabled={!Number(useQty[item.id])}
											onClick={() => useStock.mutate({ id: item.id })}
										>
											{t("admin.recordUse")}
										</Button>
									</div>
								</div>
							) : null}
						</li>
					);
				})}
			</ul>
			<div className="space-y-2">
				<h2 className="font-serif text-2xl">{t("admin.recentRestocks")}</h2>
				{(query.data?.receipts ?? []).length === 0 ? (
					<p className="text-sm text-deep-brown/60">{t("admin.empty")}</p>
				) : (
					<ul className="space-y-2">
						{(query.data?.receipts ?? []).map((receipt) => (
							<li
								key={receipt.id}
								className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-brown/25 bg-white px-4 py-3 text-sm shadow-sm"
							>
								<div>
									<p className="font-medium">
										{receipt.name} · {receipt.sku}
									</p>
									<p className="text-deep-brown/65">
										{receipt.purchaseQuantity} {t(`admin.units.${receipt.purchaseUnit}`, { defaultValue: receipt.purchaseUnit })} ·{" "}
										{egpFromPiasters(receipt.costPiasters)} {t("book.egp")}
										{receipt.reversed ? ` · ${t("admin.restockReversed")}` : ""}
									</p>
								</div>
								<div className="flex flex-wrap gap-2">
									{receipt.hasInvoice ? (
										<Button type="button" size="sm" variant="outline" onClick={() => void openInvoice(receipt.id)}>
											{t("admin.openInvoice")}
										</Button>
									) : receipt.reversed ? null : (
										<label className="text-xs text-deep-brown/70">
											{t("admin.invoicePlace")}
											<input
												className="mt-1 block text-xs"
												type="file"
												accept="image/jpeg,image/png,image/webp,application/pdf"
												onChange={(e) => {
													const file = e.target.files?.[0];
													if (file) void attachInvoice(receipt.id, file);
												}}
											/>
										</label>
									)}
									{receipt.reversed ? null : (
										<Button type="button" size="sm" variant="outline" onClick={() => setReverseId(receipt.id)}>
											{t("admin.reverseRestock")}
										</Button>
									)}
								</div>
							</li>
						))}
					</ul>
				)}
			</div>
			{confirmRestock ? (
				<div className="fixed inset-0 z-50 flex items-end justify-center bg-deep-brown/40 p-4 sm:items-center">
					<div className="w-full max-w-md rounded-2xl bg-ivory p-5 shadow-xl">
						<h2 className="font-serif text-2xl">{t("admin.confirmRestock")}</h2>
						<p className="mt-2 text-sm text-deep-brown/75">
							{t("admin.confirmRestockBody", {
								name: confirmRestock.name,
								quantity: restockQty[confirmRestock.id] ?? "",
								unit: t(`admin.units.${confirmRestock.purchaseUnit}`, { defaultValue: confirmRestock.purchaseUnit }),
								total: restockTotal[confirmRestock.id] || restockPrice[confirmRestock.id] || "0",
							})}
						</p>
						<div className="mt-4 flex gap-2">
							<Button
								type="button"
								disabled={restock.isPending}
								onClick={() => restock.mutate({ id: confirmRestock.id })}
							>
								{t("admin.confirmRestockAction")}
							</Button>
							<Button type="button" variant="outline" onClick={() => setConfirmRestock(null)}>
								{t("admin.close")}
							</Button>
						</div>
					</div>
				</div>
			) : null}
			{reverseId ? (
				<div className="fixed inset-0 z-50 flex items-end justify-center bg-deep-brown/40 p-4 sm:items-center">
					<div className="w-full max-w-md rounded-2xl bg-ivory p-5 shadow-xl">
						<h2 className="font-serif text-2xl">{t("admin.reverseRestock")}</h2>
						<p className="mt-2 text-sm text-deep-brown/75">{t("admin.reverseRestockBody")}</p>
						<div className="mt-4 flex gap-2">
							<Button
								type="button"
								disabled={reverseRestock.isPending}
								onClick={() => reverseRestock.mutate(reverseId)}
							>
								{t("admin.reverseRestock")}
							</Button>
							<Button type="button" variant="outline" onClick={() => setReverseId(null)}>
								{t("admin.close")}
							</Button>
						</div>
					</div>
				</div>
			) : null}
		</section>
	);
}

type RecipeLine = {
	sku: string;
	name: string;
	quantity: number;
	unit?: string;
	lineCostPiasters?: number | null;
	missing?: boolean;
};

type CostedRecipe = {
	items: RecipeLine[];
	costPiasters: number;
	pricePiasters: number;
	marginPiasters: number;
};

export function AdminRecipesPage() {
	const { t, i18n } = useTranslation();
	const getToken = useToken();
	const queryClient = useQueryClient();
	const [serviceId, setServiceId] = useState("");
	const [lines, setLines] = useState<RecipeLine[]>([]);
	const [msg, setMsg] = useState("");
	const services = useQuery({
		queryKey: ["admin-services"],
		queryFn: () =>
			adminJson<{
				services: Array<{ id: string; slug: string; nameEn: string; nameAr: string; currentPricePiasters: number }>;
			}>("/api/admin/services", getToken),
	});
	const inventory = useQuery({
		queryKey: ["admin-inventory"],
		queryFn: () =>
			adminJson<{ items: Array<{ sku: string; name: string; unit: string }> }>(
				"/api/admin/inventory",
				getToken,
			),
	});
	const recipes = useQuery({
		queryKey: ["admin-recipes"],
		queryFn: () => adminJson<{ recipes: Record<string, CostedRecipe> }>("/api/admin/recipes", getToken),
	});
	const serviceName = (service: { nameEn: string; nameAr: string }) =>
		i18n.language === "ar" ? service.nameAr : service.nameEn;
	const selected = recipes.data?.recipes?.[serviceId];
	useEffect(() => {
		if (!serviceId) {
			setLines([]);
			return;
		}
		setLines(
			(recipes.data?.recipes?.[serviceId]?.items ?? []).map((item) => ({
				sku: item.sku,
				name: item.name,
				quantity: item.quantity,
				unit: item.unit,
			})),
		);
	}, [serviceId, recipes.data]);
	const save = useMutation({
		mutationFn: () =>
			adminJson(`/api/admin/recipes/${serviceId}`, getToken, {
				method: "PUT",
				body: JSON.stringify({
					items: lines
						.filter((line) => line.sku && line.quantity > 0)
						.map((line) => ({
							sku: line.sku,
							name: line.name,
							quantity: line.quantity,
							unit: line.unit,
						})),
				}),
			}),
		onSuccess: () => {
			setMsg(t("admin.recipeSaved"));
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
	const addLine = () => {
		const material = inventory.data?.items?.[0];
		setLines((prev) => [
			...prev,
			{
				sku: material?.sku ?? "",
				name: material?.name ?? "",
				quantity: 1,
				unit: material?.unit ?? "pcs",
			},
		]);
	};
	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.recipes")}</h1>
			<p className="text-sm text-deep-brown/70">{t("admin.recipesHelp")}</p>
			<p className="text-sm text-deep-brown/70">{t("admin.recipeUnitHelp")}</p>
			<AdminCreateFold label={t("admin.uploadWorksheet")}>
			<div className="space-y-2 rounded-2xl border border-rose-brown/25 bg-white p-4">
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
			</div>
			</AdminCreateFold>
			{msg ? <p className="text-sm">{msg}</p> : null}
			<AdminCreateFold label={t("admin.editRecipe")}>
			<Panel className="space-y-3">
				<select
					className={inputClass}
					value={serviceId}
					onChange={(e) => setServiceId(e.target.value)}
				>
					<option value="">{t("admin.selectService")}</option>
					{(services.data?.services ?? []).map((service) => (
						<option key={service.id} value={service.id}>
							{serviceName(service)}
						</option>
					))}
				</select>
				{serviceId ? (
					<>
						<div className="overflow-x-auto">
							<table className="w-full min-w-[720px] border-collapse text-sm">
								<thead>
									<tr className="border-b border-nude text-start">
										<th className="p-2 font-medium">{t("admin.materialCode")}</th>
										<th className="p-2 font-medium">{t("admin.itemName")}</th>
										<th className="p-2 font-medium">{t("admin.unit")}</th>
										<th className="p-2 font-medium">{t("admin.quantity")}</th>
										<th className="p-2 font-medium">{t("admin.calculatedCost")}</th>
										<th className="p-2" />
									</tr>
								</thead>
								<tbody>
									{lines.map((line, index) => {
										const saved = selected?.items.find(
											(item) =>
												item.sku === line.sku &&
												item.quantity === line.quantity &&
												(item.unit ?? "pcs") === (line.unit ?? "pcs"),
										);
										return (
											<tr key={`${line.sku}-${index}`} className="border-b border-nude/40">
												<td className="p-2">
													<select
														className={inputClass}
														value={line.sku}
														onChange={(e) => {
															const material = inventory.data?.items.find((item) => item.sku === e.target.value);
															setLines((prev) =>
																prev.map((row, rowIndex) =>
																	rowIndex === index
																		? {
																				...row,
																				sku: e.target.value,
																				name: material?.name ?? row.name,
																				unit: material?.unit ?? row.unit,
																			}
																		: row,
																),
															);
														}}
													>
														<option value="">{t("admin.selectMaterial")}</option>
														{(inventory.data?.items ?? []).map((item) => (
															<option key={item.sku} value={item.sku}>
																{item.sku} · {item.name} · {t(`admin.units.${item.unit}`, { defaultValue: item.unit })}
															</option>
														))}
													</select>
												</td>
												<td className="p-2">{line.name}</td>
												<td className="p-2">
													<select
														className={inputClass}
														value={line.unit ?? "pcs"}
														onChange={(e) =>
															setLines((prev) =>
																prev.map((row, rowIndex) =>
																	rowIndex === index ? { ...row, unit: e.target.value } : row,
																),
															)
														}
													>
														{INVENTORY_UNITS.map((value) => (
															<option key={value} value={value}>
																{t(`admin.units.${value}`)}
															</option>
														))}
													</select>
												</td>
												<td className="p-2">
													<input
														className={inputClass}
														type="number"
														min={0.001}
														step="0.001"
														value={line.quantity}
														onChange={(e) =>
															setLines((prev) =>
																prev.map((row, rowIndex) =>
																	rowIndex === index
																		? { ...row, quantity: Number(e.target.value) || 0 }
																		: row,
																),
															)
														}
													/>
												</td>
												<td className="p-2">
													{saved?.lineCostPiasters != null
														? `${egpFromPiasters(saved.lineCostPiasters)} ${t("book.egp")}`
														: t("admin.costAfterSave")}
												</td>
												<td className="p-2">
													<Button
														type="button"
														size="sm"
														variant="outline"
														onClick={() => setLines((prev) => prev.filter((_, rowIndex) => rowIndex !== index))}
													>
														{t("admin.removeLine")}
													</Button>
												</td>
											</tr>
										);
									})}
								</tbody>
							</table>
						</div>
						<div className="flex flex-wrap gap-2">
							<Button type="button" variant="outline" onClick={addLine}>
								{t("admin.addRecipeLine")}
							</Button>
							<Button type="button" onClick={() => save.mutate()} disabled={save.isPending}>
								{t("admin.saveRecipe")}
							</Button>
						</div>
						{selected ? (
							<div className="grid gap-3 sm:grid-cols-3">
								<p>
									{t("admin.recipeCost")}: {egpFromPiasters(selected.costPiasters)} {t("book.egp")}
								</p>
								<p>
									{t("admin.servicePrice")}: {egpFromPiasters(selected.pricePiasters)} {t("book.egp")}
								</p>
								<p className={selected.marginPiasters < 0 ? "text-rose-brown" : ""}>
									{t("admin.margin")}: {egpFromPiasters(selected.marginPiasters)} {t("book.egp")}
									{" · "}
									{selected.marginPiasters < 0
										? t("admin.negativeMargin")
										: selected.marginPiasters > 0
											? t("admin.positiveMargin")
											: t("admin.evenMargin")}
								</p>
							</div>
						) : null}
					</>
				) : null}
			</Panel>
			</AdminCreateFold>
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
			<AdminCreateFold label={t("admin.generatePromos")}>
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
			</AdminCreateFold>
			<ul className="space-y-2">
				{(query.data?.promotions ?? []).map((p) => (
					<li key={p.id}>
						<Panel className="text-sm">
							{p.code}
							{p.percentOff != null ? ` · ${p.percentOff}%` : ""}
							{p.amountOffPiasters != null ? ` · ${egpFromPiasters(p.amountOffPiasters)} ${t("book.egp")}` : ""}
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
					actorEmail: string | null;
					category: "login" | "add" | "edit" | "delete";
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
			<p className="text-sm text-deep-brown/70">{t("admin.auditHelp")}</p>
			{(["login", "add", "edit", "delete"] as const).map((category) => {
				const logs = (query.data?.logs ?? []).filter((log) => log.category === category);
				return (
					<div key={category} className="space-y-2">
						<h2 className="font-medium">{t(`admin.auditCat.${category}`)}</h2>
						{logs.length === 0 ? <p className="text-sm text-deep-brown/55">{t("admin.empty")}</p> : null}
						<ul className="space-y-2">
							{logs.map((log) => (
								<li key={log.id}>
									<Panel>
										<p className="font-medium">
											{t(`admin.auditAction.${log.action.replaceAll(".", "_")}`, {
												defaultValue: log.action,
											})}
										</p>
										<p className="text-sm text-deep-brown/70">
											{log.actorEmail ?? t("admin.unknownActor")} · {log.entityType}
											{log.entityId ? ` · ${log.entityId.slice(0, 8)}` : ""}
										</p>
										<p className="text-xs text-deep-brown/55">
											{new Date(log.createdAt).toLocaleString()} · IP {log.ip ?? "—"}
										</p>
									</Panel>
								</li>
							))}
						</ul>
					</div>
				);
			})}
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
			<AdminCreateFold label={t("admin.saveSettings")}>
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
			</AdminCreateFold>
		</section>
	);
}

export function AdminReportsCashPage() {
	const { t, i18n } = useTranslation();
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
		staleTime: 0,
	});
	const query = useQuery({
		queryKey: ["reports", from, to],
		queryFn: () =>
			adminJson<Record<string, unknown>>(`/api/admin/reports?from=${from}&to=${to}`, getToken),
		staleTime: 0,
	});
	const pie = [
		{
			label: t("admin.moneyIn"),
			value: Number(query.data?.cashCollectedPiasters ?? 0),
			color: "#C4A094",
		},
		{
			label: t("admin.moneyOut"),
			value: Number(query.data?.expensesPiasters ?? 0),
			color: "#3A2F2C",
		},
		{
			label: t("admin.refunds"),
			value: Number(query.data?.refundsPiasters ?? 0),
			color: "#E8D9CF",
		},
	].filter((s) => s.value > 0);

	return (
		<section className="space-y-4">
			<h1 className="font-serif text-4xl">{t("admin.reports")}</h1>
			<p className="text-sm text-deep-brown/70">{t("admin.reportsHelp")}</p>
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
						<CashFlowChart points={overview.data.cash.daily} />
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
						["cashCollectedPiasters", t("admin.moneyIn")],
						["expensesPiasters", t("admin.moneyOut")],
						["refundsPiasters", t("admin.refunds")],
						["netOperatingCashSurplusPiasters", t("admin.monthNet")],
						["earnedRevenuePiasters", t("admin.earnedRevenue")],
						["outstandingBalancesPiasters", t("admin.outstanding")],
						["inventoryValuePiasters", t("admin.inventoryValue")],
						["materialPurchasesPiasters", t("admin.materialPurchases")],
						["materialCostPiasters", t("admin.materialCost")],
						["serviceMarginPiasters", t("admin.serviceMargin")],
					] as const
				).map(([key, label]) => (
					<Panel key={key}>
						<p className="text-xs uppercase text-deep-brown/55">{label}</p>
						<p className="mt-1 text-2xl">
							{typeof query.data?.[key] === "number"
								? `${egpFromPiasters(query.data[key] as number)} ${t("book.egp")}`
								: "—"}
						</p>
					</Panel>
				))}
			</div>
			<Panel>
				<h2 className="mb-2 font-medium">{t("admin.recipeMargins")}</h2>
				<div className="overflow-x-auto">
					<table className="w-full min-w-[640px] border-collapse text-sm">
						<thead>
							<tr className="border-b border-nude text-start">
								<th className="p-2 font-medium">{t("admin.services")}</th>
								<th className="p-2 font-medium">{t("admin.servicePrice")}</th>
								<th className="p-2 font-medium">{t("admin.recipeCost")}</th>
								<th className="p-2 font-medium">{t("admin.margin")}</th>
							</tr>
						</thead>
						<tbody>
							{((query.data?.recipeMargins as Array<{
								serviceId: string;
								nameEn: string;
								nameAr: string;
								pricePiasters: number;
								costPiasters: number;
								marginPiasters: number;
							}> | undefined) ?? []).map((row) => (
								<tr key={row.serviceId} className="border-b border-nude/40">
									<td className="p-2">{i18n.language === "ar" ? row.nameAr : row.nameEn}</td>
									<td className="p-2">{egpFromPiasters(row.pricePiasters)} {t("book.egp")}</td>
									<td className="p-2">{egpFromPiasters(row.costPiasters)} {t("book.egp")}</td>
									<td className={`p-2 ${row.marginPiasters < 0 ? "text-rose-brown" : ""}`}>
										{egpFromPiasters(row.marginPiasters)} {t("book.egp")}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</Panel>
			<div className="grid gap-4 lg:grid-cols-2">
				<Panel>
					<h2 className="mb-2 font-medium">{t("admin.moneyIn")}</h2>
					<ul className="space-y-2 text-sm">
						{((query.data?.paymentLines as Array<{
							customerName: string;
							amountPiasters: number;
							method: string;
							collectedOn: string;
							notes: string | null;
						}> | undefined) ?? []).map((row, index) => (
							<li key={`${row.collectedOn}-${index}`} className="flex justify-between gap-2 border-b border-nude/40 py-1">
								<span>
									{row.customerName} · {t(`admin.payMethod.${row.method}`, { defaultValue: row.method })}
									{row.notes ? ` · ${row.notes}` : ""}
								</span>
								<span>
									{egpFromPiasters(row.amountPiasters)} {t("book.egp")} · {row.collectedOn}
								</span>
							</li>
						))}
					</ul>
					{!query.isPending &&
					!((query.data?.paymentLines as unknown[] | undefined)?.length) ? (
						<p className="text-sm text-deep-brown/60">{t("admin.noMoneyIn")}</p>
					) : null}
				</Panel>
				<Panel>
					<h2 className="mb-2 font-medium">{t("admin.moneyOut")}</h2>
					<ul className="space-y-2 text-sm">
						{((query.data?.expenseLines as Array<{
							amountPiasters: number;
							category: string;
							incurredOn: string;
							notes: string | null;
						}> | undefined) ?? []).map((row, index) => (
							<li key={`${row.incurredOn}-${index}`} className="flex justify-between gap-2 border-b border-nude/40 py-1">
								<span>
									{t(`admin.expense.${row.category}`, { defaultValue: row.category })}
									{row.notes ? ` · ${row.notes}` : ""}
								</span>
								<span>
									{egpFromPiasters(row.amountPiasters)} {t("book.egp")} · {row.incurredOn}
								</span>
							</li>
						))}
					</ul>
					{!query.isPending &&
					!((query.data?.expenseLines as unknown[] | undefined)?.length) ? (
						<p className="text-sm text-deep-brown/60">{t("admin.noMoneyOut")}</p>
					) : null}
				</Panel>
			</div>
		</section>
	);
}

// silence unused import if tree-shaken oddly
void piastersFromEgp;

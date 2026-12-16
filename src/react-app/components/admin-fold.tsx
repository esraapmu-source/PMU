import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

export function AdminCreateFold({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) {
	const { t } = useTranslation();
	const [open, setOpen] = useState(false);
	return (
		<div className="space-y-3">
			<button
				type="button"
				className="inline-flex items-center gap-2 rounded-full bg-deep-brown px-4 py-2 text-sm text-white"
				aria-expanded={open}
				onClick={() => setOpen((value) => !value)}
			>
				<span aria-hidden="true" className="text-lg leading-none">
					{open ? "−" : "+"}
				</span>
				{open ? t("admin.foldItem") : label}
			</button>
			{open ? children : null}
		</div>
	);
}

export function AdminRowFold({
	summary,
	children,
}: {
	summary: ReactNode;
	children: ReactNode;
}) {
	const { t } = useTranslation();
	const [open, setOpen] = useState(false);
	return (
		<div className="rounded-2xl border border-rose-brown/25 bg-white shadow-sm">
			<button
				type="button"
				className="flex w-full items-center justify-between gap-3 px-4 py-3 text-start"
				aria-expanded={open}
				onClick={() => setOpen((value) => !value)}
			>
				<div className="min-w-0 flex-1">{summary}</div>
				<span className="shrink-0 text-sm underline">
					{open ? t("admin.foldItem") : t("admin.unfoldItem")}
				</span>
			</button>
			{open ? <div className="space-y-3 border-t border-rose-brown/15 px-4 py-4">{children}</div> : null}
		</div>
	);
}

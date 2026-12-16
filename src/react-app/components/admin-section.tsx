import type { ReactNode } from "react";

const TONES = {
	plain: {
		header: "bg-nude/45 text-deep-brown",
		help: "text-deep-brown/70",
		action: "text-deep-brown underline",
	},
	client: {
		header: "bg-[#f0e2d8] text-deep-brown",
		help: "text-deep-brown/70",
		action: "text-deep-brown underline",
	},
	treatment: {
		header: "bg-[#8C4A3A] text-white",
		help: "text-white/80",
		action: "text-white underline",
	},
	followup: {
		header: "bg-[#8A7340] text-white",
		help: "text-white/80",
		action: "text-white underline",
	},
	visit: {
		header: "bg-[#2F6F6A] text-white",
		help: "text-white/80",
		action: "text-white underline",
	},
	payment: {
		header: "bg-[#6B4C7A] text-white",
		help: "text-white/80",
		action: "text-white underline",
	},
} as const;

export function AdminSection({
	tone = "plain",
	title,
	help,
	action,
	children,
}: {
	tone?: keyof typeof TONES;
	title: string;
	help?: string;
	action?: ReactNode;
	children: ReactNode;
}) {
	const style = TONES[tone];
	return (
		<section className="overflow-hidden rounded-2xl border border-rose-brown/25 bg-white shadow-sm">
			<div className={`flex flex-wrap items-start justify-between gap-3 px-5 py-4 ${style.header}`}>
				<div className="min-w-0">
					<h2 className="font-serif text-2xl leading-tight">{title}</h2>
					{help ? <p className={`mt-1 text-sm ${style.help}`}>{help}</p> : null}
				</div>
				{action ? <div className={`text-sm ${style.action}`}>{action}</div> : null}
			</div>
			<div className="space-y-4 p-5">{children}</div>
		</section>
	);
}

export const adminInputClass =
	"w-full rounded-xl border border-rose-brown/35 bg-white px-3 py-2.5 text-sm text-deep-brown";

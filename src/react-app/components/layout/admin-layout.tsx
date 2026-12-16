import { useState } from "react";
import { NavLink, Outlet } from "react-router";
import { Menu, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AdminGate } from "@/components/admin-gate";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Button } from "@/components/ui/button";
import { usePublicConfig } from "@/hooks/use-public-config";
import { ADMIN_NAV_GROUPS } from "@/lib/admin-nav";
import { BookingNotice } from "@/components/booking-notice";
import { OWNER_LOGO_SRC } from "../../../shared/gallery";
import { cn } from "@/lib/utils";

export function AdminLayout() {
	const { t } = useTranslation();
	const [open, setOpen] = useState(false);
	const publicConfig = usePublicConfig();
	const clerkEnabled = Boolean(publicConfig.data?.clerkPublishableKey);

	return (
		<div className="min-h-dvh bg-ivory text-deep-brown md:grid md:grid-cols-[16rem_1fr]">
			<header className="flex items-center justify-between border-b border-nude px-4 py-3 md:hidden">
				<div className="flex min-w-0 items-center gap-2">
					<img
						src={`${OWNER_LOGO_SRC}?v=3`}
						alt=""
						className="h-9 w-auto object-contain mix-blend-multiply"
					/>
					<p className="truncate font-serif text-lg">{t("admin.title")}</p>
				</div>
				<Button
					type="button"
					variant="outline"
					size="sm"
					aria-expanded={open}
					onClick={() => setOpen((value) => !value)}
				>
					{open ? <X size={18} /> : <Menu size={18} />}
				</Button>
			</header>
			<aside
				className={cn(
					"border-nude bg-ivory md:sticky md:top-0 md:block md:h-dvh md:overflow-y-auto md:border-e",
					open ? "block border-b" : "hidden",
				)}
			>
				<div className="hidden px-4 py-6 md:block">
					<img
						src={`${OWNER_LOGO_SRC}?v=3`}
						alt="Let's Glow"
						className="mb-3 h-14 w-auto max-w-full object-contain mix-blend-multiply"
					/>
					<p className="font-serif text-2xl">{t("admin.title")}</p>
					<p className="mt-1 text-sm text-deep-brown/70">{t("admin.subtitle")}</p>
				</div>
				<nav className="flex flex-col gap-4 px-3 pb-6">
					{ADMIN_NAV_GROUPS.map((group) => (
						<div key={group.key} className="flex flex-col gap-1">
							<p className="px-3 pt-2 text-[11px] uppercase tracking-wide text-deep-brown/45">
								{t(group.key)}
							</p>
							{group.items.map((item) => (
								<NavLink
									key={item.to}
									to={item.to}
									end={item.to === "/admin"}
									onClick={() => setOpen(false)}
									className={({ isActive }) =>
										cn(
											"rounded-lg px-3 py-2 text-sm",
											isActive
												? "bg-nude text-deep-brown"
												: "text-deep-brown/75 hover:bg-nude/50",
										)
									}
								>
									{t(item.key)}
								</NavLink>
							))}
						</div>
					))}
				</nav>
			</aside>
			<div className="flex min-h-dvh flex-col">
				<div className="hidden items-center justify-end gap-3 border-b border-nude px-6 py-3 md:flex">
					<NavLink to="/" className="text-sm text-deep-brown/70">
						{t("nav.home")}
					</NavLink>
					<LanguageSwitcher />
				</div>
				<main className="flex-1 bg-[#f4ece6] px-4 py-6 md:px-8">
					<AdminGate clerkEnabled={clerkEnabled}>
						{clerkEnabled ? <BookingNotice /> : null}
						<Outlet />
					</AdminGate>
				</main>
			</div>
		</div>
	);
}

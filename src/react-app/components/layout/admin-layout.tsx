import { useState } from "react";
import { NavLink, Outlet } from "react-router";
import { Menu, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AdminGate } from "@/components/admin-gate";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Button } from "@/components/ui/button";
import { usePublicConfig } from "@/hooks/use-public-config";
import { ADMIN_NAV } from "@/lib/admin-nav";
import { cn } from "@/lib/utils";

export function AdminLayout() {
	const { t } = useTranslation();
	const [open, setOpen] = useState(false);
	const publicConfig = usePublicConfig();
	const clerkEnabled = Boolean(publicConfig.data?.clerkPublishableKey);

	return (
		<div className="min-h-dvh bg-ivory text-deep-brown md:grid md:grid-cols-[16rem_1fr]">
			<header className="flex items-center justify-between border-b border-nude px-4 py-3 md:hidden">
				<p className="font-serif text-xl">{t("admin.title")}</p>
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
					<p className="font-serif text-2xl">{t("admin.title")}</p>
					<p className="mt-1 text-sm text-deep-brown/70">{t("admin.subtitle")}</p>
				</div>
				<nav className="flex flex-col gap-1 px-3 pb-6">
					{ADMIN_NAV.map((item) => (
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
				</nav>
			</aside>
			<div className="flex min-h-dvh flex-col">
				<div className="hidden items-center justify-end gap-3 border-b border-nude px-6 py-3 md:flex">
					<NavLink to="/" className="text-sm text-deep-brown/70">
						{t("nav.home")}
					</NavLink>
					<LanguageSwitcher />
				</div>
				<main className="flex-1 px-4 py-6 md:px-8">
					<AdminGate clerkEnabled={clerkEnabled}>
						<Outlet />
					</AdminGate>
				</main>
			</div>
		</div>
	);
}

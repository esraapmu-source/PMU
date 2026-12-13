import { useTranslation } from "react-i18next";
import { useHealth } from "@/hooks/use-health";

export function AdminOverviewPage() {
	const { t } = useTranslation();
	const health = useHealth();

	return (
		<section className="space-y-6">
			<div>
				<h1 className="font-serif text-4xl">{t("admin.overview")}</h1>
				<p className="mt-2 text-deep-brown/70">{t("admin.subtitle")}</p>
				<p className="mt-2 text-sm text-deep-brown/60">{t("admin.signInHint")}</p>
			</div>
			<div className="rounded-2xl border border-nude bg-white/50 p-5">
				<h2 className="text-sm uppercase tracking-wide text-rose-brown">
					{t("admin.health")}
				</h2>
				{health.isPending ? <p className="mt-2">{t("health.loading")}</p> : null}
				{health.isError ? <p className="mt-2">{t("health.error")}</p> : null}
				{health.data ? (
					<dl className="mt-3 grid gap-2 text-sm md:grid-cols-2">
						<div>
							<dt className="text-deep-brown/60">{t("health.ok")}</dt>
							<dd>{health.data.service}</dd>
						</div>
						<div>
							<dt>Neon</dt>
							<dd>{health.data.integrations.database}</dd>
						</div>
						<div>
							<dt>Clerk</dt>
							<dd>{health.data.integrations.clerk}</dd>
						</div>
						<div>
							<dt>Resend</dt>
							<dd>{health.data.integrations.email}</dd>
						</div>
					</dl>
				) : null}
			</div>
		</section>
	);
}

export function AdminPlaceholderPage({ titleKey }: { titleKey: string }) {
	const { t } = useTranslation();
	return (
		<section>
			<h1 className="font-serif text-4xl">{t(titleKey)}</h1>
			<p className="mt-4 max-w-xl text-deep-brown/75">{t("admin.placeholder")}</p>
		</section>
	);
}

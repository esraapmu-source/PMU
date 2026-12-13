import { Show, SignIn, useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";

async function fetchAdminMe(getToken: () => Promise<string | null>) {
	const token = await getToken();
	const headers = new Headers();
	if (token) {
		headers.set("Authorization", `Bearer ${token}`);
	}
	const response = await fetch("/api/admin/me", { headers });
	if (response.status === 401 || response.status === 403) {
		return { ok: false as const, status: response.status };
	}
	if (!response.ok) {
		throw new Error(`admin me ${response.status}`);
	}
	return { ok: true as const, body: await response.json() };
}

function OwnerSession({ children }: { children: ReactNode }) {
	const { t } = useTranslation();
	const { getToken } = useAuth();
	const query = useQuery({
		queryKey: ["admin-me"],
		queryFn: () => fetchAdminMe(getToken),
	});

	if (query.isPending) {
		return <p>{t("admin.checkingAccess")}</p>;
	}
	if (query.isError || query.data?.ok === false) {
		return (
			<section className="max-w-lg space-y-3">
				<h1 className="font-serif text-3xl">{t("admin.accessDenied")}</h1>
				<p className="text-deep-brown/75">{t("admin.accessDeniedBody")}</p>
			</section>
		);
	}
	return children;
}

export function AdminGate({
	clerkEnabled,
	children,
}: {
	clerkEnabled: boolean;
	children: ReactNode;
}) {
	const { t } = useTranslation();

	if (!clerkEnabled) {
		return children;
	}

	return (
		<>
			<Show when="signed-out">
				<div className="mx-auto max-w-md py-8">
					<p className="mb-4 text-sm text-deep-brown/70">
						{t("admin.registrationDisabled")}
					</p>
					<SignIn
						routing="hash"
						signUpUrl="/admin"
						appearance={{
							elements: {
								footerAction: { display: "none" },
							},
						}}
					/>
				</div>
			</Show>
			<Show when="signed-in">
				<OwnerSession>{children}</OwnerSession>
			</Show>
		</>
	);
}

import { useState } from "react";
import { useSearchParams } from "react-router";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";

export function ManageBookingPage() {
	const { t } = useTranslation();
	const [params] = useSearchParams();
	const token = params.get("token") ?? "";
	const [startsAt, setStartsAt] = useState("");
	const [message, setMessage] = useState("");

	const mutate = useMutation({
		mutationFn: async (action: "cancel" | "reschedule") => {
			const response = await fetch("/api/public/booking/manage", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ token, action, startsAt: startsAt || undefined }),
			});
			const json = (await response.json()) as { error?: string; status?: string };
			if (!response.ok) throw new Error(json.error ?? "failed");
			return json;
		},
		onSuccess: (json) => setMessage(json.status ?? "ok"),
		onError: (error) => setMessage(String(error)),
	});

	return (
		<section className="mx-auto max-w-lg space-y-4">
			<h1 className="font-serif text-4xl">{t("manage.title")}</h1>
			<p className="text-deep-brown/75">{t("manage.body")}</p>
			<input
				type="datetime-local"
				className="w-full rounded-xl border border-nude px-3 py-2"
				value={startsAt}
				onChange={(event) => setStartsAt(event.target.value)}
			/>
			<div className="flex gap-2">
				<Button type="button" onClick={() => mutate.mutate("reschedule")} disabled={!token}>
					{t("book.reschedule")}
				</Button>
				<Button
					type="button"
					variant="outline"
					onClick={() => mutate.mutate("cancel")}
					disabled={!token}
				>
					{t("book.cancel")}
				</Button>
			</div>
			{message ? <p>{message}</p> : null}
		</section>
	);
}

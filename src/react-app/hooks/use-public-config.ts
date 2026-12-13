import { useQuery } from "@tanstack/react-query";

export type PublicConfig = {
	clerkPublishableKey: string | null;
	defaultLocale: string;
	timezone: string;
	currency: string;
	ownerEmail: string;
	adminRegistration: "disabled";
};

async function fetchPublicConfig(): Promise<PublicConfig> {
	const response = await fetch("/api/public/config");
	if (!response.ok) {
		throw new Error(`config ${response.status}`);
	}
	const json = (await response.json()) as PublicConfig;
	if ("databaseUrl" in json || "DATABASE_URL" in json) {
		throw new Error("public_config_leaked_database_url");
	}
	return json;
}

export function usePublicConfig() {
	return useQuery({
		queryKey: ["public-config"],
		queryFn: fetchPublicConfig,
	});
}

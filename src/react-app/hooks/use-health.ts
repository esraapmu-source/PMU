import { useQuery } from "@tanstack/react-query";

export type HealthPayload = {
	ok: boolean;
	service: string;
	time: string;
	integrations: {
		database: string;
		clerk: string;
		email: string;
	};
};

async function fetchHealth(): Promise<HealthPayload> {
	const response = await fetch("/api/health");
	if (!response.ok) {
		throw new Error(`health ${response.status}`);
	}
	return (await response.json()) as HealthPayload;
}

export function useHealth() {
	return useQuery({
		queryKey: ["health"],
		queryFn: fetchHealth,
	});
}

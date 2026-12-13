import { ClerkProvider } from "@clerk/react";
import App from "./App";
import { usePublicConfig } from "./hooks/use-public-config";

export function Root() {
	const config = usePublicConfig();
	if (config.isPending) {
		return <p className="p-6 text-deep-brown">…</p>;
	}

	const publishableKey = config.data?.clerkPublishableKey;
	if (publishableKey) {
		return (
			<ClerkProvider publishableKey={publishableKey} afterSignOutUrl="/admin">
				<App />
			</ClerkProvider>
		);
	}

	return <App />;
}

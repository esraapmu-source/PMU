import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import "./i18n";
import "./index.css";
import { queryClient } from "./lib/query-client.ts";
import { Root } from "./root.tsx";

if ("serviceWorker" in navigator) {
	void navigator.serviceWorker.register("/sw.js");
}

createRoot(document.getElementById("root")!).render(
	<StrictMode>
		<QueryClientProvider client={queryClient}>
			<Root />
		</QueryClientProvider>
	</StrictMode>,
);

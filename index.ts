import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { TOKENHUB_ENDPOINTS, TOKENHUB_PROVIDER_IDS } from "./src/endpoints.ts";
import { withAcceptedThinkingType } from "./src/payload.ts";
import { createTokenHubProvider } from "./src/provider.ts";

export default function registerTokenHub(pi: ExtensionAPI): void {
	for (const endpoint of TOKENHUB_ENDPOINTS) {
		pi.registerProvider(createTokenHubProvider(endpoint));
	}

	pi.on("before_provider_request", (event, ctx) => {
		const provider = ctx.model?.provider;
		if (provider === undefined || !TOKENHUB_PROVIDER_IDS.has(provider)) return;
		return withAcceptedThinkingType(event.payload);
	});
}

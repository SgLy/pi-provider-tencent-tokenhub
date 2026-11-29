import type { Provider, ProviderStreams } from "@earendil-works/pi-ai";
import { envApiKeyAuth, openAICompletionsApi } from "@earendil-works/pi-ai/compat";
import type { TokenHubEndpoint } from "./endpoints.ts";
import { createModelCatalog, type ModelCatalogOptions } from "./refresh.ts";

let completions: ProviderStreams | undefined;

const completionsApi = (): ProviderStreams => (completions ??= openAICompletionsApi());

export function createTokenHubProvider(endpoint: TokenHubEndpoint, options: ModelCatalogOptions = {}): Provider {
	const catalog = createModelCatalog(endpoint, options);
	return {
		id: endpoint.providerId,
		name: endpoint.name,
		baseUrl: endpoint.baseUrl,
		auth: { apiKey: envApiKeyAuth(`${endpoint.name} API key`, [endpoint.apiKeyEnv]) },
		getModels: () => catalog.getModels(),
		refreshModels: (context) => catalog.refreshModels(context),
		stream: (model, context, streamOptions) => completionsApi().stream(model, context, streamOptions),
		streamSimple: (model, context, streamOptions) => completionsApi().streamSimple(model, context, streamOptions),
	};
}

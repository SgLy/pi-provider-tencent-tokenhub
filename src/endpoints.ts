export type TokenHubSite = "cn" | "intl";

export interface TokenHubEndpoint {
	readonly site: TokenHubSite;
	readonly providerId: string;
	readonly name: string;
	readonly baseUrl: string;
	readonly apiKeyEnv: string;
}

/** API keys do not cross sites, so each site gets its own provider and environment variable. */
export const TOKENHUB_ENDPOINTS: readonly TokenHubEndpoint[] = [
	{
		site: "cn",
		providerId: "tencent-tokenhub",
		name: "Tencent TokenHub (Guangzhou)",
		baseUrl: "https://tokenhub.tencentmaas.com/v1",
		apiKeyEnv: "TOKENHUB_API_KEY",
	},
	{
		site: "intl",
		providerId: "tencent-tokenhub-intl",
		name: "Tencent TokenHub (Singapore)",
		baseUrl: "https://tokenhub-intl.tencentmaas.com/v1",
		apiKeyEnv: "TOKENHUB_INTL_API_KEY",
	},
];

export const TOKENHUB_PROVIDER_IDS: ReadonlySet<string> = new Set(
	TOKENHUB_ENDPOINTS.map((endpoint) => endpoint.providerId),
);

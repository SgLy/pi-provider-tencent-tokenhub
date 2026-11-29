import { isModelType, type Model, type RefreshModelsContext } from "@earendil-works/pi-ai";
import { catalogModels, discoveredModel } from "./catalog.ts";
import { type DiscoveredModel, fetchModelList, isChatModelId } from "./discovery.ts";
import type { TokenHubEndpoint } from "./endpoints.ts";

/** The platform catalog changes rarely; a shorter window would only add requests. */
const REFRESH_INTERVAL_MS = 30 * 60 * 1000;

export interface ModelCatalog {
	getModels(): readonly Model<"openai-completions">[];
	refreshModels(context: RefreshModelsContext): Promise<void>;
}

export interface ModelCatalogOptions {
	readonly fetchImpl?: typeof fetch;
	readonly now?: () => number;
}

/**
 * Keeps the platform's live model list applied to a catalog whose metadata lives in code. The
 * catalog is authoritative for what exists — the platform list adds ids it does not describe and
 * never removes one, because ids it stops listing (absent or `discontinued`) still answer calls.
 */
export function createModelCatalog(
	endpoint: TokenHubEndpoint,
	options: ModelCatalogOptions = {},
): ModelCatalog {
	const documented = catalogModels(endpoint);
	const documentedById = new Map(documented.map((model) => [model.id, model]));
	const now = options.now ?? Date.now;

	const resolve = (listed: readonly DiscoveredModel[]): Model<"openai-completions">[] => [
		...documented,
		...listed
			.filter((entry) => !documentedById.has(entry.id) && isChatModelId(entry.id))
			.map((entry) => discoveredModel(endpoint, entry)),
	];

	let models: readonly Model<"openai-completions">[] = documented;

	return {
		getModels: () => models,

		async refreshModels(context) {
			if (context.stored) {
				const restored = context.stored.models
					.filter((model): model is Model<"openai-completions"> => isModelType(model, "chat"))
					.map((model) => ({
						id: model.id,
						name: model.name,
						contextWindow: model.contextWindow,
						maxTokens: model.maxTokens,
					}));
				const published = await context.publish({
					update: () => {
						models = resolve(restored);
					},
				});
				if (!published) return;
			}
			if (!context.allowNetwork || context.signal.aborted) return;
			if (
				!context.force &&
				context.stored?.checkedAt !== undefined &&
				now() - context.stored.checkedAt < REFRESH_INTERVAL_MS
			) {
				return;
			}
			const apiKey = context.credential?.type === "api_key" ? context.credential.key : undefined;
			if (apiKey === undefined) return;

			const listed = await fetchModelList({
				baseUrl: context.baseUrl ?? endpoint.baseUrl,
				apiKey,
				signal: context.signal,
				...(options.fetchImpl === undefined ? {} : { fetchImpl: options.fetchImpl }),
			});
			if (context.signal.aborted) return;
			if (listed.length === 0) {
				throw new Error("TokenHub returned an empty model list; keeping the previous catalog");
			}

			const next = resolve(listed);
			await context.publish({
				persist: { models: next, checkedAt: now() },
				update: () => {
					models = next;
				},
			});
		},
	};
}

import { usesAdaptiveThinking } from "./catalog.ts";

interface ThinkingPayload extends Record<string, unknown> {
	model?: unknown;
	thinking?: unknown;
}

/**
 * TokenHub models disagree on the `thinking.type` values they accept: a model that
 * only knows adaptive rejects the enabled that pi sends for every active thinking
 * level. Rewrite it here instead of dropping reasoning control for that model.
 */
export function withAcceptedThinkingType(payload: unknown): ThinkingPayload | undefined {
	if (typeof payload !== "object" || payload === null) return undefined;
	const body = payload as ThinkingPayload;
	const modelId = typeof body.model === "string" ? body.model : undefined;
	const accepted = modelId === undefined || !usesAdaptiveThinking(modelId) ? undefined : "adaptive";
	if (accepted === undefined) return undefined;
	const thinking = body.thinking;
	if (typeof thinking !== "object" || thinking === null) return undefined;
	const record = thinking as Record<string, unknown>;
	if (record.type !== "enabled") return undefined;
	return { ...body, thinking: { ...record, type: accepted } };
}

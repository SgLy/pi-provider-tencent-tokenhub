import type {
	Model,
	ModelInputModality,
	ModelPromptCache,
	OpenAICompletionsCompat,
	SamplingParams,
	ThinkingLevel,
	ThinkingLevelMap,
} from "@earendil-works/pi-ai";
import type { TokenHubEndpoint } from "./endpoints.ts";
import { priceFor, toModelCost } from "./pricing.ts";

/**
 * Capabilities and limits come from TokenHub's two model lists —
 * https://cloud.tencent.com/document/product/1823/130051 and
 * https://www.tencentcloud.com/document/product/1300/78934. Prices live in pricing.ts; the model
 * lists do not publish them.
 */

/**
 * How a model takes its thinking switch. TokenHub documents `thinking.type` as the
 * standard control, but Qwen only reads a top-level boolean and the Kimi K3 family
 * only reads `reasoning_effort`.
 */
type ThinkingControl = "thinking" | "enable-thinking" | "effort";

const THINKING_FORMAT: Readonly<Record<ThinkingControl, "deepseek" | "qwen" | "openai">> = {
	thinking: "deepseek",
	"enable-thinking": "qwen",
	effort: "openai",
};

interface ThinkingSpec {
	readonly control: ThinkingControl;
	/** The model accepts only adaptive and disabled for `thinking.type`. */
	readonly adaptive?: boolean;
	/** False when the vendor rejects or ignores the disabled switch. Defaults to true. */
	readonly canDisable?: boolean;
	/** Effort values the vendor documents; every level outside this list is hidden. */
	readonly efforts?: readonly ThinkingLevel[];
}

interface ModelSpec {
	readonly ids: readonly string[];
	readonly name: string;
	readonly contextWindow: number;
	readonly maxTokens: number;
	readonly input?: ModelInputModality[];
	readonly thinking?: ThinkingSpec;
	readonly promptCache?: ModelPromptCache;
	readonly maxTokensField?: "max_completion_tokens";
	readonly samplingParams?: SamplingParams;
}

const TEXT: ModelInputModality[] = ["text"];
const VISION: ModelInputModality[] = ["text", "image"];

/** Hy4, Hy4 Flash and Hy4 Preview default to `high` and accept only `high` besides `no_think`. */
const HY4_THINKING: ThinkingSpec = { control: "thinking", efforts: ["high"] };

/** The Kimi K3 family reasons through `reasoning_effort` with no off switch. */
const KIMI_EFFORT: ThinkingSpec = { control: "effort", canDisable: false, efforts: ["low", "high", "max"] };

/** GLM 5.4/5.3 keep thinking either way: plain `glm-5.3` ignores `disabled`, the others reject it. */
const GLM_53_THINKING: ThinkingSpec = { control: "thinking", canDisable: false, efforts: ["low", "high", "max"] };

const MINIMAX_THINKING: ThinkingSpec = { control: "thinking", adaptive: true };

/** M3.1 Flash rejects `disabled`; M2.7 ignores it and keeps thinking on. Neither can be switched off. */
const MINIMAX_ALWAYS_THINKING: ThinkingSpec = { control: "thinking", adaptive: true, canDisable: false };

/** MiniMax returns the chain of thought inside `content` unless asked to split it out. */
const MINIMAX_SAMPLING: SamplingParams = { reasoning_split: true };

const MODEL_SPECS: readonly ModelSpec[] = [
	{
		ids: ["hy4-flash"],
		name: "Hy4 Flash",
		contextWindow: 1_024_000,
		maxTokens: 64_000,
		input: VISION,
		thinking: HY4_THINKING,
	},
	{
		ids: ["hy4"],
		name: "Hy4",
		contextWindow: 1_024_000,
		maxTokens: 64_000,
		input: VISION,
		thinking: HY4_THINKING,
	},
	{
		ids: ["hy4-preview"],
		name: "Hy4 Preview",
		contextWindow: 1_024_000,
		maxTokens: 64_000,
		thinking: HY4_THINKING,
	},
	{
		ids: ["hy3"],
		name: "Hy3",
		contextWindow: 256_000,
		maxTokens: 128_000,
		thinking: { control: "thinking", efforts: ["low", "high"] },
	},
	{
		ids: ["hy-mt3-pro", "hy-mt2-pro"],
		name: "Hy-MT3-Pro",
		contextWindow: 8_000,
		maxTokens: 4_000,
	},
	{
		ids: ["hy-mt3-plus", "hy-mt2-plus"],
		name: "Hy-MT3-Plus",
		contextWindow: 8_000,
		maxTokens: 4_000,
	},
	{
		ids: ["hy-mt3-lite", "hy-mt2-lite"],
		name: "Hy-MT3-Lite",
		contextWindow: 8_000,
		maxTokens: 4_000,
	},
	{
		ids: ["hunyuan-role-latest"],
		name: "Hy-Role-Latest",
		contextWindow: 32_000,
		maxTokens: 4_000,
	},
	{
		ids: ["hy-role"],
		name: "Hy-Role",
		contextWindow: 32_000,
		maxTokens: 4_000,
	},
	{
		ids: ["deepseek/deepseek-flash"],
		name: "DeepSeek V4.1 Flash 1017 (direct)",
		contextWindow: 1_024_000,
		maxTokens: 384_000,
		input: VISION,
		thinking: { control: "thinking", efforts: ["low", "high", "max"] },
	},
	{
		ids: [
			"deepseek-v4-flash-202605",
			"deepseek-v4-flash-0731",
			"deepseek-v4-flash",
			"deepseek/deepseek-v4-flash-0731",
			"deepseek/deepseek-v4-flash",
		],
		name: "DeepSeek V4 Flash 0731 (direct)",
		contextWindow: 1_024_000,
		maxTokens: 384_000,
		input: VISION,
		thinking: { control: "thinking", efforts: ["low", "high", "max"] },
	},
	{
		ids: ["deepseek-v4-pro-202606", "deepseek/deepseek-v4-pro-0813", "deepseek/deepseek-v4-pro"],
		name: "DeepSeek V4 Pro 0813 (direct)",
		contextWindow: 1_024_000,
		maxTokens: 384_000,
		thinking: { control: "thinking", efforts: ["low", "high", "max"] },
	},
	{
		ids: ["deepseek/deepseek-v4-flash-vision-exp"],
		name: "DeepSeek V4 Flash Vision Exp (direct)",
		contextWindow: 1_024_000,
		maxTokens: 384_000,
		input: VISION,
		thinking: { control: "thinking", efforts: ["low", "high", "max"] },
	},
	{
		ids: ["deepseek-v4.1-flash-1017"],
		name: "DeepSeek V4.1 Flash 1017",
		contextWindow: 1_024_000,
		maxTokens: 384_000,
		input: VISION,
		thinking: { control: "thinking", efforts: ["low", "high", "max"] },
	},
	{
		ids: ["deepseek-v4.1-flash"],
		name: "DeepSeek V4.1 Flash",
		contextWindow: 1_024_000,
		maxTokens: 348_000,
		input: VISION,
		thinking: { control: "thinking", efforts: ["low", "high", "max"] },
	},
	{
		ids: ["deepseek-v4-pro-0813"],
		name: "DeepSeek V4 Pro 0813",
		contextWindow: 1_024_000,
		maxTokens: 384_000,
		thinking: { control: "thinking", efforts: ["low", "high", "max"] },
	},
	{
		ids: ["deepseek-v4-pro"],
		name: "DeepSeek V4 Pro",
		contextWindow: 1_000_000,
		maxTokens: 384_000,
		thinking: { control: "thinking", efforts: ["low", "high", "max"] },
	},
	{
		ids: ["deepseek-v3.2"],
		name: "DeepSeek V3.2",
		contextWindow: 128_000,
		maxTokens: 32_000,
		thinking: { control: "thinking" },
	},
	{
		ids: ["glm-5.4"],
		name: "GLM-5.4",
		contextWindow: 1_024_000,
		maxTokens: 128_000,
		input: VISION,
		thinking: GLM_53_THINKING,
	},
	{
		ids: ["glm-5.3"],
		name: "GLM-5.3",
		contextWindow: 1_024_000,
		maxTokens: 128_000,
		thinking: GLM_53_THINKING,
	},
	{
		ids: ["glm-5.3-flash"],
		name: "GLM-5.3-Flash",
		contextWindow: 1_024_000,
		maxTokens: 128_000,
		input: VISION,
		thinking: GLM_53_THINKING,
	},
	{
		ids: ["glm-5.3-flashx"],
		name: "GLM-5.3-FlashX",
		contextWindow: 1_024_000,
		maxTokens: 128_000,
		input: VISION,
		thinking: GLM_53_THINKING,
	},
	{
		ids: ["glm-5.2"],
		name: "GLM-5.2",
		contextWindow: 1_000_000,
		maxTokens: 128_000,
		thinking: { control: "thinking", efforts: ["minimal", "low", "medium", "high", "xhigh", "max"] },
	},
	{
		ids: ["glm-5v-turbo"],
		name: "GLM-5V-Turbo",
		contextWindow: 200_000,
		maxTokens: 128_000,
		input: VISION,
		thinking: { control: "thinking", canDisable: false },
	},
	{
		ids: ["kimi-k3.1-pro-highspeed"],
		name: "Kimi K3.1 Pro HighSpeed",
		contextWindow: 1_024_000,
		maxTokens: 1_024_000,
		input: VISION,
		thinking: KIMI_EFFORT,
		maxTokensField: "max_completion_tokens",
		promptCache: { short: 300 },
	},
	{
		ids: ["kimi-k3.1-pro"],
		name: "Kimi K3.1 Pro",
		contextWindow: 1_024_000,
		maxTokens: 1_024_000,
		input: VISION,
		thinking: KIMI_EFFORT,
		maxTokensField: "max_completion_tokens",
		promptCache: { short: 300 },
	},
	{
		ids: ["kimi-k3"],
		name: "Kimi K3",
		contextWindow: 1_000_000,
		maxTokens: 1_000_000,
		input: VISION,
		thinking: KIMI_EFFORT,
		promptCache: { short: 300 },
		maxTokensField: "max_completion_tokens",
	},
	{
		ids: ["kimi-k2.8-preview"],
		name: "Kimi K2.8 Preview",
		contextWindow: 1_024_000,
		maxTokens: 1_024_000,
		input: VISION,
		thinking: KIMI_EFFORT,
	},
	{
		ids: ["kimi-k2.7-code-highspeed"],
		name: "Kimi K2.7 Code HighSpeed",
		contextWindow: 256_000,
		maxTokens: 256_000,
		input: VISION,
		thinking: { control: "thinking", canDisable: false },
	},
	{
		ids: ["kimi-k2.7-code"],
		name: "Kimi K2.7 Code",
		contextWindow: 256_000,
		maxTokens: 256_000,
		input: VISION,
		thinking: { control: "thinking", canDisable: false },
	},
	{
		ids: ["kimi-k2.6"],
		name: "Kimi K2.6",
		contextWindow: 256_000,
		maxTokens: 256_000,
		input: VISION,
		thinking: { control: "thinking" },
	},
	{
		ids: ["kimi-k2.5"],
		name: "Kimi K2.5",
		contextWindow: 256_000,
		maxTokens: 16_000,
		thinking: { control: "thinking" },
	},
	{
		ids: ["minimax-m3.1-flash"],
		name: "MiniMax M3.1 Flash",
		contextWindow: 1_024_000,
		maxTokens: 512_000,
		input: VISION,
		thinking: MINIMAX_ALWAYS_THINKING,
		samplingParams: MINIMAX_SAMPLING,
	},
	{
		ids: ["minimax-m3"],
		name: "MiniMax M3",
		contextWindow: 1_000_000,
		maxTokens: 1_000_000,
		input: VISION,
		thinking: MINIMAX_THINKING,
		samplingParams: MINIMAX_SAMPLING,
	},
	{
		ids: ["minimax-m2.7"],
		name: "MiniMax M2.7",
		contextWindow: 200_000,
		maxTokens: 128_000,
		thinking: MINIMAX_ALWAYS_THINKING,
		samplingParams: MINIMAX_SAMPLING,
	},
	{
		ids: ["qwen3.5-flash"],
		name: "Qwen3.5 Flash",
		contextWindow: 991_000,
		maxTokens: 64_000,
		thinking: { control: "enable-thinking" },
	},
	{
		ids: ["qwen3.5-plus"],
		name: "Qwen3.5 Plus",
		contextWindow: 991_000,
		maxTokens: 64_000,
		input: VISION,
		thinking: { control: "enable-thinking" },
	},
	{
		ids: ["mimo-v2.6-pro"],
		name: "MiMo V2.6 Pro",
		contextWindow: 1_024_000,
		maxTokens: 128_000,
		input: VISION,
		thinking: { control: "thinking" },
	},
	{
		ids: ["mimo-v2.6-flash"],
		name: "MiMo V2.6 Flash",
		contextWindow: 1_024_000,
		maxTokens: 128_000,
		input: VISION,
		thinking: { control: "thinking" },
	},
	{
		ids: ["mimo-v2.5-pro"],
		name: "MiMo V2.5 Pro",
		contextWindow: 1_000_000,
		maxTokens: 128_000,
		thinking: { control: "thinking" },
	},
	{
		ids: ["step-5"],
		name: "Step 5",
		contextWindow: 1_024_000,
		maxTokens: 64_000,
		input: VISION,
		thinking: { control: "thinking" },
	},
	{
		ids: ["step-5-preview"],
		name: "Step 5 Preview",
		contextWindow: 1_000_000,
		maxTokens: 64_000,
		input: VISION,
		thinking: { control: "thinking" },
	},
	{
		ids: ["youtu-vita"],
		name: "YT-VITA",
		contextWindow: 128_000,
		maxTokens: 15_000,
		input: VISION,
	},
	{
		ids: ["hy-vision-2.0-instruct"],
		name: "HY-Vision-2.0-Instruct",
		contextWindow: 44_000,
		maxTokens: 16_000,
		input: VISION,
	},
	{
		ids: ["hunyuan-t1-vision-20250916"],
		name: "HY-Vision-1.5-Thinking",
		contextWindow: 40_000,
		maxTokens: 20_000,
		input: VISION,
		thinking: { control: "thinking" },
	},
	{
		ids: ["hunyuan-turbos-vision-video-20250728"],
		name: "HY-Vision-Video",
		contextWindow: 32_000,
		maxTokens: 8_000,
	},
];

const ALL_THINKING_LEVELS: readonly ThinkingLevel[] = ["minimal", "low", "medium", "high", "xhigh", "max"];

function toThinkingLevelMap(spec: ThinkingSpec): ThinkingLevelMap {
	const levelMap: ThinkingLevelMap = spec.canDisable === false ? { off: null } : {};
	if (spec.efforts === undefined) return levelMap;
	for (const level of ALL_THINKING_LEVELS) {
		levelMap[level] = spec.efforts.includes(level) ? level : null;
	}
	return levelMap;
}

function toCompat(spec: ModelSpec): OpenAICompletionsCompat {
	const thinking = spec.thinking;
	return {
		supportsStore: false,
		supportsDeveloperRole: false,
		supportsReasoningEffort: thinking?.efforts !== undefined,
		supportsUsageInStreaming: true,
		maxTokensField: spec.maxTokensField ?? "max_tokens",
		...(thinking === undefined ? {} : { thinkingFormat: THINKING_FORMAT[thinking.control] }),
		// TokenHub documents that reasoning_content must be echoed back to keep multi-turn context.
		requiresReasoningContentOnAssistantMessages: thinking !== undefined,
	};
}

function toModel(endpoint: TokenHubEndpoint, spec: ModelSpec, id: string): Model<"openai-completions"> {
	const thinking = spec.thinking;
	return {
		id,
		name: spec.name,
		api: "openai-completions",
		provider: endpoint.providerId,
		baseUrl: endpoint.baseUrl,
		input: spec.input ?? TEXT,
		cost: toModelCost(priceFor(endpoint.site, id)),
		reasoning: thinking !== undefined,
		...(thinking === undefined ? {} : { thinkingLevelMap: toThinkingLevelMap(thinking) }),
		...(spec.promptCache === undefined ? {} : { promptCache: spec.promptCache }),
		...(spec.samplingParams === undefined ? {} : { samplingParams: spec.samplingParams }),
		contextWindow: spec.contextWindow,
		maxTokens: spec.maxTokens,
		compat: toCompat(spec),
	};
}

export function catalogModels(endpoint: TokenHubEndpoint): Model<"openai-completions">[] {
	return MODEL_SPECS.flatMap((spec) => spec.ids.map((id) => toModel(endpoint, spec, id)));
}

const SPEC_BY_ID: ReadonlyMap<string, ThinkingSpec | undefined> = new Map(
	MODEL_SPECS.flatMap((spec) => spec.ids.map((id) => [id, spec.thinking] as const)),
);

/** True when TokenHub rejects `thinking.type: "enabled"` for this model and needs `adaptive`. */
export function usesAdaptiveThinking(id: string): boolean {
	return SPEC_BY_ID.get(id)?.adaptive === true;
}

const FALLBACK_CONTEXT_WINDOW = 1_000_000;
const FALLBACK_MAX_TOKENS = 384_000;

/**
 * A model the platform lists but the catalog does not describe yet. The limits come from the
 * platform's own `context_length` / `max_output_tokens`; the fallbacks cover a response that omits
 * them. Input is assumed to accept images and thinking controls stay off, because the request shape
 * varies by vendor and the platform does not report it.
 */
export function discoveredModel(
	endpoint: TokenHubEndpoint,
	discovery: { readonly id: string; readonly name?: string; readonly contextWindow?: number; readonly maxTokens?: number },
): Model<"openai-completions"> {
	const name = discovery.name ?? discovery.id;
	const contextWindow = discovery.contextWindow ?? FALLBACK_CONTEXT_WINDOW;
	// Kimi K3 reports a larger output cap than its context window; pi cannot exceed the window.
	const maxTokens = Math.min(discovery.maxTokens ?? FALLBACK_MAX_TOKENS, contextWindow);
	return {
		id: discovery.id,
		name,
		api: "openai-completions",
		provider: endpoint.providerId,
		baseUrl: endpoint.baseUrl,
		input: VISION,
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		reasoning: false,
		contextWindow,
		maxTokens,
		compat: toCompat({ ids: [], name, contextWindow, maxTokens }),
	};
}

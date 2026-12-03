export interface DiscoveredModel {
	readonly id: string;
	readonly name?: string;
	/** Sent as `context_length`; absent when the platform omits it. */
	readonly contextWindow?: number;
	/** Sent as `max_output_tokens`; absent when the platform omits it. */
	readonly maxTokens?: number;
}

export interface ModelListRequest {
	readonly baseUrl: string;
	readonly apiKey: string;
	readonly signal: AbortSignal;
	readonly fetchImpl?: typeof fetch;
}

/**
 * Model series that TokenHub serves from its image, video, 3D, speech and embedding endpoints
 * instead of chat completions. Every entry is a vendor-plus-family name, never a bare category
 * word, so a chat model that only understands video cannot be caught by one of them.
 *
 * The list is checked against the live `/v1/models` response for the Guangzhou site; a series the
 * platform adds later shows up in the picker until it is added here.
 *
 * Only consulted for ids the catalog does not describe, because a documented chat model always wins.
 */
const NON_CHAT_SERIES: readonly string[] = [
	"hi3d",
	"hidream-image",
	"hy-3d",
	"hy-asr",
	"hy-image",
	"hy-nomas",
	"hy-simulmt",
	"hy-video",
	"hy-world2",
	"indextts",
	"kinfra-text-embedding",
	"kinfra-vl-embedding",
	"kl-video",
	"kling-image",
	"kling-video",
	"minimax-image",
	"minimax-music",
	"minimax-speech",
	"minimax-video",
	"minimax-voice",
	"miora-3d",
	"mureka-music",
	"pixverse-video",
	"rodin-gen-3d",
	"seedream-image",
	"tenlai-asr",
	"tenlai-simulmt",
	"tenlai-tts",
	"tripo-3d",
	"vd-video",
	"vidu-image",
	"vidu-video",
	"wand-asr",
	"wand-dubbing",
	"wand-vega-image",
	"wand-vega-previs",
	"wand-vega-video",
	"yt-video",
];

/** `discontinued` and `offline` ids stay in the response but are not registered. */
const USABLE_STATUSES: ReadonlySet<string> = new Set(["online", "pre-offline"]);

export function isChatModelId(id: string): boolean {
	const normalized = id.toLowerCase();
	return !NON_CHAT_SERIES.some(
		(series) => normalized === series || normalized.startsWith(`${series}-`),
	);
}

function positiveInteger(value: unknown): number | undefined {
	return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

function toDiscovered(entry: unknown): DiscoveredModel | undefined {
	if (typeof entry !== "object" || entry === null) return undefined;
	const record = entry as Record<string, unknown>;
	const id = record.id;
	if (typeof id !== "string" || id.length === 0) return undefined;
	if (typeof record.status === "string" && !USABLE_STATUSES.has(record.status)) return undefined;
	const name = record.name;
	const contextWindow = positiveInteger(record.context_length);
	const maxTokens = positiveInteger(record.max_output_tokens);
	return {
		id,
		...(typeof name === "string" && name.length > 0 ? { name } : {}),
		...(contextWindow === undefined ? {} : { contextWindow }),
		...(maxTokens === undefined ? {} : { maxTokens }),
	};
}

export function parseModelList(payload: unknown): DiscoveredModel[] {
	const data = typeof payload === "object" && payload !== null ? (payload as Record<string, unknown>).data : undefined;
	if (!Array.isArray(data)) {
		throw new Error("TokenHub /v1/models response has no data array");
	}
	const seen = new Set<string>();
	const models: DiscoveredModel[] = [];
	for (const entry of data) {
		const model = toDiscovered(entry);
		if (model === undefined || seen.has(model.id)) continue;
		seen.add(model.id);
		models.push(model);
	}
	return models;
}

const MODELS_PATH = "/models";

/** The list is small and only fetched on refresh, so a stalled host must not hold it open. */
const MODEL_LIST_TIMEOUT_MS = 20_000;

function signalWithTimeout(signal: AbortSignal, timeoutMs: number): AbortSignal {
	const controller = new AbortController();
	const onAbort = (): void => controller.abort(signal.reason);
	signal.addEventListener("abort", onAbort, { once: true });
	const timer = setTimeout(
		() => controller.abort(new Error(`TokenHub model list timed out after ${timeoutMs} ms`)),
		timeoutMs,
	);
	controller.signal.addEventListener(
		"abort",
		() => {
			clearTimeout(timer);
			signal.removeEventListener("abort", onAbort);
		},
		{ once: true },
	);
	if (signal.aborted) controller.abort(signal.reason);
	return controller.signal;
}

export async function fetchModelList(request: ModelListRequest): Promise<DiscoveredModel[]> {
	const url = `${request.baseUrl.replace(/\/+$/u, "")}${MODELS_PATH}`;
	const fetchImpl = request.fetchImpl ?? fetch;
	const response = await fetchImpl(url, {
		headers: { authorization: `Bearer ${request.apiKey}`, accept: "application/json" },
		signal: signalWithTimeout(request.signal, MODEL_LIST_TIMEOUT_MS),
	});
	if (response.status === 401) {
		throw new Error(
			`TokenHub rejected the API key for ${url}. API keys are per site: Guangzhou keys (tokenhub.tencentmaas.com) and Singapore keys (tokenhub-intl.tencentmaas.com) are not interchangeable.`,
		);
	}
	if (!response.ok) {
		throw new Error(`TokenHub model list request failed: HTTP ${response.status} from ${url}`);
	}
	return parseModelList(await response.json());
}

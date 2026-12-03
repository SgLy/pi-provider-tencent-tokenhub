import type { ModelCost, ModelCostRates, ModelCostTier } from "@earendil-works/pi-ai";
import type { TokenHubSite } from "./endpoints.ts";

/** USD per million tokens, as TokenHub publishes it. */
export interface Price {
	readonly input: number;
	readonly output: number;
	readonly cacheRead?: number;
	readonly cacheWrite?: number;
	readonly tiers?: readonly (Omit<Price, "tiers"> & { readonly inputTokensAbove: number })[];
}

/**
 * The Guangzhou site bills in CNY and pi stores every rate in USD, so the mainland card is divided
 * by this number. It is a deliberately round stand-in for a display estimate: the vendor publishes
 * no CNY/USD rate, and its own USD table implies anything between 6.9 and 7.3.
 */
const CNY_PER_USD = 7;

const roundRate = (value: number): number => Math.round(value * 1e6) / 1e6;

function cny(price: Price): Price {
	const convert = (rates: Omit<Price, "tiers">): Omit<Price, "tiers"> => ({
		input: roundRate(rates.input / CNY_PER_USD),
		output: roundRate(rates.output / CNY_PER_USD),
		...(rates.cacheRead === undefined ? {} : { cacheRead: roundRate(rates.cacheRead / CNY_PER_USD) }),
		...(rates.cacheWrite === undefined ? {} : { cacheWrite: roundRate(rates.cacheWrite / CNY_PER_USD) }),
	});
	const tiers = price.tiers?.map((tier) => ({ ...convert(tier), inputTokensAbove: tier.inputTokensAbove }));
	return { ...convert(price), ...(tiers === undefined ? {} : { tiers }) };
}

/**
 * The mainland "模型价格" page, https://cloud.tencent.com/document/product/1823/130055, at revision
 * 2026-12-03: the language-model table plus the 多模态理解模型 table, both quoted in CNY. DeepSeek
 * rows carry peak and off-peak prices; the off-peak one is registered.
 */
const GUANGZHOU_PRICES: Readonly<Record<string, Price>> = {
	"hy4-flash": cny({ input: 0.5, output: 2, cacheRead: 0.02 }),
	hy4: cny({ input: 6, output: 18, cacheRead: 0.3 }),
	"hy4-preview": cny({ input: 6, output: 18, cacheRead: 0.3 }),
	hy3: cny({ input: 1, output: 4, cacheRead: 0.25 }),
	"hy-mt3-pro": cny({ input: 0.5, output: 2 }),
	"hy-mt2-pro": cny({ input: 0.5, output: 2 }),
	"hy-mt3-plus": cny({ input: 0.5, output: 2 }),
	"hy-mt2-plus": cny({ input: 0.5, output: 2 }),
	"hy-mt3-lite": cny({ input: 0.3, output: 1.2 }),
	"hy-mt2-lite": cny({ input: 0.3, output: 1.2 }),
	"hunyuan-role-latest": cny({ input: 2.4, output: 9.6 }),
	"hy-role": cny({ input: 2.4, output: 9.6 }),
	"deepseek/deepseek-flash": cny({ input: 1, output: 4, cacheRead: 0.02 }),
	"deepseek-v4-flash-202605": cny({ input: 1, output: 4, cacheRead: 0.02 }),
	"deepseek/deepseek-v4-flash-0731": cny({ input: 1, output: 4, cacheRead: 0.02 }),
	"deepseek/deepseek-v4-flash": cny({ input: 1, output: 4, cacheRead: 0.02 }),
	"deepseek-v4-pro-202606": cny({ input: 4.5, output: 13.5, cacheRead: 0.15 }),
	"deepseek/deepseek-v4-pro-0813": cny({ input: 4.5, output: 13.5, cacheRead: 0.15 }),
	"deepseek/deepseek-v4-pro": cny({ input: 4.5, output: 13.5, cacheRead: 0.15 }),
	"deepseek/deepseek-v4-flash-vision-exp": cny({ input: 1, output: 4, cacheRead: 0.02 }),
	"deepseek-v4-pro-0813": cny({ input: 4.5, output: 13.5, cacheRead: 0.15 }),
	"deepseek-v4.1-flash-1017": cny({ input: 1, output: 4, cacheRead: 0.02 }),
	"deepseek-v4.1-flash": cny({ input: 1, output: 4, cacheRead: 0.02 }),
	"deepseek-v4-pro": cny({ input: 12, output: 24, cacheRead: 1 }),
	"glm-5.4": cny({ input: 8, output: 28, cacheRead: 2 }),
	"glm-5.3": cny({ input: 8, output: 28, cacheRead: 2 }),
	"glm-5.3-flash": cny({ input: 0.8, output: 2.8, cacheRead: 0.23 }),
	"glm-5.3-flashx": cny({ input: 2, output: 7, cacheRead: 0.57 }),
	"glm-5.2": cny({ input: 8, output: 28, cacheRead: 2 }),
	"kimi-k3.1-pro-highspeed": cny({ input: 26, output: 136, cacheRead: 1.3, cacheWrite: 26 }),
	"kimi-k3.1-pro": cny({ input: 13, output: 68, cacheRead: 1.3, cacheWrite: 13 }),
	"kimi-k3": cny({ input: 20, output: 100, cacheRead: 2, cacheWrite: 20 }),
	"kimi-k2.8-preview": cny({ input: 6.5, output: 27, cacheRead: 1.7 }),
	"kimi-k2.7-code-highspeed": cny({ input: 13, output: 54, cacheRead: 2.6 }),
	"kimi-k2.7-code": cny({ input: 6.5, output: 27, cacheRead: 1.3 }),
	"kimi-k2.6": cny({ input: 6.5, output: 27, cacheRead: 1.1 }),
	"minimax-m3.1-flash": cny({ input: 1, output: 4, cacheRead: 0.1 }),
	// Input length above 512k is billed at the second step.
	"minimax-m3": cny({
		input: 2.1,
		output: 8.4,
		cacheRead: 0.42,
		tiers: [{ inputTokensAbove: 512_000, input: 4.2, output: 16.8, cacheRead: 0.84 }],
	}),
	"minimax-m2.7": cny({ input: 2.1, output: 8.4, cacheRead: 0.42 }),
	"mimo-v2.6-pro": cny({ input: 3, output: 6, cacheRead: 0.025 }),
	"mimo-v2.6-flash": cny({ input: 1, output: 2, cacheRead: 0.02 }),
	"mimo-v2.5-pro": cny({ input: 3, output: 6, cacheRead: 0.025 }),
	"step-5": cny({ input: 7, output: 20, cacheRead: 0.7 }),
	"step-5-preview": cny({ input: 7, output: 20, cacheRead: 0.35 }),
	"youtu-vita": cny({ input: 1.2, output: 3.5 }),
	"hy-vision-2.0-instruct": cny({ input: 7.5, output: 17.5 }),
	"hunyuan-t1-vision-20250916": cny({ input: 3, output: 9 }),
	"hunyuan-turbos-vision-video-20250728": cny({ input: 3, output: 9 }),
};

/**
 * The Guangzhou column of TokenHub's international "Model pricing" page,
 * https://intl.cloud.tencent.com/document/product/1300/78937, quoted in USD. It supplies the ids the
 * mainland page does not price, and it is the baseline the Singapore site falls back to.
 */
const USD_PRICES: Readonly<Record<string, Price>> = {
	"hy4-flash": { input: 0.07, output: 0.281, cacheRead: 0.003 },
	hy4: { input: 0.834, output: 2.501, cacheRead: 0.042 },
	"hy4-preview": { input: 0.834, output: 2.501, cacheRead: 0.042 },
	hy3: { input: 0.132, output: 0.528, cacheRead: 0.033 },
	"hy-mt3-pro": { input: 0.074, output: 0.295 },
	"hy-mt3-plus": { input: 0.074, output: 0.295 },
	"hy-mt3-lite": { input: 0.044, output: 0.177 },
	"hy-mt2-pro": { input: 0.074, output: 0.295 },
	"hy-mt2-plus": { input: 0.074, output: 0.295 },
	"hy-mt2-lite": { input: 0.044, output: 0.177 },
	"deepseek/deepseek-flash": { input: 0.15, output: 0.6, cacheRead: 0.003 },
	"deepseek-v4-flash": { input: 0.15, output: 0.6, cacheRead: 0.003 },
	"deepseek/deepseek-v4-flash-0731": { input: 0.15, output: 0.6, cacheRead: 0.003 },
	"deepseek-v4-flash-202605": { input: 0.15, output: 0.6, cacheRead: 0.003 },
	"deepseek-v4-flash-0731": { input: 0.15, output: 0.6, cacheRead: 0.003 },
	"deepseek/deepseek-v4-flash-vision-exp": { input: 0.15, output: 0.6, cacheRead: 0.003 },
	"deepseek/deepseek-v4-flash": { input: 0.15, output: 0.6, cacheRead: 0.003 },
	"deepseek-v3.2": { input: 0.28, output: 0.42, cacheRead: 0.056 },
	"deepseek-v4-pro-202606": { input: 0.66, output: 1.98, cacheRead: 0.022 },
	"deepseek/deepseek-v4-pro-0813": { input: 0.66, output: 1.98, cacheRead: 0.022 },
	"deepseek/deepseek-v4-pro": { input: 0.66, output: 1.98, cacheRead: 0.022 },
	"deepseek-v4.1-flash-1017": { input: 0.15, output: 0.6, cacheRead: 0.003 },
	"deepseek-v4.1-flash": { input: 0.15, output: 0.6, cacheRead: 0.003 },
	"deepseek-v4-pro-0813": { input: 0.66, output: 1.98, cacheRead: 0.022 },
	"deepseek-v4-pro": { input: 1.74, output: 3.48, cacheRead: 0.145 },
	"glm-5.4": { input: 1.1116, output: 3.8907, cacheRead: 0.2779 },
	"glm-5.3": { input: 1.1116, output: 3.8907, cacheRead: 0.2779 },
	"glm-5.3-flash": { input: 0.11116, output: 0.38907, cacheRead: 0.03196 },
	"glm-5.3-flashx": { input: 0.28, output: 0.97, cacheRead: 0.079 },
	"glm-5.2": { input: 1.12, output: 3.92, cacheRead: 0.28 },
	"glm-5v-turbo": {
		input: 0.7,
		output: 3.08,
		cacheRead: 0.168,
		tiers: [{ inputTokensAbove: 32_000, input: 0.98, output: 3.64, cacheRead: 0.252 }],
	},
	"kimi-k3.1-pro-highspeed": { input: 3.55, output: 18.567, cacheRead: 0.177, cacheWrite: 3.55 },
	"kimi-k3.1-pro": { input: 1.775, output: 9.284, cacheRead: 0.177, cacheWrite: 1.775 },
	"kimi-k3": { input: 2.731, output: 13.653, cacheRead: 0.2731, cacheWrite: 2.731 },
	"kimi-k2.8-preview": { input: 1, output: 4, cacheRead: 0.25 },
	"kimi-k2.7-code-highspeed": { input: 1.9, output: 8, cacheRead: 0.38 },
	"kimi-k2.7-code": { input: 0.95, output: 4, cacheRead: 0.19 },
	"kimi-k2.6": { input: 0.858, output: 3.566, cacheRead: 0.145 },
	"kimi-k2.5": { input: 0.56, output: 2.94, cacheRead: 0.098 },
	"minimax-m3.1-flash": { input: 0.139, output: 0.556, cacheRead: 0.014 },
	"minimax-m3": {
		input: 0.3,
		output: 1.2,
		cacheRead: 0.06,
		tiers: [{ inputTokensAbove: 512_000, input: 0.6, output: 2.4, cacheRead: 0.12 }],
	},
	"minimax-m2.7": { input: 0.3, output: 1.2, cacheRead: 0.06 },
	"mimo-v2.6-pro": { input: 0.417, output: 0.834, cacheRead: 0.003 },
	"mimo-v2.6-flash": { input: 0.139, output: 0.278, cacheRead: 0.003 },
	"mimo-v2.5-pro": { input: 0.41, output: 0.819, cacheRead: 0.003 },
	"step-5-preview": { input: 0.973, output: 2.779, cacheRead: 0.049 },
};

/**
 * The Singapore table of the same USD page: only the ids priced differently from Guangzhou.
 */
const SINGAPORE_PRICES: Readonly<Record<string, Price>> = {
	"glm-5.4": { input: 1.4, output: 4.4, cacheRead: 0.26 },
	"glm-5.3": { input: 1.4, output: 4.4, cacheRead: 0.26 },
	"deepseek-v3.2": { input: 0.57, output: 1.71, cacheRead: 0.114 },
	"kimi-k2.5": { input: 0.6, output: 3, cacheRead: 0.1 },
	"glm-5.3-flash": { input: 0.15, output: 0.5, cacheRead: 0.03 },
	"glm-5.3-flashx": { input: 0.37, output: 1.25, cacheRead: 0.075 },
	"glm-5.2": { input: 1.4, output: 4.4, cacheRead: 0.26 },
	// The Singapore site has no input-length tier for this model.
	"glm-5v-turbo": { input: 1.2, output: 4, cacheRead: 0.24 },
	"kimi-k3.1-pro-highspeed": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 4 },
	"kimi-k3.1-pro": { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2 },
	"kimi-k3": { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3 },
	"minimax-m3.1-flash": { input: 0.15, output: 0.6, cacheRead: 0.015 },
	"mimo-v2.6-pro": { input: 0.435, output: 0.87, cacheRead: 0.0036 },
	"mimo-v2.6-flash": { input: 0.14, output: 0.28, cacheRead: 0.0028 },
	"mimo-v2.5-pro": { input: 0.435, output: 0.87, cacheRead: 0.0036 },
	"step-5-preview": { input: 1, output: 2.7, cacheRead: 0.05 },
};

/** The price TokenHub publishes for this model on this site, or undefined when it publishes none. */
export function priceFor(site: TokenHubSite, id: string): Price | undefined {
	if (site === "intl") return SINGAPORE_PRICES[id] ?? USD_PRICES[id] ?? GUANGZHOU_PRICES[id];
	return GUANGZHOU_PRICES[id] ?? USD_PRICES[id];
}

function toRates(rates: Omit<Price, "tiers">): ModelCostRates {
	return {
		input: rates.input,
		output: rates.output,
		cacheRead: rates.cacheRead ?? 0,
		cacheWrite: rates.cacheWrite ?? 0,
	};
}

export function toModelCost(price: Price | undefined): ModelCost {
	if (price === undefined) return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
	const cost: ModelCostRates = toRates(price);
	const tiers = price.tiers?.map(
		(tier): ModelCostTier => ({ ...toRates(tier), inputTokensAbove: tier.inputTokensAbove }),
	);
	return tiers === undefined ? cost : { ...cost, tiers };
}

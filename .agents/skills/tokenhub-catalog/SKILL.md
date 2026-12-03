---
name: tokenhub-catalog
description: Refresh TokenHub model parameters and prices in this plugin. Use when TokenHub adds, renames, re-prices or retires a model, or when context windows, prices or the model-list filter need updating.
---

# TokenHub catalog updates

Model parameters are shared by both sites; only prices and the set of ids the platform returns
differ per site. So a parameter fix lands in one place:

| What | Where |
|---|---|
| `contextWindow`, `maxTokens`, input modalities, thinking spec, aliases | `src/catalog.ts` → `MODEL_SPECS` |
| Mainland CNY card (Guangzhou), Singapore USD card (international) | `src/pricing.ts` |
| Which discovered ids count as chat models | `src/discovery.ts` → `isChatModelId` |

Every id that appears on any of the pages below belongs in `MODEL_SPECS`, including aliases and
models the platform currently marks for decommission. The catalog only grows: never delete an entry,
even when `/v1/models` reports it as `discontinued` or stops listing it.

## Fetching the pages

The Chinese site needs a browser user agent **and** decompression. Without a user agent the reply
is a 989-byte anti-bot script (`__tst_status`); without `--compressed` it is gzip bytes:

```bash
curl -sL --compressed -A "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36" \
  "https://cloud.tencent.com/document/product/1823/130051" -o /tmp/models.html
grep -c hy4-flash /tmp/models.html   # 2 means the page arrived
```

The international site answers curl with a JavaScript challenge (`gcaptcha.eo.gtimg.com`, ~25 KB,
zero model ids), so fetch those URLs with the `web_fetch` tool. `web_fetch` returns Markdown and
truncates near 50 KB; on the price page the language tables come before the vision tables, so the
truncation cuts only image/video/3D rows.

## Pages

| Page | URL | Holds | Update stamp |
|---|---|---|---|
| 模型列表 | `https://cloud.tencent.com/document/product/1823/130051` | Chinese-site language models: context window, max input, max output, capability tags; a 多模态理解 table follows the vision tables | none |
| Model list | `https://www.tencentcloud.com/document/product/1300/78934` | International-site language models, vector models, image/video/3D ids | `Last updated` |
| Model pricing | `https://www.tencentcloud.com/document/product/1300/78937` | USD rates for three sites | `Last updated` |
| 模型价格 | `https://cloud.tencent.com/document/product/1823/130055` | CNY rates: language models, plus a 多模态理解模型 table for the four vision ids | none |
| API 使用说明 | `https://cloud.tencent.com/document/product/1823/130078` | `模型调用方式` table, including the 多模态理解 ids | none |
| 深度思考 | `https://cloud.tencent.com/document/product/1823/131208` | Which models take `thinking.type`, and the `reasoning_effort` values each accepts | none |
| Qwen 调用指南 | `https://cloud.tencent.com/document/product/1823/132247` | Qwen thinking switch, `preserve_thinking`, which Qwen id takes images | none |
| MiMo Call Guide | `https://www.tencentcloud.com/document/product/1300/84216` | MiMo thinking switch, per-model modalities, `tool_choice` and JSON-mode limits | `Last updated` |

The two model lists are not interchangeable. The Chinese list carries `hy-role` and
`hunyuan-role-latest`; the international list carries `deepseek-v3.2` (128k window / 32k output)
and `kimi-k2.5` (256k / 16k). Read both before declaring a model undocumented. Neither lists
`qwen3.5-*`; the four vision-understanding ids (`youtu-vita`, `hy-vision-2.0-instruct`,
`hunyuan-t1-vision-20250916`, `hunyuan-turbos-vision-video-20250728`) are in 130051's 多模态理解
table and in 130078, but not in the international list, and `/v1/models` has no type field to
distinguish them from generation models.

130078 alone lists the bare DeepSeek ids `deepseek-v4-flash` and `deepseek-v4-flash-0731`. No page
gives them limits or a separate price row, so they are registered as aliases of the
`deepseek-v4-flash-202605` entry, whose row covers the whole 0731 GA family.

## What `GET /v1/models` returns

The documentation lists `id`, `object`, `name`, `created` and `status`, but the live response also
carries the platform's own limits:

```json
{"id":"hy4","object":"model","name":"Hy4","created":1793577600,"status":"online",
 "context_length":1024000,"max_output_tokens":64000}
```

So a model the catalog does not describe still gets real limits, and the doc tables disagree with
the platform in two ways: a documented `1M` window comes back as `1,024,000`, and some output caps
differ outright (`deepseek-v4.1-flash` 348,000 instead of 384,000, `hunyuan-t1-vision-20250916`
20,000 instead of 24,000, `minimax-m3` 1,000,000 instead of a dash). Take the platform value for
anything the catalog describes, and cap the output at the window — `kimi-k3` reports a larger
output cap than its context window.

## Reading the price page

`web_fetch` concatenates the three tabs in this order: **Singapore, Guangzhou, Silicon Valley**.
Tell them apart by a model whose rates differ — Kimi K3.1 Pro HighSpeed is `4 / 20` on Singapore
and `3.55 / 18.567` on Guangzhou. The Silicon Valley table lists only GLM-5.3 and GLM-5.2, both at
the Singapore rates; nothing documents whether that site serves other models.

An `Model (API Parameter)` cell packs every alias without separators —
`deepseek-v4-flash-202605deepseek/deepseek-v4-flash-0731deepseek/deepseek-v4-flash`,
`hy-mt3-prohy-mt2-pro`. Split them by the documented id list, not by punctuation.

Do not take rates from 130055's second table. It is the Singapore USD table converted to CNY, the
implied rate differs per row (7.14, 7.19, 7.32 and at least one 6.90), and some rows are plain
copies of Guangzhou values (it lists `kimi-k2.6` at `6.5 / 27 / 1.1` where the international page
has `0.858 / 3.566 / 0.145`). Neither endpoint uses it: the Guangzhou card comes from 130055's
first table and the Singapore card from the international page's Singapore tab.

## Adding a model

1. Find its `Model (API Parameter)` cell in both model lists; keep every alias as a separate id in
   one `MODEL_SPECS` entry.
2. Read `上下文窗口` / `最大输出` from the model list, then check the same id in the live
   `/v1/models` response and prefer the platform's `context_length` / `max_output_tokens` when they
differ. `最大输入` has no field in pi's model schema and is dropped.
3. Set `input` to `VISION` only when the capability tags include `图片理解` / `Image Understanding`.
   `图片、视频理解` also means pi can attach images; pi cannot attach video either way, so video is
   never a separate modality.
4. Add the mainland CNY rate to `GUANGZHOU_PRICES` (wrapped in `cny()`) and the Singapore USD rate
   to `SINGAPORE_PRICES`, each under **every** alias priced on that site. A model with no price row
   on a site has zero cost there. `cacheWrite` is the `缓存写入 - 5min` column; pi prices a 1h write
   as 2× the input rate and TokenHub's `1h` column is exactly that, so the 1h rate is never stored.
5. DeepSeek rows carry `OFF-PEAK` / `PEAK` pairs; register the off-peak rate. `deepseek-v4-pro` and
   `deepseek-v3.2` have a single rate.
6. Print the result and read it against the page:

   ```bash
   node --input-type=module -e '
   import { catalogModels } from "./src/catalog.ts";
   import { TOKENHUB_ENDPOINTS } from "./src/endpoints.ts";
   for (const model of catalogModels(TOKENHUB_ENDPOINTS[0]))
     console.log(model.id, model.name, model.contextWindow, model.maxTokens, JSON.stringify(model.cost));'
   ```

## The model-list filter

`isChatModelId` only runs for ids the catalog does not describe; a documented chat model is always
registered. It rejects series by vendor-plus-family name — `hy-image`, `kling-video`, `tripo-3d`,
`kinfra-vl-embedding`, `minimax-speech`, `minimax-voice`, `wand-vega-previs`, `miora-3d`,
`hy-asr`, `wand-dubbing`, `indextts` — matched on the whole name or as a `name-` prefix, never on a
bare category word: `video` alone would drop `hunyuan-turbos-vision-video-20250728`, a chat model
that understands video. A new family means a new vendor-plus-family entry, not a single word.

Check the list against what the platform actually returns (`~/.pi/agent/auth.json` holds the
Guangzhou key under `tencent-tokenhub`):

```bash
node --input-type=module -e '
import { readFileSync } from "node:fs";
import { catalogModels } from "./src/catalog.ts";
import { TOKENHUB_ENDPOINTS } from "./src/endpoints.ts";
import { isChatModelId } from "./src/discovery.ts";
const auth = JSON.parse(readFileSync(process.env.USERPROFILE + "/.pi/agent/auth.json", "utf8"));
const key = auth["tencent-tokenhub"].key;
const data = (await (await fetch("https://tokenhub.tencentmaas.com/v1/models", { headers: { authorization: `Bearer ${key}` } })).json()).data;
const known = new Set(catalogModels(TOKENHUB_ENDPOINTS[0]).map(m => m.id));
console.log(data.length, "listed;", data.filter(m => isChatModelId(m.id) && !known.has(m.id)).map(m => m.id).join(" ") || "no unknown chat ids");'
```

Anything printed is either a new chat model to catalog or a new non-chat series to filter. The
Guangzhou response holds 148 ids, and the series entries above cover every non-chat family in it:
`miora-3d*`, `hy-asr-3.0-preview`, `wand-asr-v1`, `wand-dubbing-*`, `minimax-voice-*`,
`tenlai-asr-v1.0` among them.

## Traps

- `qwen3.5-flash` and `qwen3.5-plus` are retired (announcement
  `cloud.tencent.com/announce/detail/2427`). Their calls are either rejected with `400004` or routed
  to another model, and routed calls are not modelled: both ids register zero cost. The Qwen guide
  still documents `qwen3.5-plus` as taking images, which is why it is registered `VISION` while
  `qwen3.5-flash` stays text-only.
- `/v1/models` returns four `status` values, not the two the documentation names: `online`,
  `pre-offline`, `discontinued` and `offline`. Discovery registers only `online` and `pre-offline`;
  `discontinued` and `offline` ids are skipped there but keep their `MODEL_SPECS` entry.
- The live list does not match either model list. Guangzhou serves 148 ids including ids no page
  documents, and lacks the `hy-mt3-*` aliases, `deepseek-v3.2`, `kimi-k2.5`, `youtu-vita`,
  `mimo-v2.5-pro` and `qwen3.5-*`, and those ids still answer chat completions — the catalog
  registers every documented id regardless of the list, and the list only adds ids the catalog does
  not describe.
- The Guangzhou key gets `401` with code `401002` from `tokenhub-us.tencentcloudmaas.com`, and
  `tokenhub-us.tencentmaas.com` does not resolve. The Silicon Valley site needs its own key.
- A model on the price page is not necessarily a chat model, and a chat model is not necessarily on
  either model list. `/v1/models` returns `id`, `object`, `name`, `created`, `status` and nothing
  else — no type, category or capability field — so classification can only use the id.
- `hy4` and `hy4-flash` are billed at 50 % of list until 2026-12-31 and 2026-11-30; the list price
  is registered, so reported cost is up to 2× the bill during the promotion.
- `glm-5v-turbo` (2026-10-30), `minimax-m2.7` (2026-11-17) and `hy4-preview` (2026-12-07) carry
  decommission dates and stay in the catalog, as do ids the platform marks `discontinued`: the
  catalog keeps every documented id so old sessions resolve, and a site that cannot serve one fails
  at request time (`402` not activated, `400004`).
- `minimax-m3` has `-` for maximum output; the catalog registers the 1,000,000 the platform reports.
- MiniMax is split three ways. `minimax-m3` accepts `disabled` and rejects `enabled`, so `enabled`
  is rewritten to `adaptive` and `off` works. `minimax-m3.1-flash` rejects `disabled` but accepts
  `enabled`. `minimax-m2.7` also rejects `enabled` (roughly 4 of 5 requests fail with `400001`) and
  answers `adaptive`; `disabled` is ignored rather than rejected. So both of the latter are marked
  `canDisable: false`. `glm-5.3` ignores `disabled` and keeps thinking on.
- `openai-completions` never sends `prompt_cache_options`, which is the only way TokenHub selects the
  1h cache TTL, so models declare `promptCache: { short: 300 }` only. Declaring `long` would make pi
  warm an entry the platform expires after 5 minutes.

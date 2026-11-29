# Parameter sources and updating

This page records where each model parameter comes from, which file it lives in, and how to add or adjust a model. Fetching the pages and reading the price tables is covered by the project skill (`.agents/skills/tokenhub-catalog/SKILL.md`, load it with `/skill:tokenhub-catalog`); this page keeps only the project-side mapping and rules so nothing is duplicated.

[← Back to README](README.md)

## Where the parameters come from

| Parameter | Source | Location |
|---|---|---|
| Context window, output cap (undocumented models) | `context_length` / `max_output_tokens` from `GET /v1/models` | read at runtime, not stored |
| Context window, output cap (documented models) | 模型列表 on the Chinese site and Model list on the international site | `MODEL_SPECS` in `src/catalog.ts` |
| Input modalities, capability tags | same pages | `MODEL_SPECS.input` |
| Thinking switch and available levels | 深度思考 page and each vendor guide, summarised in [THINKING.md](THINKING.md) | `MODEL_SPECS.thinking` |
| Input, output, cache and cache-write rates, input-length tiers | Model pricing (USD) and 模型价格 (CNY) | `src/pricing.ts` |
| Prompt-cache lifetime | vendor guides | `MODEL_SPECS.promptCache` |

`GET /v1/models` returns only the id, display name, status and those two caps; everything else is transcribed by hand, which is why a new TokenHub model means a plugin update.

## Project rules

- **Parameters are shared by both sites**: every field except `cost` comes from one `MODEL_SPECS` entry, so one edit applies to Guangzhou and Singapore.
- **Prices are split by site**: `GUANGZHOU_PRICES` holds the mainland CNY card, `USD_PRICES` holds the Guangzhou column of the international USD card; Singapore uses `USD_PRICES` as its baseline and `SINGAPORE_PRICES` overrides the 15 ids priced differently. Ids the mainland page does not price fall back to `USD_PRICES`.
- **The CNY divisor is a fixed 7.0**: pi's cost field only accepts USD while Guangzhou settles in CNY, so every `GUANGZHOU_PRICES` rate is `CNY_PER_USD = 7` applied through `cny()` at load time, for display only.
- **`cacheWrite` takes the "缓存写入 - 5min" column**: pi prices a 1h write at 2× the input rate and TokenHub's 1h column is exactly that, so the 1h rate is never stored.
- **Peak/off-peak takes the off-peak rate**: every DeepSeek id except `deepseek-v4-pro` and `deepseek-v3.2` has both tiers; the off-peak rate is registered.
- **The catalog only grows**: every id on those pages (aliases and soon-to-retire ids included) goes into `MODEL_SPECS`; discovery registers only `online` and `pre-offline`, and skips `discontinued` / `offline` without deleting the entry.

## After a change

Print the catalog and read it against the pages:

```bash
node --input-type=module -e '
import { catalogModels } from "./src/catalog.ts";
import { TOKENHUB_ENDPOINTS } from "./src/endpoints.ts";
for (const m of catalogModels(TOKENHUB_ENDPOINTS[0]))
  console.log(m.id, m.name, m.contextWindow, m.maxTokens, JSON.stringify(m.cost));'
```

Then confirm both sites are identical apart from `cost`, and that every id has a price (`qwen3.5-flash` and `qwen3.5-plus` are the only zero-cost entries).

## Known documentation gaps

These are the upstream ambiguities and platform behaviours the catalog encodes:

- **Kimi K3's default effort** is written as `high` in one table and `max` in the surrounding text. The plugin sends no effort until a level is selected, so the server default wins.
- **Qwen3.5 multimodality** is documented for `qwen3.5-plus` only, so it is registered image-capable while `qwen3.5-flash` stays text-only.
- **Step 5 and YT-VITA** have no vendor guide. They get the platform-level `thinking.type` switch and no `reasoning_effort`, because nothing documents accepted values.
- **Video input is URL-only** (`hunyuan-turbos-vision-video-20250728`, `youtu-vita`), and `glm-5v-turbo` additionally rejects GIF input. pi cannot attach video, and images are downscaled and re-encoded by pi before upload, so none of these limits is reachable through normal use.
- **Retired models stay in the catalog and stay selectable.** `glm-5v-turbo` (2026-10-30), `minimax-m2.7` (2026-11-17) and `hy4-preview` (2026-12-07) carry a decommission date. `qwen3.5-flash`, `qwen3.5-plus` and `youtu-vita` are absent from the Guangzhou `/v1/models` response; of the retired qwen pair only `qwen3.5-plus` still answers, by being routed elsewhere, while `qwen3.5-flash`, `youtu-vita` and `mimo-v2.5-pro` reply `400004`.
- **`deepseek-v3.2` and `kimi-k2.5`** are described only by the international model list, which publishes no `reasoning_effort` values for them, so they get the platform-level `thinking.type` switch without effort levels.
- **`minimax-m3`'s maximum output** is a dash in the model list; the catalog takes the 1M the platform reports.
- **The Guangzhou list omits several documented aliases** — `deepseek/deepseek-v4-flash*`, `deepseek/deepseek-v4-pro*` and the `hy-mt3-*` aliases — while the same models answer under their canonical ids. All of them stay registered.
- **The bare `deepseek-v4-flash`** has no row anywhere in `/v1/models`, and neither bare id has a price row of its own. Both are registered as aliases of the `0731 GA` entry.
- **`/v1/models` reports statuses the documentation does not name**: `online`, `pre-offline`, `discontinued` and `offline`. Only `online` and `pre-offline` are registered; the other two are skipped by discovery while their catalog entries stay.

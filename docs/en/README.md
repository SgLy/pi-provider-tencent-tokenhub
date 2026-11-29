# Tencent TokenHub for pi

[简体中文](../../README.md) · **English**

A pi provider for [Tencent Cloud TokenHub](https://cloud.tencent.com/document/product/1823), the aggregating gateway that serves Hunyuan, DeepSeek, GLM, Kimi, MiniMax, Qwen, MiMo and Step models through one OpenAI Chat Completions endpoint.

API keys do not work across sites, so the plugin registers one provider per TokenHub site:

| Provider id | Site | Base URL | API key environment variable |
|---|---|---|---|
| `tencent-tokenhub` | Guangzhou (mainland China) | `https://tokenhub.tencentmaas.com/v1` | `TOKENHUB_API_KEY` |
| `tencent-tokenhub-intl` | Singapore (global) | `https://tokenhub-intl.tencentmaas.com/v1` | `TOKENHUB_INTL_API_KEY` |

Model references look like `tencent-tokenhub/hy3` or `tencent-tokenhub-intl/glm-5.3`.

## What is registered

Every chat model TokenHub documents, plus the multimodal-understanding models. Each entry carries the documented context window, maximum output, input modalities, price, price tiers by input length, thinking switch, and the prompt-cache lifetime TokenHub bills for.

Video and audio inputs are not representable in pi's model schema, so video-capable models that also take images are registered as `text` + `image`, while a video-only model is registered text-only.

Image generation, video generation, 3D generation, speech synthesis/recognition and embedding models are filtered out during discovery, because pi has no endpoint for them.

## Model discovery

The plugin refreshes the model list from `GET /v1/models`:
1. That response carries each model's context window and output cap (`context_length` / `max_output_tokens`), which the plugin can use directly; when the response omits them, it falls back to 1M and 384k;
2. Input modalities, thinking switches, prices and prompt-cache lifetimes are not in the response, so they are matched and filled from the static catalog in code. When TokenHub ships a new model, that part of the catalog needs updating — see [PARAMS.md](PARAMS.md). Input is assumed to accept images, thinking stays off (its request shape varies by vendor), and cost is zero.
3. Non-chat models are skipped during discovery by their vendor-plus-family name. The skip list is [`NON_CHAT_SERIES`](../../src/discovery.ts#L27).

Model parameters are shared by both sites: every field except `cost` comes from the same catalog entry, so one fix applies to Guangzhou and Singapore together. What differs per site is the price table and the set of ids the platform returns.

## Costs

TokenHub publishes prices per site: Guangzhou follows the mainland [模型价格](https://cloud.tencent.com/document/product/1823/130055) page (CNY), Singapore follows the international [Model pricing](https://intl.cloud.tencent.com/document/product/1300/78937) page (USD). The plugin uses the former as the Guangzhou rate card and the latter as the Singapore one.

pi's cost field only accepts USD, so Guangzhou's CNY rates are written after dividing by a fixed **7.0**.

Some models (DeepSeek, for example) have peak and off-peak tiers, and the plugin registers the **off-peak** rate; the actual spend has to be checked on the platform or through another plugin.

## Regional endpoints and failover

TokenHub publishes backup hosts (`tokenhub.tencentmaas.cn`, `tokenhub-intl.tencentmaas.cn`) for outages of the primary host. Switch with `models.json` rather than editing the plugin; pi applies the override to both requests and discovery:

```json
{
  "providers": {
    "tencent-tokenhub": { "baseUrl": "https://tokenhub.tencentmaas.cn/v1" }
  }
}
```

## Thinking controls

TokenHub does not accept one shape for every model, so the plugin declares per family what the vendor documents: which switch each family sends, which levels are available, whether thinking can be turned off, and where the request body needs a fixup — see [THINKING.md](THINKING.md).

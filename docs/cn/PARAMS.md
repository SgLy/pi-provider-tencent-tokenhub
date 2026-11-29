# 参数来源与更新

本文说明每个模型参数的出处、落在哪个文件，以及新增或调整模型时怎么改。抓取页面、判读价格表这类操作细节在项目自带的 skill 里（`.agents/skills/tokenhub-catalog/SKILL.md`，可用 `/skill:tokenhub-catalog` 载入），这里只保留项目侧的映射与规则，不重复。

[← 返回 README](../../README.md)

## 参数的来源

| 参数 | 来源 | 位置 |
|---|---|---|
| 上下文窗口、最大输出（未收录的模型） | `GET /v1/models` 的 `context_length` / `max_output_tokens` | 运行时读取，不落盘 |
| 上下文窗口、最大输出（已收录的模型） | 中文站「模型列表」与国际站「Model list」 | `src/catalog.ts` 的 `MODEL_SPECS` |
| 输入模态、能力标签 | 同上 | `MODEL_SPECS.input` |
| 思考开关与可用档位 | 「深度思考」页与各厂商调用指南，整理见 [THINKING.md](THINKING.md) | `MODEL_SPECS.thinking` |
| 输入 / 输出 / 缓存 / 缓存写入费率、按输入长度分档 | 国际站「Model pricing」（美元），中国站「模型价格」（人民币） | `src/pricing.ts` |
| prompt cache 有效期 | 厂商调用指南 | `MODEL_SPECS.promptCache` |

`GET /v1/models` 只给 id、展示名、状态和上面那两个上限；其余参数都是手工转录，因此 TokenHub 发布新模型时需要更新插件。

## 项目侧的规则

- **两站参数共享**：除 `cost` 外每个字段都来自同一条 `MODEL_SPECS` 条目，改一处对广州和新加坡同时生效。
- **价格分工**：`GUANGZHOU_PRICES` 存中国站「模型价格」的人民币价，`USD_PRICES` 存国际站美元价目表的广州列；新加坡站以 `USD_PRICES` 为基准，`SINGAPORE_PRICES` 只覆盖其中与广州列不同的 15 个 id。中文页没有定价的 id 退回 `USD_PRICES`。
- **人民币折算固定 7.0**：pi 的成本字段只接受美元，而广州站以人民币结算，因此 `GUANGZHOU_PRICES` 的每条费率都是 `CNY_PER_USD = 7` 折算后的结果（`cny()` 在加载时换算），仅用于显示。
- **`cacheWrite` 取「缓存写入 - 5min」列**：pi 把 1 小时写入按输入价 2 倍计价，TokenHub 的 1h 列正好是这个值，所以 1h 费率不单独存储。
- **峰谷计价取谷价**：DeepSeek 除 `deepseek-v4-pro` 与 `deepseek-v3.2` 外都有峰谷两档，登记空闲时段费率。
- **目录只增不减**：页面上出现的每个 id（含别名、待下线 id）都写进 `MODEL_SPECS`；发现阶段只注册 `online` 与 `pre-offline`，`discontinued` / `offline` 跳过但不删条目。

## 改完之后

打印目录，与页面逐条对照：

```bash
node --input-type=module -e '
import { catalogModels } from "./src/catalog.ts";
import { TOKENHUB_ENDPOINTS } from "./src/endpoints.ts";
for (const m of catalogModels(TOKENHUB_ENDPOINTS[0]))
  console.log(m.id, m.name, m.contextWindow, m.maxTokens, JSON.stringify(m.cost));'
```

再确认两站除了 `cost` 之外完全一致、每个 id 都有价（`qwen3.5-flash` 与 `qwen3.5-plus` 是仅有的零成本条目）。

## 已知的文档缺口

以下是目录所编码的上游歧义与平台行为：

- **Kimi K3 的默认 effort** 在一张表里写作 `high`，周围正文却写 `max`。插件在用户选定档位前不发送 effort，因此以服务端默认值为准。
- **Qwen3.5 的多模态** 只有 `qwen3.5-plus` 有文档，因此它登记为支持图片，`qwen3.5-flash` 保持纯文本。
- **Step 5 与 YT-VITA** 没有厂商专篇，只得到平台级 `thinking.type` 开关、不发 `reasoning_effort`，因为没有文档说明可接受的取值。
- **视频输入只接受 URL**（`hunyuan-turbos-vision-video-20250728`、`youtu-vita`），`glm-5v-turbo` 另外拒绝 GIF 输入。pi 无法附带视频，图片在上传前也会被 pi 缩放并重新编码，所以这些限制在正常使用中触达不到。
- **已退役模型仍留在目录里且仍可选择。** `glm-5v-turbo`（2026-10-30）、`minimax-m2.7`（2026-11-17）、`hy4-preview`（2026-12-07）带有下线日期。`qwen3.5-flash`、`qwen3.5-plus`、`youtu-vita` 不在广州 `/v1/models` 的响应里；两个 qwen id 中只有 `qwen3.5-plus` 仍能应答（被路由到别处），`qwen3.5-flash`、`youtu-vita`、`mimo-v2.5-pro` 返回 `400004`。
- **`deepseek-v3.2` 与 `kimi-k2.5`** 只由国际站模型列表描述，其中没有给出它们的 `reasoning_effort` 取值，因此只挂平台级 `thinking.type` 开关，不带档位。
- **`minimax-m3` 的最大输出** 在模型列表里是「-」，目录采用平台自报的 1M。
- **广州清单缺若干文档化别名**——`deepseek/deepseek-v4-flash*`、`deepseek/deepseek-v4-pro*` 以及 `hy-mt3-*` 系列——但同一模型用规范 id 仍能应答。它们全部保持注册。
- **裸 `deepseek-v4-flash`** 在 `/v1/models` 里没有任何行，两个裸 id 也都没有独立的价格行。它们作为 `0731 GA` 条目的别名注册。
- **`/v1/models` 会返回文档未列出的状态**：`online`、`pre-offline`、`discontinued`、`offline`。只有 `online` 与 `pre-offline` 会被注册；另外两个在发现阶段跳过，但目录条目保留。

# 思考控制

TokenHub 不接受统一的思考参数结构，每个厂商认的开关不同，因此插件按系列声明各厂商文档写明的形式。

[← 返回 README](../../README.md)

| 系列 | pi 发送的开关 | 可用档位 | 能否关闭思考 |
|---|---|---|---|
| Hy4 系列 | `thinking.type` + `reasoning_effort` | `high` | 可以 |
| Hy3 | `thinking.type` + `reasoning_effort` | `low`、`high` | 可以 |
| DeepSeek | `thinking.type` + `reasoning_effort` | `low`、`high`、`max` | 可以 |
| DeepSeek V3.2 | `thinking.type` | — | 可以 |
| GLM-5.3 系列 | `thinking.type` + `reasoning_effort` | `low`、`high`、`max` | 不行（`disabled` 被忽略，思考照旧） |
| GLM-5.2 | `thinking.type` + `reasoning_effort` | `minimal` … `max` | 可以 |
| GLM-5V-Turbo | `thinking.type` | — | 不行（`disabled` 被拒绝） |
| Kimi K3 / K3.1 / K2.8 | 仅 `reasoning_effort` | `low`、`high`、`max` | 不行 |
| Kimi K2.7 Code | `thinking.type` | — | 不行 |
| Kimi K2.6、K2.5 | `thinking.type` | — | 可以 |
| MiniMax M3 | `thinking.type`（改写为 `adaptive`） | — | 可以 |
| MiniMax M3.1 Flash | `thinking.type`（改写为 `adaptive`） | — | 不行（`disabled` 被拒绝） |
| MiniMax M2.7 | `thinking.type`（改写为 `adaptive`） | — | 不行（`disabled` 被忽略） |
| Qwen3.5 | `enable_thinking` | — | 可以 |
| MiMo、Step、HY-Vision-1.5-Thinking | `thinking.type` | — | 可以 |

文档未列出的档位会从 `/thinking` 隐藏；`reasoning_effort` 只发给厂商文档写明可接受取值的模型。`thinking.budget_tokens` 从不发送——TokenHub 把它当作提示，多个模型会忽略，pi 的「档位 → effort」映射才是文档定义的开关。

## 请求体改写

MiniMax 系列需要改写请求体，由 `before_provider_request` 钩子完成，且只作用于当前 TokenHub provider：`minimax-m3` 与 `minimax-m2.7` 会对 `thinking.type: "enabled"` 返回 `400001`，而 pi 在任何激活档位下都发 `enabled`，因此改写为 `adaptive`。三个 MiniMax 模型还会带上 `reasoning_split: true`，让思维链以 `reasoning_content` 返回，而不是混在 `content` 里变成 `<think>…</think>`。

## 保留式思考

保留式思考通过回填 `reasoning_content` 实现：pi 把思考块按 TokenHub 要求的字段随请求重放，这是多轮推理上下文所需的形式。

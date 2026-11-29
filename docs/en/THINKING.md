# Thinking controls

TokenHub does not accept one shape for every model; each vendor reads a different switch, so the plugin declares per family what the vendor documents.

[← Back to README](README.md)

| Family | Switch pi sends | Available levels | Can turn thinking off |
|---|---|---|---|
| Hy4 family | `thinking.type` + `reasoning_effort` | `high` | yes |
| Hy3 | `thinking.type` + `reasoning_effort` | `low`, `high` | yes |
| DeepSeek | `thinking.type` + `reasoning_effort` | `low`, `high`, `max` | yes |
| DeepSeek V3.2 | `thinking.type` | — | yes |
| GLM-5.3 family | `thinking.type` + `reasoning_effort` | `low`, `high`, `max` | no (`disabled` is ignored, thinking stays on) |
| GLM-5.2 | `thinking.type` + `reasoning_effort` | `minimal` … `max` | yes |
| GLM-5V-Turbo | `thinking.type` | — | no (`disabled` is rejected) |
| Kimi K3 / K3.1 / K2.8 | `reasoning_effort` only | `low`, `high`, `max` | no |
| Kimi K2.7 Code | `thinking.type` | — | no |
| Kimi K2.6, K2.5 | `thinking.type` | — | yes |
| MiniMax M3 | `thinking.type` (rewritten to `adaptive`) | — | yes |
| MiniMax M3.1 Flash | `thinking.type` (rewritten to `adaptive`) | — | no (`disabled` is rejected) |
| MiniMax M2.7 | `thinking.type` (rewritten to `adaptive`) | — | no (`disabled` is ignored) |
| Qwen3.5 | `enable_thinking` | — | yes |
| MiMo, Step, HY-Vision-1.5-Thinking | `thinking.type` | — | yes |

Levels outside the documented column are hidden from `/thinking`; `reasoning_effort` is only sent for models whose vendor documents accepted values. `thinking.budget_tokens` is never sent — TokenHub treats it as a hint that several models ignore, and pi's level → effort mapping is the documented control.

## Request-body fixups

The MiniMax models need a request-body fixup, applied in the `before_provider_request` hook and scoped to the active TokenHub provider: `minimax-m3` and `minimax-m2.7` reject `thinking.type: "enabled"` with `400001`, and pi sends `enabled` for any active thinking level, so it is rewritten to `adaptive`. All three MiniMax models also get `reasoning_split: true` so the chain of thought arrives as `reasoning_content` instead of being embedded in `content` as `<think>…</think>`.

## Preserved thinking

Preserved thinking works by replaying `reasoning_content`: pi sends the thinking blocks back on the field TokenHub expects, which is the form multi-turn reasoning context needs.

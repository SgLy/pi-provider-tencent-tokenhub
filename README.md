# 腾讯云 TokenHub for pi

[English](docs/en/README.md) · **简体中文**

为 [腾讯云 TokenHub](https://cloud.tencent.com/document/product/1823) 提供 pi provider。TokenHub 是聚合网关，通过同一个 OpenAI Chat Completions 端点提供混元、DeepSeek、GLM、Kimi、MiniMax、Qwen、MiMo 与 Step 系列模型。

由于 API Key 不能跨站点使用，插件注册两个 provider，一个站点一个：

| Provider id | 站点 | Base URL | API Key 环境变量 |
|---|---|---|---|
| `tencent-tokenhub` | 广州（中国大陆） | `https://tokenhub.tencentmaas.com/v1` | `TOKENHUB_API_KEY` |
| `tencent-tokenhub-intl` | 新加坡（全球） | `https://tokenhub-intl.tencentmaas.com/v1` | `TOKENHUB_INTL_API_KEY` |

模型引用形如 `tencent-tokenhub/hy3` 或 `tencent-tokenhub-intl/glm-5.3`。

## 收录范围

TokenHub 文档中出现的全部对话模型以及多模态理解模型。每个条目都带上文档给出的上下文窗口、最大输出、输入模态、价格、按输入长度分档的价格、思考开关，以及 TokenHub 计费的 prompt cache 有效期。

视频与音频输入无法用 pi 的模型 schema 表达，因此同时支持图片的视频模型登记为 `text` + `image`，而只吃视频的模型登记为纯文本。

图像生成、视频生成、3D 生成、语音合成 / 识别、向量模型会在发现阶段被过滤掉，因为 pi 没有对应端点。

## 模型发现

插件通过 `GET /v1/models` 自动刷新模型列表：
1. 该接口会返回模型的上下文窗口与最大输出（`context_length` / `max_output_tokens`），本插件可以直接采用；接口缺少上下文窗口与最大输出时，默认回落到 1M 与 384k；
2. 输入模态、思考开关、价格与 prompt cache 有效期不在接口里，因此由代码中的静态目录匹配并填充。TokenHub 发布新模型时，这部分参数需要更新插件，方法见 [docs/cn/PARAMS.md](docs/cn/PARAMS.md)。默认输入按支持图片处理，思考保持关闭（请求结构逐厂商不同），成本为 0。
3. 非对话模型在发现阶段通过系列组合名跳过。跳过列表见 [`NON_CHAT_SERIES`](src/discovery.ts#L27)

模型参数两站共享：除 `cost` 之外的每个字段都来自同一条目录条目，改一处对广州和新加坡同时生效。站点之间不同的只有价格表和平台返回的 id 集合。

## 成本

TokenHub 把价格分别公布在两个站点：广州站按中国站的[模型价格](https://cloud.tencent.com/document/product/1823/130055)（人民币），新加坡站按国际站的 [Model pricing](https://intl.cloud.tencent.com/document/product/1300/78937)（美元）。插件用前者作为广州站费率、后者作为新加坡站费率。

pi 的成本字段只接受美元，因此广州站的人民币价按固定 **7.0** 折算后写入。

部分模型（如 DeepSeek）的费率有峰谷计价，插件写入的是**谷价**，实际花费需要查询平台或者通过其他插件实现。

## 地域端点与故障转移

TokenHub 为主域名故障提供备用域名（`tokenhub.tencentmaas.cn`、`tokenhub-intl.tencentmaas.cn`）。用 `models.json` 切换，不要改插件；pi 会把覆盖同时应用到请求和发现：

```json
{
  "providers": {
    "tencent-tokenhub": { "baseUrl": "https://tokenhub.tencentmaas.cn/v1" }
  }
}
```

## 思考控制

TokenHub 不接受统一的思考参数结构，因此插件按系列声明各厂商文档写明的形式：每个系列发送哪个开关、哪些档位可用、能否关闭，以及需要改写请求体的地方，见 [docs/cn/THINKING.md](docs/cn/THINKING.md)。

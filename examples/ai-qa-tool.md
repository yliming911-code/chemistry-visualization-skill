# AI Q&A Tool Specification AI 问答工具规格

An AI tool built on this skill answers a chemistry question and generates the
matching visualization in one response.

基于本 skill 的 AI 工具，在一次回答中同时给出讲解和对应的可视化。

## Input 输入

- A chemistry question in Chinese or English, for example:
  - "SN2 是什么？为什么构型会翻转？"
  - "Show me esterification step by step."
  - "葡萄糖为什么易溶于水？"

## Output 输出

1. **Direct answer 直接回答**: two to four sentences that answer the question
   before any detail.
2. **Equation 方程式**: overall reaction or molecular formula with conditions.
3. **Visualization 可视化**: one interactive artifact chosen by question type:
   - Mechanism question: step animation with electron-transfer arrows,
     intermediates or transition states, play/pause, timeline scrubber,
     drag rotation.
   - Structure question: rotatable 3D model, ball-and-stick and
     space-filling switch, atom labels.
   - Comparison question: side-by-side panels plus an energy curve.
4. **Key points 要点**: rate law, stereochemistry outcome, or property
   explanation, plus one common mistake.
5. **Self-test 自测**: one question with a hidden answer.

## Routing rules 路由规则

- Contains a reaction name or "机理 / mechanism": mechanism animation.
- Contains a compound name or "结构 / structure": 3D molecular model.
- Contains "区别 / difference / vs": comparison layout with energy curve.
- Contains "为什么 / why": answer first, then visualize the cause
  (for example hydrogen bonding for solubility, carbocation stability for
  Markovnikov orientation).

## Quality gate 质量检查

Before delivering, verify atom balance, charge balance, valency, arrow
direction, and stereochemistry outcome as required by SKILL.md. State any
simplification. Never provide preparation procedures for dangerous chemicals.

## Reference implementation 参考实现（2026-12-13 已上线验证）

A working web version exists: the user pastes their own **Cloudflare
Workers AI** Account ID and API token into the page; the backend calls the
model and returns structured JSON, which the page renders as answer +
canvas ball-and-stick visualization with stage playback and drag rotation.
Without a token, a built-in knowledge base answers five core topics
(SN2, SN1, esterification, benzene, glucose).

已上线的网页版：用户把自己的 **Cloudflare Workers AI** Account ID 和
API Token 填入页面，后端调用模型返回结构化 JSON，页面渲染为回答 +
可拖动旋转的球棍模型动画（分阶段播放）。无令牌时内置知识库回答
五个核心主题（SN2、SN1、酯化、苯、葡萄糖）。

- Endpoint 接口: `POST https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1/chat/completions`
  with `Authorization: Bearer <token>`.
- Models 模型: primary `@cf/zai-org/glm-4.7-flash` (good Chinese, cheap in
  Neurons), fallback `@cf/meta/llama-3.3-70b-instruct-fp8-fast`. Avoid
  Workers-Paid-only models. 主模型 GLM-4.7-Flash，备 Llama 3.3 70B，
  避开仅付费计划可用的模型。
- Free tier 免费额度: 10,000 Neurons/day, resets 00:00 UTC, no credit
  card or real-name verification needed. 每天 10,000 Neurons 免费，
  不用绑卡、不用实名。
- Token handling 令牌处理: sent only with the current request, never
  persisted or logged. 令牌只随当次请求发送，不保存、不写日志。
- Response JSON: `{direct_answer, equation, key_points[], common_mistake,
  self_test:{question,answer}, visualization:{type,title,stages:[{label,
  description}],atoms:[{element,x,y,z}],bonds:[[i,j]]}}`; parse failure
  degrades to plain-text answer. 解析失败降级为纯文本回答。

### Provider notes 选型记录（香港可用性，2026-12 实测）

- Gemini API / AI Studio: not available in Hong Kong. 香港不可用。
- Groq console: returned Forbidden in the user's browser. 控制台被拒绝。
- OpenRouter free models: hit 429 rate limits on first use. 免费模型易限流。
- SiliconFlow 硅基流动: requires real-name verification. 需要实名认证。
- GitHub Models: retired 2026-07-30. 已停服。
- Mistral free API tier: discontinued. 免费 API 已取消。
- Cloudflare Workers AI: worked. 最终可用方案。

## Roadmap 路线图

- v1.1: this specification and routing rules in SKILL.md. ✅
- v1.2: interactive demo page with built-in topics and SN2 animation. ✅
- v1.3: live AI Q&A web tool on Cloudflare Workers AI (user-supplied
  token, structured JSON, visualization). ✅ 2026-12-13
- v1.4: more mechanism animations (SN1, esterification, aromatic substitution).
- v1.5: compound library expansion (amino acids, DNA bases, common drugs).

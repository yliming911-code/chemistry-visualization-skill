# Structure Builder + AI Reaction Judge 结构搭建 + AI 反应判断

A mechanism library can never be complete. Instead of only browsing
pre-made mechanisms, let the user **build any structure** and ask the AI
whether it reacts, what reaction it is, and how the mechanism goes.

机理库永远加不完。与其只浏览预制机理，不如让使用者**自己搭任意结构**，
再让 AI 判断是否反应、是什么反应、机理如何进行。

## Flow 流程

1. **Build 搭建**: two canvases (reactant A + reactant B). Tap elements
   (H C N O S P halogens Na K Ca Fe Cu Zn), connect atoms, switch bond
   order (single/double/triple), mark charges, insert groups in one tap
   (OH, NH2, COOH, CHO, benzene ring, NO2, SO3H). Hydrogens auto-fill by
   valency; molecular formula and SMILES update live. SMILES input and
   ~20 templates (ethene, ethanol, acetic acid, benzene, bromoethane,
   NaOH, H2SO4, ...) are also supported.
   两个画布搭反应物 A + B，点元素、连键、切键级、标电荷、插基团；
   氢按价态自动补，分子式与 SMILES 同步显示；支持 SMILES 输入与约
   20 个模板载入。
2. **Judge 判断**: structures (JSON + SMILES + formula + optional
   conditions) go to the AI, which returns structured JSON:
   `{reacts, reaction_type, conditions, products[], direct_answer,
   equation, key_points[], common_mistake, self_test, confidence_note,
   visualization:{stages:[{label,description,electron_flow}], atoms,
   bonds}}`.
3. **Generate 生成**: the page renders conclusion → equation → step-by-step
   mechanism animation (ball-and-stick, stage playback, drag rotation)
   → key points → self-test. 结论 → 方程式 → 分步机理动画 → 要点 → 自测。

## Rules that keep it honest 防编造规则

- **Say "no reaction" when true**: e.g. methane + water at room
  temperature returns `reacts=false` with the reason and the conditions
  that would be needed. Never invent a mechanism.
  不反应就老实说不反应（如甲烷+水常温），并说明所需条件。
- **Condition-dependent products**: list competing outcomes, e.g.
  ethanol + conc. H2SO4 gives ether at 140 °C, ethene at 170 °C.
  条件决定产物时列出竞争反应。
- **Code-level validation**: atom balance, charge balance, valency and
  equation balancing are checked in backend code, not trusted to the AI.
  Failures trigger one AI retry with the error; still failing degrades to
  text-only labelled "not validated". 后端代码校验原子/电荷守恒与价态，
  不合格让 AI 重答一次，仍不合格降级并标注。
- **Confidence label**: "typical reaction" vs "AI inference, check your
  textbook". 标注典型反应或 AI 推测。
- **Safety**: no mechanism generation for dangerous-chemical preparation
  routes; teaching-level explanation only. 危险制备路线拒绝生成。

## Implementation 实现

Reference implementation shipped 2026-12-13 in the companion web tool
(same Cloudflare Workers AI backend as `ai-qa-tool.md`: user-supplied
Account ID + token, GLM-4.7-Flash primary, Llama 3.3 70B fallback,
token never persisted). Without a token the builder still works and
three built-in examples demonstrate the judge (ethene + HBr reacts,
methane + water does not, ethanol + conc. H2SO4 condition split).

参考实现已于 2026-12-13 上线（与 ai-qa-tool.md 共用 Cloudflare 后端，
令牌不保存）。无令牌时搭建器可用，内置三个判断示例。

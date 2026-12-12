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

## Roadmap 路线图

- v1.1: this specification and routing rules in SKILL.md.
- v1.2: single-file interactive demo page (question input, built-in topics,
  SN2 animation with drag rotation).
- v1.3: more mechanism animations (SN1, esterification, aromatic substitution).
- v1.4: compound library expansion (amino acids, DNA bases, common drugs).

# Chemistry Visualization Skill 化学可视化 Skill

An Agent Skill that teaches AI assistants to create clear, interactive
chemistry visualizations for learning and teaching.

一个教 AI 助手制作清晰、互动的化学可视化内容的 Agent Skill，
适用于化学学习与教学。

## What it does 功能

- **Reaction mechanism animations 机理动画**: step-by-step electron-transfer
  arrows, intermediates, transition states, stereochemistry, and energy curves
  for 14 core mechanisms including SN1, SN2, E1, E2, electrophilic addition,
  carbonyl addition, esterification, and electrophilic aromatic substitution.
- **3D molecular models 有机物 3D 模型**: rotatable ball-and-stick and
  space-filling views with atom labels, formula, molar mass, and functional
  group notes.
- **Bilingual friendly 双语友好**: Chinese and English labels for curricula
  such as HKDSE and Hong Kong associate degree programmes.
- **Accuracy checks 准确性检查**: atom and charge balance, valency, arrow
  direction, and stereochemistry outcome are verified before delivery.
- **Mobile first 移动优先**: single self-contained HTML output that opens on
  a phone without installation.

## How to use 使用方法

Copy this folder into your agent's skills directory, or upload `SKILL.md`
where your platform accepts Agent Skills. Then ask things like:

- "Animate the SN2 reaction of hydroxide with bromomethane."
- "画一下酯化反应的机理，标出电子转移箭头。"
- "Show glucose in 3D and explain its functional groups."

## Structure 结构

- `SKILL.md` — the skill instructions
- `references/mechanisms.md` — core mechanism library
- `references/compounds.md` — starter compound set
- `examples/ai-qa-tool.md` — AI Q&A tool specification: answer plus matching visualization
- `examples/structure-builder.md` — build any structure, AI judges the reaction and generates the mechanism 结构搭建 + AI 反应判断

## Safety 安全说明

For education only. This skill visualizes textbook mechanisms and molecular
structures. It does not provide preparation procedures for dangerous
chemicals.

仅供教育用途。本 skill 可视化教科书机理与分子结构，
不提供危险化学品的制备方法。

## License 许可证

MIT

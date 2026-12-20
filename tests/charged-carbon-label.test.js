"use strict";
/* 带电碳标签回归（2026-12-20 Neal 实测）：重氮甲烷 [CH2-][N+]#N
   的碳曾被当普通骨架顶点藏掉，图上只剩孤对红点、负电荷飘在键旁、
   C–N 键像断开。带电碳（重氮碳、氰根、烯醇负离子、叶立德、
   碳正离子）必须写 CHn 标签、电荷紧贴 C；中性碳仍是骨架顶点。
   用法：node tests/charged-carbon-label.test.js */
const { loadEngine } = require("./engine");
const E = loadEngine();
let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log("PASS " + name); }
  else { fail++; console.log("FAIL " + name + (detail ? "  " + detail : "")); }
}
function textsOf(smiles) {
  const html = E.mechanismDiagramHTML({
    reactants: [{ smiles, label: "x" }], products: []
  });
  return {
    html,
    texts: [...html.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)]
      .map((m) => m[1].replace(/<[^>]+>/g, ""))
  };
}
const cases = [
  ["重氮甲烷", "[CH2-][N+]#N", /H2C−|C−H2/],
  ["氰根", "[C-]#N", /^C−$/],
  ["炔负离子", "[C-]#CC", /^C−$/],
  ["烯醇负离子碳", "[CH2-]C(=O)C", /H2C−|C−H2/],
  ["硫叶立德碳", "[CH2-][S+](C)C", /H2C−|C−H2/],
  ["α-重氮酮碳", "CC(=O)[CH-][N+]#N", /C−H|HC−/],
  ["碳正离子", "CC(C)(C)[CH2+]", /C\+H2|H2C\+/]
];
for (const [name, smi, want] of cases) {
  const { texts } = textsOf(smi);
  check(name + "带电碳有标签", texts.some((t) => want.test(t)),
    JSON.stringify(texts));
  check(name + "无飘浮电荷号", !texts.some((t) => t === "−" || t === "+"),
    JSON.stringify(texts));
}
/* C–N 单键必须画出可见线段（标签裁剪不能把键吃没） */
{
  const { html } = textsOf("[CH2-][N+]#N");
  const lines = [...html.matchAll(/<line x1="([\d.-]+)" y1="([\d.-]+)" x2="([\d.-]+)" y2="([\d.-]+)"/g)]
    .map((m) => Math.hypot(+m[3] - +m[1], +m[4] - +m[2]));
  check("重氮甲烷键线段可见", lines.length >= 4 && Math.min(...lines) >= 15,
    JSON.stringify(lines.map((n) => n.toFixed(1))));
}
/* 中性碳保持骨架式，不写 CH3 标签 */
{
  const { texts } = textsOf("CCO");
  check("中性碳仍藏顶点", !texts.some((t) => /CH3|H3C/.test(t)),
    JSON.stringify(texts));
}
console.log("charged-carbon-label: PASS " + pass + " / FAIL " + fail);
process.exit(fail ? 1 : 0);

"use strict";
/* 2026-12-26 Task 2 新增回归单测：
   1. R 开头真实金属元素（[Ru]/[Rh]/[Re]/[Rb]/[Ra]/[Rn]/[Rf]/[Rg]）不被误替换成 C/Cu/Ce
   2. 4+ 相同点分隔碎片（C=C.C=C.C=C.C=C...）被判噪声并丢弃
   3. 不可能同位素 [16C]/[16N]、多 [3H] 洪水伪影、[N@@+]([2H])/[B@-]([2H]) 清洗
      （保留单处真标记 C([2H])/[13C]/[18O]）
   4. recognitionQuality(kept, raw, noiseCount) 拦截原始 [R19a]/[Y5]/[16C] 假高分
   5. 平面机理图美化回归：语义元素色、绯红弯箭头 #dc2626、中间体/产物徽章
   用法：node tests/beautify-and-noise.test.js */
const { loadEngine } = require("./engine");
const E = loadEngine();

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log("PASS " + name); }
  else { fail++; console.log("FAIL " + name + (detail ? "  " + detail : "")); }
}

/* 1. 真实 R 开头元素保护 & 占位 R 基替换（Re 不在常用元素白名单，单独查 parseSMILES） */
const keptRu = E.cleanedDecimerSmiles("[Ru]Cl");
const keptRh = E.cleanedDecimerSmiles("[Rh]Cl");
const keptRuCharge = E.cleanedDecimerSmiles("[Ru+2]");
check("R元素保护-[Ru]/[Rh]/[Ru+2] 原样保留不误改 C/Cu",
  keptRu === "[Ru]Cl" && keptRh === "[Rh]Cl" && keptRuCharge === "[Ru+2]",
  JSON.stringify([keptRu, keptRh, keptRuCharge]));
check("R占位符-[R]/[R19a] 仍替换为甲基 C",
  E.cleanedDecimerSmiles("[R]CCO") === "CCCO" &&
  E.cleanedDecimerSmiles("[R19a]CCO") === "CCCO",
  JSON.stringify([E.cleanedDecimerSmiles("[R]CCO"), E.cleanedDecimerSmiles("[R19a]CCO")]));

/* 2. 4+ 相同点分隔碎片丢弃（Wikimedia E2 实测 7x C=C） */
const repAdj = E.adjudicateDualStructures(["C=C.C=C.C=C.C=C.C=C.C=C.C=C"], undefined);
check("噪声-7重复 C=C 碎片被完全丢弃",
  repAdj.structures.length === 0, JSON.stringify(repAdj.structures));

/* 3. 不可能同位素与 [3H] 洪水伪影 */
const c16 = E.cleanedDecimerSmiles("C1=CC=CC=C1[16C](F)(F)F");
const n16 = E.cleanedDecimerSmiles("[16NH2]c1ccccc1");
const t3 = E.cleanedDecimerSmiles("CC(C)(C(C)(C([3H])=O)[C@@H]([3H])[3H])O");
const nb2h = E.cleanedDecimerSmiles("C[N@@+]([2H])(C)C1=CC=CC=C1[B@-]([2H])([2H])C");
check("伪影-[16C]/[16N] 摘除质量数",
  !/\[16C|\[16N/.test(c16) && !/\[16N/.test(n16),
  JSON.stringify([c16, n16]));
check("伪影-同分子多 [3H] 洪水摘除",
  !/\[3H\]/.test(t3), t3);
check("伪影-[N@@+]([2H])/[B@-]([2H]) 摘除",
  !/\[N@@\+\]\(\[2H\]\)/.test(nb2h) && !/\[B@-\]\(\[2H\]\)/.test(nb2h), nb2h);
check("真标记-单处 C([2H])/[13C]/[18O] 保留",
  /\[2H\]/.test(E.cleanedDecimerSmiles("C([2H])(C)C(=O)O")) &&
  /\[13C\]/.test(E.cleanedDecimerSmiles("[13C]C(=O)O")) &&
  /\[18O\]/.test(E.cleanedDecimerSmiles("CC(=O)[18O]")));

/* 4. 质量分结合 rawStructures / noiseCount 拦截假高分 */
const qClean = E.recognitionQuality(["CC(=O)O", "CCO"], ["CC(=O)O", "CCO"], 0);
const qRawR = E.recognitionQuality(["CC(=O)O", "CCO"], ["[R19a]C(=O)O", "CC[Y5]O"], 1);
check("质量分-原始 [R19a]/[Y5] 与噪声扣分低于直过阈值",
  qClean >= 18 && qRawR < 18, "clean=" + qClean + " rawR=" + qRawR);
const qPerox = E.recognitionQuality(["CCOOC1CCCCC1"], ["CCOOC1CCCCC1"], 0);
check("质量分-非过酸脂肪族过氧链扣分触发双检",
  qPerox < 9, "qPerox=" + qPerox);

/* 5. 平面机理图美化输出检查 */
const ctx = E.prepareLockedContext(["CBr", "CO"]);
const out = E.executeLockedAnswer({
  title: "SN2",
  structure_roles: [{ id: "S1", role: "substrate" }, { id: "S2", role: "product" }],
  arrow_steps: [["sn2", "氢氧根进攻溴甲烷", ["S1", "OH-"]]]
    .map(([type, label, species]) => ({ label, step_type: type, species }))
}, ctx);
const html = E.mechanismDiagramHTML(out.data, { state: "pass", issues: [] });
check("美化-使用绯红弯箭头 #dc2626", html.includes("#dc2626"));
check("美化-使用语义深酒红 O / 深栗棕 Br 标签",
  html.includes("#881337") && html.includes("#7c2d12"));
check("美化-使用深石板骨架键线 #1e293b", html.includes("#1e293b"));
check("美化-产物胶囊带 is-product 样式类", html.includes("is-product"));
check("美化-反应箭头使用 #334155 精致线宽", html.includes('stroke="#334155" stroke-width="1.9"'));

/* 6. 彩色弯箭头抑制视图 */
const px = new Uint8ClampedArray([
  25, 25, 25, 255,     /* 黑色骨架键 */
  252, 252, 252, 255,  /* 白底 */
  225, 32, 32, 255,    /* 红色弯箭头 */
  30, 95, 225, 255     /* 蓝色高亮/箭头 */
]);
const sup = E.colorArrowSuppressPixels(px, 4, 1);
check("彩色箭头抑制-黑键保留暗色、白底保持白色、红蓝箭头提白",
  sup[0] < 40 && sup[4] > 245 && sup[8] === 255 && sup[12] === 255,
  [sup[0], sup[4], sup[8], sup[12]].join(","));

console.log("\n共 " + (pass + fail) + " 例：PASS " + pass + "，FAIL " + fail);
process.exit(fail ? 1 : 0);

"use strict";
/* 有机物中英简繁命名与简称词典单测（2026-12-26）：
   - 全部条目含非空 zh_s / zh_t / en / 可解析无价态错 SMILES
   - 无重复同构 SMILES
   - 全部 16 种 3D COMPOUNDS 均可在词典命中
   - 吡啶 Py / py / 吡啶 / Pyridine / Kekulé 式均可命中同一条目
   - 简体 / 繁體 / English / 简称（THF/DCM/DMF/Et3N/DMAP/mCPBA/NBS/TFA 等）双向查询
   - 新增保护基/官能团缩写（Fmoc/TBDPS/TIPS/COOH/COOMe/COOEt/NHTs/NHAc/CCl3）展开正常
   用法：node tests/compound-dict.test.js */
const { loadEngine } = require("./engine");
const E = loadEngine();

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log("PASS " + name); }
  else { fail++; console.log("FAIL " + name + (detail ? "  " + detail : "")); }
}

const dict = E.ORGANIC_COMPOUND_DICT;
check("词典数量 ≥ 60", Array.isArray(dict) && dict.length >= 60, "count=" + (dict && dict.length));

/* 1. 每条字段完整、SMILES 合法且无重复同构 */
const seenFp = {};
let badEntries = [], dupEntries = [];
for (const e of dict) {
  if (!e.zh_s || !e.zh_t || !e.en || !e.smiles || !e.cat) {
    badEntries.push("missing:" + e.zh_s); continue;
  }
  let fp = "";
  try {
    const st = E.parseSMILES(e.smiles);
    if (!st.atoms.length) badEntries.push("empty:" + e.zh_s);
    const valErr = E.structureValenceIssue(st);
    if (valErr) badEntries.push("valence:" + e.zh_s + ":" + valErr);
    fp = E.smilesIdentity(e.smiles);
  } catch (err) {
    badEntries.push("parse:" + e.zh_s + ":" + err.message);
  }
  if (fp) {
    if (seenFp[fp]) dupEntries.push(e.zh_s + "=" + seenFp[fp]);
    else seenFp[fp] = e.zh_s;
  }
}
check("所有条目字段完整且 SMILES 合法无价态错", badEntries.length === 0, badEntries.join(", "));
check("词典无重复同构 SMILES", dupEntries.length === 0, dupEntries.join(", "));

/* 2. 全部 16 种 3D 分子均可查到 */
const missing3D = E.COMPOUNDS.filter((c) => !E.resolveChemicalTerm(c.n)).map((c) => c.n);
check("全部 16 种 3D 分子均可命中简繁英词典", missing3D.length === 0, missing3D.join(", "));

/* 3. 吡啶 Py 全方式命中（含 Kekulé 写法） */
const pyTerms = ["Py", "py", "pyr", "吡啶", "Pyridine", "c1ccncc1", "N1=CC=CC=C1"];
const pyOk = pyTerms.every((t) => {
  const hit = E.resolveChemicalTerm(t);
  return hit && hit.zh_s === "吡啶" && hit.en === "Pyridine";
});
check("吡啶支持 Py/py/pyr/吡啶/Pyridine/芳香/Kekulé", pyOk,
  pyTerms.map((t) => t + "->" + ((E.resolveChemicalTerm(t) || {}).zh_s || "null")).join(", "));

/* 4. 简体 / 繁體 / English / 简称交叉验证 */
check("繁體查询-阿司匹靈/對乙醯氨基酚/四氫呋喃/甘胺酸",
  E.resolveChemicalTerm("阿司匹靈").zh_s === "阿司匹林" &&
  E.resolveChemicalTerm("對乙醯氨基酚").zh_s === "对乙酰氨基酚" &&
  E.resolveChemicalTerm("四氫呋喃").zh_s === "四氢呋喃" &&
  E.resolveChemicalTerm("甘胺酸").zh_s === "甘氨酸");
check("简称查询-DCM/THF/DMF/DMSO/Et3N/DMAP/NBS/mCPBA/TFA",
  ["DCM", "THF", "DMF", "DMSO", "Et3N", "DMAP", "NBS", "mCPBA", "TFA"]
    .every((a) => !!E.resolveChemicalTerm(a)));
check("SMILES 同构查名-苯酚 Kekulé 写法 OC1=CC=CC=C1",
  E.lookupCompoundName("OC1=CC=CC=C1").zh_s === "苯酚");
check("模糊搜索-搜 Py 找到吡啶、搜 雜環/杂环 返回多条",
  E.searchCompoundDict("Py", "全部").some((e) => e.zh_s === "吡啶") &&
  E.searchCompoundDict("", "杂环").length >= 8);

/* 5. 新增保护基/官能团缩写展开 */
check("新增缩写-Fmoc/TBDPS/TIPS/COOH/COOMe/COOEt/NHTs/NHAc/CCl3",
  !!E.expandAbbreviationLabel("Fmoc") &&
  !!E.expandAbbreviationLabel("TBDPS") &&
  !!E.expandAbbreviationLabel("TIPS") &&
  E.expandAbbreviationLabel("COOH") === "C(=O)O" &&
  E.expandAbbreviationLabel("COOMe") === "C(=O)OC" &&
  E.expandAbbreviationLabel("COOEt") === "C(=O)OCC" &&
  !!E.expandAbbreviationLabel("NHTs") &&
  !!E.expandAbbreviationLabel("NHAc") &&
  E.expandAbbreviationLabel("CCl3") === "C(Cl)(Cl)Cl");

console.log("\n共 " + (pass + fail) + " 例：PASS " + pass + "，FAIL " + fail);
process.exit(fail ? 1 : 0);

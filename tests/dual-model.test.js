"use strict";
/* 双模型裁决（DECIMER × MolScribe）单测。
   用法：node tests/dual-model.test.js
   覆盖一致 / 不一致（无证据、分子式、产物、同组互证）/ 都无效 /
   molscribe 缺失与失败降级 / 一份无效另一份救回。
   裁决函数从 docs/index.html 抽取（tests/engine.js），测的是页面
   里同一份代码。分歧应记 console.warn，这里截获并断言。 */
const { loadEngine } = require("./engine");

const E = loadEngine();
const warnings = [];
const realWarn = console.warn;
console.warn = function () { warnings.push(Array.from(arguments)); };

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log("PASS " + name); }
  else { fail++; console.log("FAIL " + name + (detail ? "  " + detail : "")); }
}
function mol(smiles, canonical, formula) {
  return { smiles, valid: true, canonical: canonical || smiles, formula: formula || "" };
}

/* 1. 一致：写法不同、规范化后同一结构（乙酸两种写法、苯酚芳香/Kekulé） */
let r = E.adjudicateDualStructures(["CC(=O)O"],
  [mol("CC(O)=O", "CC(=O)O", "C2H4O2")]);
check("一致-乙酸放行且双重校验", r.structures[0] === "CC(=O)O" &&
  r.dualCheck.allAgree && r.dualCheck.agreed === 1 &&
  r.dualCheck.items[0].outcome === "agree", JSON.stringify(r.dualCheck));

r = E.adjudicateDualStructures(["c1ccccc1O"],
  [mol("OC1=CC=CC=C1", "Oc1ccccc1", "C6H6O")]);
check("一致-苯酚芳香与Kekulé算一致", r.dualCheck.allAgree &&
  r.structures[0] === "c1ccccc1O", JSON.stringify(r.dualCheck));

/* 2. 不一致、无任何证据：DECIMER 胜，且后台记日志 */
warnings.length = 0;
r = E.adjudicateDualStructures(["CC(=O)O"],
  [mol("CC(=O)N", "CC(N)=O", "C2H5NO")]);
check("不一致-无证据DECIMER胜", r.structures[0] === "CC(=O)O" &&
  r.dualCheck.disagreed === 1 && !r.dualCheck.allAgree &&
  r.dualCheck.items[0].outcome === "decimer", JSON.stringify(r.dualCheck));
check("不一致-分歧记console日志", warnings.length === 1 &&
  /\[dual-model\]/.test(String(warnings[0][0])),
  JSON.stringify(warnings));

/* 3. 不一致、与分子式/产物对上者胜 */
r = E.adjudicateDualStructures(["CC(=O)O"],
  [mol("CC(=O)N", "CC(N)=O", "C2H5NO")], { formulas: ["C2H5NO"] });
check("不一致-分子式对上MolScribe胜", r.structures[0] === "CC(N)=O" &&
  r.dualCheck.items[0].outcome === "molscribe", JSON.stringify(r.dualCheck));

r = E.adjudicateDualStructures(["CC(=O)O"],
  [mol("CC(=O)N", "CC(N)=O", "C2H5NO")], { products: ["NC(C)=O"] });
check("不一致-产物对上MolScribe胜", r.structures[0] === "CC(N)=O" &&
  /产物/.test(r.dualCheck.items[0].reason), JSON.stringify(r.dualCheck));

/* 4. 不一致、拍照时靠同组结构互证：S1 双模型一致是苯酚，
      S2 的 MolScribe 与 S1 同为苯酚、DECIMER 认成乙酸 */
r = E.adjudicateDualStructures(["c1ccccc1O", "CC(=O)O"],
  [mol("Oc1ccccc1", "Oc1ccccc1", "C6H6O"),
   mol("OC1=CC=CC=C1", "Oc1ccccc1", "C6H6O")]);
check("不一致-同组互证MolScribe胜", r.structures[1] === "Oc1ccccc1" &&
  r.dualCheck.agreed === 1 && r.dualCheck.disagreed === 1 &&
  !r.dualCheck.allAgree, JSON.stringify(r.dualCheck));

/* 同组分子式互证：S1 乙酸一致，S2 甲酸甲酯与乙酸同分子式 */
r = E.adjudicateDualStructures(["CC(=O)O", "CCO"],
  [mol("CC(=O)O", "CC(=O)O", "C2H4O2"),
   mol("COC=O", "COC=O", "C2H4O2")]);
check("不一致-同组分子式互证MolScribe胜", r.structures[1] === "COC=O" &&
  /分子式/.test(r.dualCheck.items[1].reason), JSON.stringify(r.dualCheck));

/* 5. 两份都无效：保留原文进核对卡、bothInvalid 标出待重拍/改对 */
warnings.length = 0;
r = E.adjudicateDualStructures(["C(C)(C)(C)(C)C"],
  [{ smiles: "C(C)(C)(C)(C)C", valid: false, canonical: "", formula: "" }]);
check("都无效-标bothInvalid并保留原文",
  r.dualCheck.status === "both-invalid" &&
  r.dualCheck.bothInvalid.length === 1 && r.dualCheck.bothInvalid[0] === 0 &&
  r.structures[0] === "C(C)(C)(C)(C)C" && !r.dualCheck.allAgree,
  JSON.stringify(r.dualCheck));
check("都无效-记console日志", warnings.length === 1,
  JSON.stringify(warnings));

/* 6. molscribe 缺失：静默降级，与旧版一致（清洗不了的保留原文） */
r = E.adjudicateDualStructures(["CC(=O)O", "C1CC"], undefined);
check("缺失-只用DECIMER不阻塞", r.dualCheck.status === "missing" &&
  r.structures.length === 2 && r.structures[0] === "CC(=O)O" &&
  r.structures[1] === "C1CC" && !r.dualCheck.allAgree,
  JSON.stringify(r));

r = E.adjudicateDualStructures(["CC(=O)O"], null);
check("缺失-null同样降级", r.dualCheck.status === "missing" &&
  r.structures[0] === "CC(=O)O", JSON.stringify(r));

/* 7. molscribe 单项失败/超时降级：DECIMER 照常放行、无徽章 */
r = E.adjudicateDualStructures(["CC(=O)O"], [{ error: "timeout" }]);
check("失败-error项静默只用DECIMER", r.structures[0] === "CC(=O)O" &&
  r.dualCheck.checked === 0 && !r.dualCheck.allAgree &&
  r.dualCheck.items[0].outcome === "decimer-only",
  JSON.stringify(r.dualCheck));

/* 8. 一份无效另一份合法：合法者胜（双向） */
r = E.adjudicateDualStructures(["C(C)(C)(C)(C)C"],
  [mol("CC(=O)O", "CC(=O)O", "C2H4O2")]);
check("一份无效-DECIMER坏MolScribe救回", r.structures[0] === "CC(=O)O" &&
  r.dualCheck.rescued === 1 &&
  r.dualCheck.items[0].outcome === "molscribe", JSON.stringify(r.dualCheck));

r = E.adjudicateDualStructures(["CC(=O)O"],
  [{ smiles: "CC(=O)N", valid: false, canonical: "CC(N)=O", formula: "C2H5NO" }]);
check("一份无效-MolScribe被RDKit淘汰DECIMER胜",
  r.structures[0] === "CC(=O)O" &&
  r.dualCheck.items[0].outcome === "decimer", JSON.stringify(r.dualCheck));

/* 9. 核对卡文案：一致出徽章、分歧出自动裁决说明、都无效提示重拍、
      缺失静默（无徽章、仍是 DECIMER 标题） */
function reviewHTML(result) {
  return E.decimerReviewHTML({ status: "ok",
    structures: result.structures, dualCheck: result.dualCheck });
}
let html = reviewHTML(E.adjudicateDualStructures(["CC(=O)O"],
  [mol("CC(O)=O", "CC(=O)O", "C2H4O2")]));
check("核对卡-一致显示结构已双重校验",
  html.includes("结构已双重校验") && html.includes("双模型认出的结构"), html);

html = reviewHTML(E.adjudicateDualStructures(["CC(=O)O"],
  [mol("CC(=O)N", "CC(N)=O", "C2H5NO")]));
check("核对卡-分歧显示自动裁决且无双重校验徽章",
  html.includes("自动裁决") && !html.includes(">结构已双重校验<"), html);

html = reviewHTML(E.adjudicateDualStructures(["C(C)(C)(C)(C)C"],
  [{ smiles: "C(C)(C)(C)(C)C", valid: false, canonical: "", formula: "" }]));
check("核对卡-都无效提示重拍",
  html.includes("两份识别都没通过校验") && html.includes("重新拍"), html);

html = reviewHTML(E.adjudicateDualStructures(["CC(=O)O"], undefined));
check("核对卡-缺失静默无徽章",
  !html.includes("双重校验") && html.includes("DECIMER 认出的结构"), html);

/* 10. 噪声拦截（2026-12-14 烯二醇图）：冷门元素/超大碳链判无效，
   有有效结构时噪声条目直接丢弃；降级路径同样过滤 */
r = E.adjudicateDualStructures(
  ["CCC(C(=O)O)[In](CC)CC", "CC(=O)CO",
   "CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC.CC"],
  [{ error: "skipped" }, { error: "skipped" }, { error: "skipped" }]);
check("噪声-冷门元素与超大碳链被丢弃只留有效结构",
  r.structures.length === 1 && r.structures[0] === "CC(=O)CO",
  JSON.stringify(r.structures));

r = E.adjudicateDualStructures(
  ["C=C/C(=C(\\C)/O)/[Y]", "CC(=O)O"], undefined);
check("噪声-降级路径过滤冷门元素",
  r.structures.length === 1 && r.structures[0] === "CC(=O)O",
  JSON.stringify(r.structures));


/* 11. 重氮盐误认修复（2026-12-15 Sandmeyer 实测） */
r = E.adjudicateDualStructures(
  [{ smiles: "C1=CC=C(C=C1)[N+]#[Cl-]", valid: false },
   { smiles: "C1=CC=C(C=C1)Cl", valid: true, formula: "C6H5Cl" }],
  [{ smiles: "N=Nc1ccccc1.[Cl-]", valid: true,
     canonical: "N=Nc1ccccc1.[Cl-]", formula: "C6H6ClN2-" },
   { error: "skipped" }]);
check("重氮盐-DECIMER反离子三键误认修复且产物保留",
  r.structures.length === 2 &&
  /\[N\+\]#N|N#\[N\+\]/.test(r.structures[0]) &&
  r.structures[1] === "C1=CC=C(C=C1)Cl",
  JSON.stringify(r.structures));
check("重氮盐-同位素假象修复、真标记保留",
  E.cleanedDecimerSmiles("C1=CC=C(C=C1)[13N]=[13CH2]") ===
    "C1=CC=C(C=C1)[N+]#N" &&
  E.cleanedDecimerSmiles("[13C]C(=O)O") === "[13C]C(=O)O" &&
  E.cleanedDecimerSmiles("CC(=O)[18O]") === "CC(=O)[18O]",
  E.cleanedDecimerSmiles("C1=CC=C(C=C1)[13N]=[13CH2]"));

/* 12. 产物漏认合并（Sandmeyer：首轮只认重氮盐，放大重认补氯苯） */
let merged = E.mergeRecognizedStructures(
  ["C1=CC=C(C=C1)[N+]#N"],
  ["c1ccccc1[N+]#N", "C1=CC=C(C=C1)Cl"]);
check("漏认合并-补产物且同构去重保序",
  merged.length === 2 && /\[N\+\]#N/.test(merged[0]) &&
  merged[1] === "C1=CC=C(C=C1)Cl", JSON.stringify(merged));
merged = E.mergeRecognizedStructures(["CCO"], ["OCC"]);
check("漏认合并-重认无新结构不重复", merged.length === 1,
  JSON.stringify(merged));

/* 13. 真实拍照回归集（2026-12-15）：羟基同位素假象与手写噪声 */
check("同位素-乙酸羟基[3H]/[2H]假象摘掉、碳上[2H]真标记保留",
  E.cleanedDecimerSmiles("CC(=O)O[3H]") === "CC(=O)O" &&
  E.cleanedDecimerSmiles("CC(=O)O[2H]") === "CC(=O)O" &&
  /\[2H\]/.test(E.cleanedDecimerSmiles("C([2H])(C)C(=O)O")),
  E.cleanedDecimerSmiles("CC(=O)O[3H]"));
r = E.adjudicateDualStructures(
  ["CC(=O)CO",
   "CCCCCCCCCCCCCCCCCC(=O)OC." + "C".repeat(120),
   "C(=O)[C@@H](C1[C@@H]([C@@H](C([B])([B])[Si]1([B])I)[B])[B])O"],
  [{ error: "skipped" }, { error: "skipped" }, { error: "skipped" }]);
check("噪声-直链酯与多硼硅碘怪结构丢弃只留有效结构",
  r.structures.length === 1 && r.structures[0] === "CC(=O)CO",
  JSON.stringify(r.structures));

console.warn = realWarn;

/* 网上机理图批量修复(2026-12-15): 服务端嵌套 validated 形状 */
r = E.adjudicateDualStructures(
  [{ smiles: "CC(=O)O", validated: { valid: true, canonical: "CC(=O)O", formula: "C2H4O2" } }],
  [{ smiles: "CC(=O)N", validated: { valid: false } }]);
check("嵌套validated-MolScribe服务端无效淘汰",
  r.structures[0] === "CC(=O)O" && r.dualCheck.items[0].outcome === "decimer",
  JSON.stringify(r.dualCheck));
r = E.adjudicateDualStructures(["C[Si](O[SiH3])(O[SiH3])O[SiH3]"],
  [{ error: "skipped" }]);
check("多硅怪结构判噪声标bothInvalid", r.dualCheck.bothInvalid.length === 1,
  JSON.stringify(r.structures));
r = E.adjudicateDualStructures(["CC(C)(C)C(=[Os])C"], [{ error: "skipped" }]);
check("Os怪结构判噪声标bothInvalid", r.dualCheck.bothInvalid.length === 1,
  JSON.stringify(r.structures));
check("质量分-正常结构高", E.recognitionQuality(["CC(=O)O", "c1ccccc1O"]) === 20);
check("质量分-同位素重复怪元素低",
  E.recognitionQuality(["C[Si](C)C", "C[Si](C)C", "CC([2H])O"]) < 18,
  String(E.recognitionQuality(["C[Si](C)C", "C[Si](C)C", "CC([2H])O"])));

/* 2026-12-16 选优修复: 怪结构罚分扩充 */
check("质量分-硼磷怪结构扣分",
  E.recognitionQuality(["CB(=O)Cl", "CP(=O)Cl"]) <
  E.recognitionQuality(["CC(=O)Cl", "CC(=O)O"]));
check("质量分-同位素逐个扣分",
  E.recognitionQuality(["CC([2H])([2H])O"]) <
  E.recognitionQuality(["CC([2H])O"]));

/* 2026-12-19 Neal 实测 Arndt–Eistert：产物 CH2CONH2 文字标签被
   切丢、DECIMER 只认出甲基环己烷，转述交叉嫁接修复 */
var grafted = E.repairLabelStubStructures(
  "环己基甲酰氯 COCl + CH2N2 --NH3/Ag2O--> 产物 CH2CONH2",
  ["C1CCC(CC1)C(=O)Cl", "CC1CCCCC1"]);
check("文字标签嫁接-CH2CONH2头桩",
  grafted[0] === "C1CCC(CC1)C(=O)Cl" && grafted[1] === "NC(=O)CC1CCCCC1",
  JSON.stringify(grafted));
check("文字标签嫁接-CH2CONH2尾桩",
  E.repairLabelStubStructures("产物 CH2CONH2", ["C1CCCCC1C"])[0] ===
  "C1CCCCC1CC(=O)N");
check("文字标签嫁接-苯环甲基桩",
  E.repairLabelStubStructures("产物 CH2CONH2", ["Cc1ccccc1"])[0] ===
  "NC(=O)Cc1ccccc1");
check("文字标签嫁接-无标签不误修甲基环己烷",
  E.repairLabelStubStructures("甲基环己烷溴代", ["CC1CCCCC1"])[0] ===
  "CC1CCCCC1");
check("文字标签嫁接-官能团已认出不重复嫁接",
  E.repairLabelStubStructures("产物 CH2CONH2",
    ["NC(=O)CC1CCCCC1", "CC1CCCCC1"])[1] === "CC1CCCCC1");
check("文字标签嫁接-COCl已认出不嫁接",
  E.repairLabelStubStructures("起始物 COCl",
    ["C1CCC(CC1)C(=O)Cl", "CC1CCCCC1"])[1] === "CC1CCCCC1");
check("文字标签嫁接-CH2CO2Et酯产物",
  E.repairLabelStubStructures("产物 CH2CO2Et", ["CC1CCCCC1"])[0] ===
  "CCOC(=O)CC1CCCCC1");
check("文字标签嫁接-CH2COOCH3酯产物",
  E.repairLabelStubStructures("产物 CH2COOCH3", ["Cc1ccccc1"])[0] ===
  "COC(=O)Cc1ccccc1");

/* 14. 自检发现：无外部证据平局时，DECIMER 含 [SiH2]/[13C]/异常 [O+] 伪影让位给干净 MolScribe */
r = E.adjudicateDualStructures(["C[C+](C)(C)C[SiH2]"],
  [mol("C[C+](C)C", "C[C+](C)C", "C4H9+")]);
check("分歧伪影平局-DECIMER含[SiH2]让位给干净碳正离子MolScribe",
  r.structures[0] === "C[C+](C)C" && r.dualCheck.items[0].outcome === "molscribe",
  JSON.stringify(r.dualCheck));

r = E.adjudicateDualStructures(["C1=CC=C(C=C1)C[13C](=O)C"],
  [mol("Cc1ccccc1", "Cc1ccccc1", "C7H8")]);
check("分歧伪影平局-DECIMER含孤立[13C]让位给干净MolScribe",
  r.structures[0] === "Cc1ccccc1" && r.dualCheck.items[0].outcome === "molscribe",
  JSON.stringify(r.dualCheck));

/* 15. 伪影扩展与 OCR 杂原子弱证据平局裁决（2026-12-27） */
r = E.adjudicateDualStructures(["CC(=O)[CH]C"],
  [mol("CC(=O)CC", "CC(=O)CC", "C4H8O")]);
check("分歧伪影平局-非自由基题下DECIMER假碳自由基[CH]让位给闭壳MolScribe",
  r.structures[0] === "CC(=O)CC" && r.dualCheck.items[0].outcome === "molscribe",
  JSON.stringify(r.dualCheck));

r = E.adjudicateDualStructures(["CC(=O)[CH]C"],
  [mol("CC(=O)CC", "CC(=O)CC", "C4H8O")],
  { ocrText: "radical homolysis hν AIBN" });
check("分歧伪影平局-OCR明写自由基时不误罚[CH]维持DECIMER优先",
  r.dualCheck.items[0].outcome === "decimer",
  JSON.stringify(r.dualCheck));

r = E.adjudicateDualStructures(["CC(=O)O"],
  [mol("CCC(Br)C", "CCC(Br)C", "C4H9Br")],
  { ocrText: "(S)-2-Bromobutane C-Br bond cleavage" });
check("分歧OCR线索-无伪影平局下文字含Bromobutane支持含Br的MolScribe",
  r.structures[0] === "CCC(Br)C" && r.dualCheck.items[0].outcome === "molscribe",
  JSON.stringify(r.dualCheck));

console.log("\n共 " + (pass + fail) + " 例：PASS " + pass + "，FAIL " + fail);
process.exit(fail ? 1 : 0);

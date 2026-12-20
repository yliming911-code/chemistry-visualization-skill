"use strict";
/* 识图升级页面端单测（2026-12-19 Neal 批准全套）：
   缩写词典/OCR 标签嫁接、去色多视图像素、RDKit.js 校验裁决
   （假 RDKit 注入，不联网）、Arndt–Eistert 中 Cl- 不作亲核
   试剂。用法：node tests/recognition-upgrade.test.js */
const { loadEngine } = require("./engine");
const E = loadEngine();

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log("PASS " + name); }
  else { fail++; console.log("FAIL " + name + (detail ? "  " + detail : "")); }
}
const graft = (text, structures) =>
  E.repairLabelStubStructures(text, structures);

/* 1. 缩写词典展开：连接点在前 */
check("词典-Me/Et/Ph",
  E.expandAbbreviationLabel("Me") === "C" &&
  E.expandAbbreviationLabel("Et") === "CC" &&
  E.expandAbbreviationLabel("Ph") === "c1ccccc1");
check("词典-Boc/OMe/CO2Et",
  E.expandAbbreviationLabel("Boc") === "C(=O)OC(C)(C)C" &&
  E.expandAbbreviationLabel("OMe") === "OC" &&
  E.expandAbbreviationLabel("CO2Et") === "C(=O)OCC");
check("词典-CONH2/CH2CONH2/下标",
  E.expandAbbreviationLabel("CONH2") === "C(=O)N" &&
  E.expandAbbreviationLabel("CH₂CONH₂") === "CC(=O)N" &&
  E.expandAbbreviationLabel("CO₂Et") === "C(=O)OCC");
check("词典-未知标签不猜",
  E.expandAbbreviationLabel("Xyz") === "" &&
  E.expandAbbreviationLabel("") === "");

/* 2. OCR 标签嫁接补骨架（桩 = 甲基环己烷/甲苯） */
check("嫁接-Et 头桩得乙基环己烷",
  graft("产物 Et", ["CC1CCCCC1"])[0] === "CCC1CCCCC1",
  graft("产物 Et", ["CC1CCCCC1"])[0]);
check("嫁接-Et 尾桩",
  graft("产物 Et", ["C1CCCCC1C"])[0] === "C1CCCCC1CC");
check("嫁接-Ph 得联苯不多碳",
  graft("产物 Ph", ["Cc1ccccc1"])[0] === "c1ccccc1c1ccccc1",
  graft("产物 Ph", ["Cc1ccccc1"])[0]);
check("嫁接-OMe 得苯甲醚",
  graft("产物 OMe", ["Cc1ccccc1"])[0] === "COc1ccccc1",
  graft("产物 OMe", ["Cc1ccccc1"])[0]);
check("嫁接-CO2Et 得酯",
  graft("产物 CO2Et", ["CC1CCCCC1"])[0] === "CCOC(=O)C1CCCCC1",
  graft("产物 CO2Et", ["CC1CCCCC1"])[0]);
check("嫁接-Boc 得氨基甲酸酯骨架",
  graft("产物 Boc", ["CC1CCCCC1"])[0] === "CC(C)(C)OC(=O)C1CCCCC1",
  graft("产物 Boc", ["CC1CCCCC1"])[0]);
check("嫁接-NHBoc 不被 Boc 抢先",
  graft("产物 NHBoc", ["CC1CCCCC1"])[0] ===
    "CC(C)(C)OC(=O)NC1CCCCC1",
  graft("产物 NHBoc", ["CC1CCCCC1"])[0]);
check("嫁接-CONH2 尾桩",
  graft("产物 CONH2", ["C1CCCCC1C"])[0] === "C1CCCCC1C(=O)N");
check("嫁接-Me 桩本身即甲基不变乙基",
  graft("产物 Me", ["CC1CCCCC1"])[0] === "CC1CCCCC1");
check("嫁接-MeOH/Et3N 里的短标签不误认",
  graft("溶剂 MeOH、碱 Et3N", ["CC1CCCCC1"])[0] === "CC1CCCCC1");
check("嫁接-CO2Et 里的 Et 不重复嫁接",
  graft("产物 CO2Et", ["CCOC(=O)C1CCCCC1", "CC1CCCCC1"])[1] ===
    "CC1CCCCC1");
check("嫁接-已认对乙基不变丙基",
  graft("产物 Et", ["CCC1CCCCC1"])[0] === "CCC1CCCCC1" &&
  graft("产物 Et", ["C1CCCCC1CC"])[0] === "C1CCCCC1CC");
check("嫁接-无标签不误修",
  graft("甲基环己烷溴代", ["CC1CCCCC1"])[0] === "CC1CCCCC1");

/* 2b. ab96 分类扩充（2026-12-20）：词典扩充、图级嫁接
   （杂原子结构甲基桩/自由基桩/Ph 误认末端 P）、OCR 词表
   计数多桩、真甲基守卫、近失配伪影规范化 */
check("词典-CF3/t-Bu/R2/凝聚式",
  E.expandAbbreviationLabel("CF3") === "C(F)(F)F" &&
  E.expandAbbreviationLabel("t-Bu") === "C(C)(C)C" &&
  E.expandAbbreviationLabel("R2") === "C" &&
  E.expandAbbreviationLabel("CH3CH2") === "CC" &&
  E.expandAbbreviationLabel("SiMe3") === "[Si](C)(C)C");
(function () {
  const cf3 = E.repairLabelStubStructures("",
    ["CC1=CC(=C(C=C1)Cl)N", "CC1=CC(=C(C=C1)Cl)C#N"],
    [{ text: "CF3" }, { text: "CF3" }, { text: "NH2" }]);
  check("图嫁接-CF3 两结构甲基桩按 OCR 次数补全",
    cf3.every((x) => x.includes("C(F)(F)F")), cf3.join(" | "));
  const once = E.repairLabelStubStructures("",
    ["CC1=CC(=C(C=C1)Cl)N", "CC1=CC(=C(C=C1)Cl)C#N"],
    [{ text: "CF3" }]);
  check("图嫁接-CF3 只出现一次只补一个桩",
    once.filter((x) => x.includes("C(F)(F)F")).length === 1,
    once.join(" | "));
})();
check("图嫁接-CN 自由基桩得氰醇",
  graft("氰醇 CN", ["CCC(O)[O]"])[0] === "CCC(O)C#N",
  graft("氰醇 CN", ["CCC(O)[O]"])[0]);
check("图嫁接-Cl 自由基桩得氯苯",
  E.repairLabelStubStructures("", ["C1=CC=C(C=C1)[O]"],
    [{ text: "Cl" }, { text: "Cl2" }])[0] === "C1=CC=C(C=C1)Cl");
(function () {
  const ph = E.repairLabelStubStructures("产物 Ph",
    ["CC(CC(=O)P)(O)P"],
    Array.from({ length: 6 }, () => ({ text: "Ph" })));
  check("图嫁接-Ph 误认末端 P 逐个换苯环",
    !/(?<![A-Za-z])P(?![a-z])/.test(ph[0]) &&
    (ph[0].match(/c1ccccc1|c2ccccc2/g) || []).length === 2, ph[0]);
})();
check("守卫-真甲基不被 NH2/OH 标签抢嫁接",
  graft("NH2", ["CC1=CC=C(C=C1)N"])[0] === "CC1=CC=C(C=C1)N" &&
  graft("OH", ["CC1CCCCC1O"])[0] === "CC1CCCCC1O");
check("守卫-环上两甲基桩不唯一不猜",
  E.repairLabelStubStructures("", ["CC1=C(C)C=C(Cl)C=C1N"],
    [{ text: "CF3" }])[0] === "CC1=C(C)C=C(Cl)C=C1N");
check("守卫-(X=Cl,Br) 泛指 Br 不换甲苯真甲基",
  graft("HX (X=Cl, Br)", ["C1=CC=C(C=C1)C"])[0] ===
    "C1=CC=C(C=C1)C");
check("伪影-重氮共振式/[NH]/不可能同位素规范化",
  E.cleanedDecimerSmiles("C1=CC=C(C=C1)[NH+]=[N-]") ===
    "C1=CC=C(C=C1)[N+]#N" &&
  E.cleanedDecimerSmiles("C1=CC=C(C=C1)[NH]") ===
    "C1=CC=C(C=C1)N" &&
  E.cleanedDecimerSmiles("CC([76Br])C") === "CC(Br)C" &&
  E.cleanedDecimerSmiles("CC([2H])C") === "CC([2H])C");
check("分割兜底-合并落选候选过滤噪声碎片",
  JSON.stringify(E.mergeCandidateStructures(["CCO"],
    [["CC(=O)O", "C=C", "C[Si](C)(C)C", "CCO"]])) ===
    JSON.stringify(["CCO", "CC(=O)O", "C[Si](C)(C)C"]));

/* 3. 去色多视图像素：彩色变灰、暗线保持暗、白底保持白 */
(function () {
  const src = new Uint8ClampedArray([
    150, 60, 170, 255,   /* 紫色印刷 */
    30, 30, 30, 255,     /* 黑线 */
    255, 255, 255, 255,  /* 白底 */
    220, 40, 40, 255     /* 红标签 */
  ]);
  const out = E.grayscalePhotoPixels(src, 4, 1);
  const gray = [0, 1, 2, 3].every((i) =>
    out[i * 4] === out[i * 4 + 1] && out[i * 4 + 1] === out[i * 4 + 2]);
  check("去色-所有像素 r=g=b", gray, Array.from(out).join(","));
  check("去色-黑线仍暗、白底仍白、紫红变中灰",
    out[4] < 60 && out[8] > 245 && out[0] > 60 && out[0] < 160 &&
    out[12] > 60 && out[12] < 160,
    [out[0], out[4], out[8], out[12]].join(","));
})();

/* 4. RDKit.js 校验裁决：假 RDKit 注入，失败降级不改结构 */
(function () {
  const fake = {
    get_mol(smi) {
      if (smi === "BAD") return null;
      return { get_smiles: () => smi, delete() {} };
    }
  };
  const result = {
    structures: ["BAD", "CCO"],
    dualCheck: {
      snapshot: ["BAD", "CCO"],
      items: [
        { line: 0, chosen: "BAD", decimer: "BAD", molscribe: "CC(=O)O",
          outcome: "decimer", reason: "分歧无法判" },
        { line: 1, chosen: "CCO", decimer: "CCO", molscribe: "CCO",
          outcome: "agree", reason: "" }
      ]
    }
  };
  return E.validateRecognitionWithRDKitJs(result, fake).then((out) => {
    check("RDKit-所选无效另一候选有效内部换候选",
      out.structures[0] === "CC(=O)O" &&
      out.dualCheck.rdkit.swapped === 1 &&
      out.dualCheck.snapshot[0] === "CC(=O)O",
      JSON.stringify(out.structures));
    check("RDKit-有效结构不改",
      out.structures[1] === "CCO" && out.dualCheck.rdkit.checked === 2);
    const degraded = {
      structures: ["CCO"],
      dualCheck: { snapshot: ["CCO"], items: [] }
    };
    return E.validateRecognitionWithRDKitJs(degraded, null).then((out2) => {
      check("RDKit-加载失败降级原样返回",
        out2.structures[0] === "CCO" && !out2.dualCheck.rdkit);
      const verdicts = E.applyRDKitVerdicts(
        { structures: ["CCO"], dualCheck: { items: [] } },
        { CCO: { valid: false, canonical: "" } });
      check("RDKit-无替代候选只记录不删结构",
        verdicts.structures[0] === "CCO" &&
        verdicts.dualCheck.rdkit.invalid.length === 1);
    });
  });
})().then(() => {
  /* 5. Arndt–Eistert：Cl- 不得作亲核试剂攻烯酮/酰胺 */
  const ctx = E.prepareLockedContext(
    ["O=C(Cl)C1CCCCC1", "NC(=O)CC1CCCCC1"]);
  const ai = {
    title: "Arndt-Eistert",
    structure_roles: [
      { id: "S1", role: "substrate" }, { id: "S2", role: "product" }
    ],
    arrow_steps: [
      ["carbonyl_addition", "重氮甲烷碳进攻酰氯羰基", ["S1", "DIAZOMETHANE"]],
      ["tetrahedral_collapse", "塌陷排出氯离子得α-重氮酮", ["S1"]],
      ["proton_transfer", "氨夺重氮碳上的氢去质子", ["S1", "NH3"]],
      ["diazo_decomposition", "α-重氮酮放N2成酰基卡宾", ["S1"]],
      ["carbene_12_migration", "Wolff 1,2-迁移生成烯酮", ["S1"]],
      ["carbonyl_addition", "氨进攻烯酮中央碳捕获", ["S1", "NH3_2"]],
      ["proton_transfer", "α-碳接质子得酰胺", ["S1"]]
    ].map(([type, label, species]) => ({ label, step_type: type, species }))
  };
  const out = E.executeLockedAnswer(ai, ctx);
  const steps = (out.data.mechanism_diagram || {}).steps || [];
  const text = steps.map((s) =>
    (s.label || "") + " " + (s.note || s.description || "")).join("\n");
  check("Arndt-全程无 issues 且产物为增碳酰胺",
    !(out.issues || []).length &&
    (out.data.products || []).some((p) =>
      E.smilesIdentity(p.smiles) === E.smilesIdentity("NC(=O)CC1CCCCC1")),
    JSON.stringify(out.issues));
  check("Arndt-Cl-不作亲核试剂（无氯离子进攻步）",
    !/氯离子[^。]{0,8}(进攻|捕获|亲核)/.test(text) &&
    /烯酮/.test(text), text.slice(0, 400));
  check("Arndt-烯酮捕获步存在且为氨捕获",
    steps.some((s) => /烯酮/.test(s.note || "") &&
      /亲核体/.test(s.note || "") &&
      (s.left || []).some((m) => m.label === "氨")));

  console.log("\n共 " + (pass + fail) + " 例：PASS " + pass +
    "，FAIL " + fail);
  process.exit(fail ? 1 : 0);
}).catch((e) => {
  console.log("FAIL 异常：" + e.stack);
  process.exit(1);
});

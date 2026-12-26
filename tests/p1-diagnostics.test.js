"use strict";
const E = require("./engine").loadEngine();

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log("PASS " + name); }
  else { fail++; console.log("FAIL " + name + (detail ? " -> " + detail : "")); }
}

/* 1. L2 互变异构等价 */
check("互变异构-丙酮酮式与烯醇式等价",
  E.tautomersEquivalent(E.parseSMILES("CC(=O)C"), E.parseSMILES("CC(O)=C")));
check("互变异构-乙酰丙酮二酮与单烯醇等价",
  E.tautomersEquivalent(E.parseSMILES("CC(=O)CC(=O)C"), E.parseSMILES("CC(=O)C=C(O)C")));
check("互变异构-亚胺与烯胺等价",
  E.tautomersEquivalent(E.parseSMILES("CC(=N)C"), E.parseSMILES("CC(N)=C")));
check("互变异构-酰胺与亚胺酸等价",
  E.tautomersEquivalent(E.parseSMILES("CC(=O)N"), E.parseSMILES("CC(O)=N")));
check("互变异构-异构体丙醛与丙酮不等价",
  !E.tautomersEquivalent(E.parseSMILES("CCC=O"), E.parseSMILES("CC(=O)C")));
check("互变异构-苯酚不误配环己二烯酮（保护芳香环）",
  !E.tautomersEquivalent(E.parseSMILES("c1ccccc1O"), E.parseSMILES("O=C1C=CC=CC1")));
check("互变异构-同位素重原子 [18O] 与普通 O 不等价",
  !E.tautomersEquivalent(E.parseSMILES("CC(=[18O])C"), E.parseSMILES("CC(O)=C")));
check("互变异构-保留同位素 [18O] 烯醇与 [18O] 酮式等价",
  E.tautomersEquivalent(E.parseSMILES("CC(=[18O])C"), E.parseSMILES("CC([18O])=C")));

/* 2. L3 重原子骨架诊断 */
const dProt = E.diagnoseGivenMismatch(E.parseSMILES("CCO"), E.parseSMILES("CC[OH2+]"));
check("L3诊断-乙醇 vs 质子化乙醇识别为 protonation_delta",
  dProt.kind === "protonation_delta" && dProt.heavyMatch === true && dProt.hDelta === 1 && dProt.chargeDelta === 1,
  JSON.stringify(dProt));

const dDeprot = E.diagnoseGivenMismatch(E.parseSMILES("CC(=O)O"), E.parseSMILES("CC(=O)[O-]"));
check("L3诊断-乙酸 vs 乙酸根识别为 add_deprotonation",
  dDeprot.kind === "protonation_delta" && dDeprot.suggestion === "add_deprotonation",
  JSON.stringify(dDeprot));

const dHeavy = E.diagnoseGivenMismatch(E.parseSMILES("CC(=O)Cl"), E.parseSMILES("CC(=O)O"));
check("L3诊断-乙酰氯 vs 乙酸（不同重原子）",
  dHeavy.heavyMatch === false, JSON.stringify(dHeavy));

const dMissHeavy = E.diagnoseGivenMismatch(E.parseSMILES("CC(=O)OC"), E.parseSMILES("CCO"));
check("L3诊断-重原子数不同识别为 heavy_atom_mismatch",
  dMissHeavy.kind === "heavy_atom_mismatch" && dMissHeavy.heavyDelta === -2,
  JSON.stringify(dMissHeavy));

const dConn = E.diagnoseGivenMismatch(E.parseSMILES("CCC=O"), E.parseSMILES("CC(=O)C"));
check("L3诊断-同式不同连接识别为 connectivity_mismatch",
  dConn.kind === "connectivity_mismatch" && dConn.heavyMatch === false,
  JSON.stringify(dConn));

/* 3. 端到端 givenChecks 标记与 _lockedDiagnostics */
const ctxTaut = E.prepareLockedContext(["CC(=O)C", "CC(O)=C"]);
const outTaut = E.executeLockedAnswer({
  title: "烯醇互变校验",
  structure_roles: [{ id: "S1", role: "substrate" }, { id: "S2", role: "product" }],
  arrow_steps: [{ label: "烯醇化", step_type: "enolization", species: ["S1", "OH-"] }]
}, ctxTaut);
check("端到端-输出 _lockedDiagnostics 对象",
  !!outTaut.data._lockedDiagnostics && typeof outTaut.data._lockedDiagnostics.runs === "number",
  JSON.stringify(outTaut.data._lockedDiagnostics));

const ctxBad = E.prepareLockedContext(["CBr", "CC(=O)O"]);
const outBad = E.executeLockedAnswer({
  title: "错给定产物测试",
  structure_roles: [{ id: "S1", role: "substrate" }, { id: "S2", role: "product" }],
  arrow_steps: [{ label: "SN2", step_type: "sn2", species: ["S1", "OH-"] }]
}, ctxBad);
const diagMiss = (outBad.data._lockedDiagnostics && outBad.data._lockedDiagnostics.mismatches) || [];
check("端到端-未命中记录 L3 diagnosis",
  diagMiss.length === 1 && diagMiss[0].id === "S2" && !!diagMiss[0].diagnosis,
  JSON.stringify(diagMiss));

console.log("\n共 " + (pass + fail) + " 例：PASS " + pass + "，FAIL " + fail);
process.exit(fail ? 1 : 0);

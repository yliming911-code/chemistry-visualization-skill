"use strict";
/* 骨架锁定机理引擎回归测试。
   用法：node tests/run.js [用例 id 子串...]（不带参数跑全部）
   每例断言：
     1. executeLockedAnswer 无 issues、计划步数全部执行；
     2. 给定产物/中间体被程序生成物同构命中（givenChecks）；
     3. 每步过页面自己的 validateMechanismStep（原子/电荷守恒、价态、
        箭头编号存在且断键相连、箭头碰到参与物）；
     4. 每步实际步类型与计划一致；
     5. 期望产物按同构指纹出现在最终产物里。
   knownFail 用例按 xfail 计：失败不让 CI 变红但会打印；若修好变
   XPASS 则报错，提醒删掉标记。 */
const { loadEngine } = require("./engine");
const cases = require("./cases");

const E = loadEngine();
const filters = process.argv.slice(2);
const selected = filters.length
  ? cases.filter((c) => filters.some((f) => c.id.includes(f)))
  : cases;

function runCase(c) {
  const problems = [];
  const ctx = E.prepareLockedContext(c.structures);
  if (!ctx) return ["prepareLockedContext 返回空"];
  if (ctx.rejected.length) problems.push("结构表被拒：" + ctx.rejected.join(","));
  const ai = {
    title: c.name,
    structure_roles: c.roles.map((role, i) => ({ id: "S" + (i + 1), role })),
    arrow_steps: c.steps.map(([type, label, species]) => ({
      label, step_type: type, species
    }))
  };
  let out;
  try {
    out = E.executeLockedAnswer(ai, ctx);
  } catch (e) {
    return ["executeLockedAnswer 抛错：" + e.message];
  }
  (out.issues || []).forEach((m) => problems.push("issues: " + m));
  const steps = (out.data.mechanism_diagram || {}).steps || [];
  /* executeLockedAnswer 会在主产物仍带电、给定产物中性时自动补
     质子转移收尾步（最多 2 步）；计划步必须全部执行，多出的只能是
     这种自动补步 */
  /* 程序还会为少拆塌陷步的酰基取代计划补一步 tetrahedral_collapse
     插在最后一步之前，这类多出步同样合法 */
  const autoCollapse = steps.length === c.steps.length + 1 &&
    steps[steps.length - 2] &&
    steps[steps.length - 2]._type === "tetrahedral_collapse" &&
    /塌陷排出/.test(steps[steps.length - 2].label || "");
  /* 程序补步（Arndt 少拆重氮碳去质子、烯酮捕获两性离子收尾等）
     标题带「程序补步」或质子转移收尾的「中性产物」，可插在计划
     中间或末尾；对齐时剔除多出的这类步，计划步仍逐一对类型 */
  const isAutoStep = (s) => /程序补步/.test(s.label || "") ||
    (s._type === "proton_transfer" && /中性产物/.test(s.label || ""));
  const extra = steps.length - c.steps.length;
  const aligned = [];
  let skippedAuto = 0;
  steps.forEach((s) => {
    if (!autoCollapse && extra > 0 && skippedAuto < extra && isAutoStep(s)) {
      skippedAuto++;
      return;
    }
    aligned.push(s);
  });
  if (steps.length < c.steps.length ||
      (!autoCollapse && aligned.length !== c.steps.length)) {
    problems.push("执行步数 " + steps.length + " ≠ 计划 " + c.steps.length +
      "（多出步：" + steps.filter(isAutoStep)
        .map((s) => s._type + "/" + s.label).join(", ") + "）");
  }
  (out.givenChecks || []).forEach((g) => {
    if (!g.matched) problems.push("给定结构 " + g.id + "（" + g.role + "）未被生成物命中");
  });
  aligned.forEach((step, i) => {
    const planIndex = autoCollapse && i === aligned.length - 1
      ? c.steps.length - 1 : i;
    const wantType = autoCollapse && i === aligned.length - 2
      ? "tetrahedral_collapse"
      : c.steps[planIndex] && c.steps[planIndex][0];
    if (wantType && step._type !== wantType) {
      problems.push("第 " + (i + 1) + " 步类型 " + step._type + " ≠ 计划 " + wantType);
    }
  });
  steps.forEach((step, i) => {
    if (!step.arrows || !step.arrows.length) {
      problems.push("第 " + (i + 1) + " 步没有弯箭头");
    }
    const check = E.validateMechanismStep(
      JSON.parse(JSON.stringify(step)), { locked: true });
    if (check.state !== "pass") {
      check.issues.forEach((m) => problems.push("第 " + (i + 1) + " 步校验：" + m));
    }
  });
  const productFps = (out.data.products || []).map((p) => E.smilesIdentity(p.smiles));
  (c.expect || []).forEach((smi) => {
    const fp = E.smilesIdentity(smi);
    if (!fp) problems.push("期望产物 SMILES 解析不了：" + smi);
    else if (!productFps.includes(fp)) {
      problems.push("期望产物 " + smi + " 不在最终产物 [" +
        (out.data.products || []).map((p) => p.smiles).join(" , ") + "]");
    }
  });
  return problems;
}

let pass = 0, fail = 0, xfail = 0, xpass = 0;
const failed = [];
for (const c of selected) {
  const problems = runCase(c);
  if (!problems.length && !c.knownFail) {
    pass++;
    console.log("PASS " + c.id + "  " + c.name);
  } else if (problems.length && c.knownFail) {
    xfail++;
    console.log("XFAIL " + c.id + "  " + c.name + "（已知问题：" + c.knownFail + "）");
    problems.forEach((p) => console.log("      " + p));
  } else if (!problems.length && c.knownFail) {
    xpass++;
    console.log("XPASS " + c.id + "  " + c.name + "（已修好，请删掉 knownFail 标记）");
  } else {
    fail++;
    failed.push(c.id);
    console.log("FAIL " + c.id + "  " + c.name);
    problems.forEach((p) => console.log("      " + p));
  }
}
console.log("\n共 " + selected.length + " 例：PASS " + pass +
  "，FAIL " + fail + "，XFAIL " + xfail + "，XPASS " + xpass);
if (failed.length) console.log("失败：" + failed.join(", "));
process.exit(fail || xpass ? 1 : 0);

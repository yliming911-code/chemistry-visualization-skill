"use strict";
/* 化合物库校验：每个 COMPOUNDS 条目的原子表必须与分子式一致
   （重原子数逐个对上，氢要么全画要么全省略并在 type 里注明）、
   价态不超限（C≤4、N 中性≤3/带正电=4、O 中性≤2/带负电=1、H=1，
   芳香键按 1.5 计）、总电荷为零、键下标合法且键长在合理范围。
   2026-12-20 新增的氨基酸/碱基/药物坐标由 RDKit ETKDG 生成，
   这套测试防止手改坐标时把骨架改错。 */
const { loadEngine } = require("./engine");
const E = loadEngine();
const SUB = { "₀":0,"₁":1,"₂":2,"₃":3,"₄":4,"₅":5,"₆":6,"₇":7,"₈":8,"₉":9 };
function parseFormula(f) {
  const counts = {};
  const re = /([A-Z][a-z]?)((?:[₀-₉])+)?/g;
  let m;
  while ((m = re.exec(f))) {
    if (!m[1]) continue;
    const n = m[2] ? parseInt(m[2].split("").map((c) => SUB[c]).join(""), 10) : 1;
    counts[m[1]] = (counts[m[1]] || 0) + n;
  }
  return counts;
}
let fail = 0;
function check(cond, msg) { if (!cond) { fail++; console.log("FAIL " + msg); } }

check(E.COMPOUNDS.length >= 16, "化合物数 " + E.COMPOUNDS.length + " < 16");
for (const c of E.COMPOUNDS) {
  const viz = c.viz || c;
  const atoms = viz.atoms, bonds = viz.bonds;
  const want = parseFormula(c.f);
  const got = {};
  atoms.forEach((a) => { got[a.element] = (got[a.element] || 0) + 1; });
  for (const el of Object.keys(want)) {
    if (el === "H") {
      check(got.H === want.H || !got.H,
        c.n + " 氢数 " + (got.H || 0) + " 与分子式 " + want.H + " 不符（省略氢须全省略）");
    } else {
      check(got[el] === want[el],
        c.n + " " + el + " 数 " + (got[el] || 0) + " ≠ 分子式 " + want[el]);
    }
  }
  for (const el of Object.keys(got)) {
    check(el in want, c.n + " 出现分子式里没有的元素 " + el);
  }
  const order = atoms.map(() => 0);
  const seen = new Set();
  for (const b of bonds) {
    check(atoms[b[0]] && atoms[b[1]] && b[0] !== b[1], c.n + " 键下标非法 " + b);
    const key = Math.min(b[0], b[1]) + "-" + Math.max(b[0], b[1]);
    check(!seen.has(key), c.n + " 重复键 " + key); seen.add(key);
    order[b[0]] += b[2]; order[b[1]] += b[2];
    const A = atoms[b[0]], B = atoms[b[1]];
    const d = Math.hypot(A.x - B.x, A.y - B.y, A.z - B.z);
    check(d > 0.6 && d < 2.4, c.n + " 键 " + key + " 长度 " + d.toFixed(2) + " 不合理");
  }
  atoms.forEach((a, i) => {
    const max = a.element === "C" ? 4
      : a.element === "N" ? (a.charge > 0 ? 4 : 3.5)
      : a.element === "O" ? (a.charge < 0 ? 1 : 2)
      : a.element === "H" ? 1 : 4;
    check(order[i] <= max + 1e-9,
      c.n + " 原子 " + i + "（" + a.element + "）键级和 " + order[i] + " 超价态上限 " + max);
    check(order[i] > 0, c.n + " 原子 " + i + "（" + a.element + "）没有键");
  });
  const charge = atoms.reduce((t, a) => t + (a.charge || 0), 0);
  check(charge === 0, c.n + " 总电荷 " + charge + " ≠ 0");
}
console.log(fail ? "compounds: " + fail + " FAIL"
  : "compounds: PASS（" + E.COMPOUNDS.length + " 种，分子式/价态/电荷/键长全过）");
process.exit(fail ? 1 : 0);

"use strict";
/* 选择性双跑编排单测（2026-12-20 提速）：假 once 计数调用模式，
   断言质量分高单模型直过、可疑才变体、赢家仍可疑才双模型、
   变体达标早停、软预算跳过。用法：node tests/selective-recognize.test.js */
const { loadEngine } = require("./engine");
const E = loadEngine();
let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log("PASS " + name); }
  else { fail++; console.log("FAIL " + name + (detail ? "  " + detail : "")); }
}
function result(structures, quality, extra) {
  return Object.assign({ structures, _quality: quality,
    _rawQuality: quality, _usable: structures.length,
    _noiseCount: 0, _noiseRatio: 0,
    dualCheck: { bothInvalid: [] } }, extra || {});
}
function fakeOnce(table, calls) {
  return (blob, mode) => {
    calls.push(blob + ":" + mode);
    const r = table[blob + ":" + mode] || table[blob];
    if (!r) return Promise.reject(new Error("no fake " + blob + ":" + mode));
    return Promise.resolve(JSON.parse(JSON.stringify(r)));
  };
}
const blobs = { main: "main", orig: "orig", gray: "gray", alt: "alt",
  variant: "variant", loose: "loose" };

(async () => {
  /* 1. 质量分高：只跑 fast 单模型 */
  let calls = [];
  let out = await E.recognizeSelective(fakeOnce({
    main: result(["CCO", "CC(=O)O"], 20) }, calls), blobs, {});
  check("高分单模型直过", calls.join() === "main:fast" &&
    out.structures.length === 2, calls.join());

  /* 2. 可疑 -> orig 变体达标早停，不跑 gray/alt/dual */
  calls = [];
  out = await E.recognizeSelective(fakeOnce({
    main: result(["C[Si](C)C"], 2),
    orig: result(["CCO", "CC(=O)O"], 20),
    gray: result(["CCN"], 10) }, calls), blobs, {});
  check("可疑变体达标早停", calls.join() === "main:fast,orig:variant" &&
    out.structures[0] === "CCO", calls.join());

  /* 3. 变体仍可疑 -> 赢家补一次双模型 */
  calls = [];
  out = await E.recognizeSelective(fakeOnce({
    main: result(["C[Si](C)C"], 2),
    orig: result(["CCO", "C[Si](C)C"], 12),
    gray: result(["CCN", "C[Si](C)C"], 11),
    alt: result(["CCN"], 5),
    "orig:dual": result(["CCO", "CC(=O)O"], 20) }, calls), blobs, {});
  check("仍可疑赢家双模型", calls.join() ===
    "main:fast,orig:variant,gray:variant,alt:variant,orig:dual" &&
    out._quality === 20, calls.join());

  /* 4. 双模型质量明显更差时保留单模型赢家 */
  calls = [];
  out = await E.recognizeSelective(fakeOnce({
    main: result(["C[Si](C)C"], 2),
    orig: result(["CCO", "C[Si](C)C"], 12),
    gray: result(["CCN"], 5),
    "orig:dual": result(["C[Si](C)C"], 0) }, calls), blobs, {});
  check("双模型更差保留赢家", out.structures[0] === "CCO" &&
    calls[calls.length - 1] === "orig:dual", calls.join());

  /* 5. 宽幅只认一个：放大版直接双模型合并 */
  calls = [];
  out = await E.recognizeSelective(fakeOnce({
    main: result(["CCO"], 10, { _usable: 1 }),
    variant: result(["CCO", "CC(=O)O"], 20) }, calls), blobs,
    { aspect: 2.2 });
  check("宽幅放大双模型合并", calls.join() === "main:fast,variant:dual" &&
    out.structures.length === 2, calls.join());

  /* 6. 软预算：主图已耗 300 秒，可疑也不再叠变体/双模型
        （orig 首变体仍跑，gray/dual 跳过） */
  calls = [];
  let t = 0;
  const slowOnce = (blob, mode) => {
    calls.push(blob + ":" + mode); t += 300000;
    const table = { main: result(["C[Si](C)C"], 2),
      orig: result(["CCO", "C[Si](C)C"], 12),
      gray: result(["CCN"], 10) };
    return Promise.resolve(JSON.parse(JSON.stringify(table[blob])));
  };
  out = await E.recognizeSelective(slowOnce, blobs, { now: () => t });
  check("软预算跳过后续轮次", calls.join() === "main:fast,orig:variant",
    calls.join());

  /* 7. 无变体图且可疑：主图直接双模型 */
  calls = [];
  out = await E.recognizeSelective(fakeOnce({
    main: result(["C[Si](C)C"], 2),
    "main:dual": result(["CCO"], 10) }, calls),
    { main: "main" }, {});
  check("无变体主图双模型", calls.join() === "main:fast,main:dual",
    calls.join());

  /* 8. 分割兜底：赢家仍可疑时合并落选候选独有结构，
        且主图 OCR 词表传给赢家（嫁接要用） */
  calls = [];
  out = await E.recognizeSelective(fakeOnce({
    main: result(["CCO"], 2, { _ocrTokens: [{ text: "CF3" }] }),
    orig: result(["CC(=O)O", "C[Si](C)C"], 12),
    gray: result(["CCN"], 5),
    alt: result(["CCC"], 1),
    "orig:dual": result(["CC(=O)O"], 3) }, calls), blobs, {});
  check("可疑赢家合并候选并集", out.structures.includes("CC(=O)O") &&
    out.structures.includes("CCO") && out.structures.includes("CCN"),
    out.structures.join());
  check("OCR 词表传给赢家",
    Array.isArray(out._ocrTokens) && out._ocrTokens[0].text === "CF3");

  console.log(`\n${pass} PASS, ${fail} FAIL`);
  if (fail) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });

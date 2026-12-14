"use strict";
/* 拍照自动旋转校正单测。用法：node tests/rotation.test.js
   合成一张「文字行 + 下标 + 横向反应式」的灰度图，分别转
   0/90/180/270 度喂给页面同一份 detectPhotoOrientation，
   断言它给出正确的回正角度；正图必须回 0（不误转）。
   真实图验证（阿司匹林答案页/反应式裁剪/合成反应式四方向
   11/12，合成图倒置因方向证据间隔不足未转）见 2026-12-14
   后台记录，不在本文件里冒充。 */
const { loadEngine } = require("./engine");
const E = loadEngine();

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log("PASS " + name); }
  else { fail++; console.log("FAIL " + name + (detail ? "  " + detail : "")); }
}

function pattern() {
  const w = 800, h = 500, g = new Uint8Array(w * h).fill(255);
  const rect = (x, y, rw, rh) => {
    for (let yy = y; yy < y + rh; yy++)
      for (let xx = x; xx < x + rw; xx++) g[yy * w + xx] = 30;
  };
  for (let line = 0; line < 3; line++) {
    const base = 70 + line * 55;
    for (let i = 0; i < 34; i++) {
      const x = 50 + i * 20, lh = 14 + ((i * 7 + line * 3) % 10);
      rect(x, base - lh, 11, lh);
      if (i % 9 === 4) rect(x + 12, base - 2, 7, 9);
    }
  }
  for (let m = 0; m < 4; m++) {
    const x = 70 + m * 185;
    rect(x, 300, 90, 6); rect(x, 300, 6, 70);
    rect(x + 84, 300, 6, 70); rect(x, 364, 90, 6);
    rect(x + 100, 325, 34, 18); rect(x + 136, 338, 10, 12);
  }
  rect(50, 440, 700, 5);
  return { g, w, h };
}

const p = pattern();
const cases = [
  [0, 0, "正图不误转"],
  [90, 270, "顺时针横拍回正"],
  [180, 180, "倒拍回正"],
  [270, 90, "逆时针横拍回正"]
];
for (const [inputDeg, expect, name] of cases) {
  const r = E.rotateGray(p.g, p.w, p.h, inputDeg);
  const got = E.detectPhotoOrientation(r.gray, r.w, r.h);
  check(name, got === expect, "input=" + inputDeg + " expect=" + expect + " got=" + got);
}

/* 空白图没有证据，必须保持原图 */
const blank = new Uint8Array(400 * 300).fill(255);
check("空白图不转", E.detectPhotoOrientation(blank, 400, 300) === 0);

console.log(pass + " PASS, " + fail + " FAIL");
process.exit(fail ? 1 : 0);

"use strict";
/* 拍照自动裁切 + 手写抑制单测。用法：node tests/clean-photo.test.js
   合成图：印刷文字行 + 黑色结构 + 紫色印刷结构 + 蓝笔涂写 +
   底部黑色大手写。断言蓝笔被抹、紫色印刷保留、黑手写被抹且
   底部区域被裁、印刷文字保留；宽松版只抹蓝笔不裁不抹黑手写；
   深色边框图页面裁切生效。真实图验证（烯二醇整图/阿司匹林
   答案图送 Space 实测）见 2026-12-14 后台记录，不在本文件冒充。 */
const { loadEngine } = require("./engine");
const E = loadEngine();

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log("PASS " + name); }
  else { fail++; console.log("FAIL " + name + (detail ? "  " + detail : "")); }
}

function synth() {
  const w = 1200, h = 800;
  const d = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    d[i * 4] = 235; d[i * 4 + 1] = 235; d[i * 4 + 2] = 232; d[i * 4 + 3] = 255;
  }
  const rect = (x, y, rw, rh, rgb) => {
    for (let yy = y; yy < y + rh; yy++)
      for (let xx = x; xx < x + rw; xx++) {
        const i = (yy * w + xx) * 4;
        d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2];
      }
  };
  const black = [30, 30, 30], blue = [40, 80, 220], purple = [150, 60, 170];
  /* 印刷文字行：小字母 */
  for (const base of [90, 140]) {
    for (let i = 0; i < 40; i++) {
      const x = 60 + i * 26, lh = 16 + ((i * 7) % 8);
      rect(x, base - lh, 12, lh, black);
    }
  }
  /* 黑色印刷结构：键线 + 标签 */
  rect(200, 300, 160, 6, black); rect(200, 300, 6, 90, black);
  rect(354, 300, 6, 90, black); rect(200, 384, 160, 6, black);
  rect(380, 320, 34, 24, black); rect(430, 320, 34, 24, black);
  /* 紫色印刷结构（阿司匹林答案图同类，不能误抹） */
  rect(800, 290, 140, 6, purple); rect(800, 290, 6, 100, purple);
  rect(934, 290, 6, 100, purple); rect(800, 384, 140, 6, purple);
  rect(960, 320, 34, 24, purple);
  /* 蓝笔涂写：右侧大圈 + 底部字 */
  for (let t = 0; t < 360; t += 2) {
    const a = t * Math.PI / 180;
    rect(Math.round(1030 + 90 * Math.cos(a)), Math.round(330 + 110 * Math.sin(a)),
         7, 7, blue);
  }
  rect(900, 620, 200, 10, blue); rect(900, 620, 10, 90, blue);
  /* 底部黑色大手写字母（高 110、填充率居中） */
  for (const x of [120, 300, 480, 660]) {
    rect(x, 610, 16, 110, black); rect(x + 64, 610, 16, 110, black);
    rect(x, 610, 80, 16, black); rect(x, 704, 80, 16, black);
  }
  return { d, w, h };
}

function countColor(out, pred) {
  let n = 0;
  for (let i = 0; i < out.w * out.h; i++) {
    if (pred(out.data[i * 4], out.data[i * 4 + 1], out.data[i * 4 + 2])) n++;
  }
  return n;
}
const isBlue = (r, g, b) => b - r > 35 && b - g > 15 && b > 70;
const isPurple = (r, g, b) => r - g > 50 && b - g > 60;
const isDark = (r, g, b) => r < 90 && g < 90 && b < 90;

const s = synth();
const purpleBefore = countColor({ data: s.d, w: s.w, h: s.h }, isPurple);
const out = E.cleanPhotoPixels(s.d, s.w, s.h, false);
check("蓝笔被抹除", countColor(out, isBlue) < 50,
  "blue left=" + countColor(out, isBlue));
check("紫色印刷结构保留", countColor(out, isPurple) > purpleBefore * 0.7,
  "purple " + countColor(out, isPurple) + "/" + purpleBefore);
check("黑手写被抹除", out.stats.blackRemoved > 1000,
  "blackRemoved=" + out.stats.blackRemoved);
check("底部手写区域被裁", out.h < s.h * 0.85, "h=" + out.h);
check("印刷文字保留", countColor(out, isDark) > 3000,
  "dark=" + countColor(out, isDark));

const loose = E.cleanPhotoPixels(s.d, s.w, s.h, true);
check("宽松版抹蓝笔", countColor(loose, isBlue) < 50);
check("宽松版不裁不抹黑手写",
  loose.h === s.h && loose.stats.blackRemoved === 0,
  "h=" + loose.h + " black=" + loose.stats.blackRemoved);

/* 深色边框（拍屏幕）页面裁切 */
const s2 = synth();
for (let y = 0; y < s2.h; y++) for (let x = 0; x < s2.w; x++) {
  if (x < 150 || x >= s2.w - 150 || y < 60 || y >= s2.h - 60) {
    const i = (y * s2.w + x) * 4;
    s2.d[i] = 25; s2.d[i + 1] = 35; s2.d[i + 2] = 80;
  }
}
const out2 = E.cleanPhotoPixels(s2.d, s2.w, s2.h, true);
check("深色边框页面裁切", out2.stats.pageCrop && out2.w < s2.w * 0.85,
  "w=" + out2.w + " pageCrop=" + out2.stats.pageCrop);
check("页面裁切后印刷保留", countColor(out2, isDark) > 3000,
  "dark=" + countColor(out2, isDark));

/* 空白图不崩、不裁 */
const blank = new Uint8ClampedArray(400 * 300 * 4).fill(255);
const out3 = E.cleanPhotoPixels(blank, 400, 300, false);
check("空白图保持原样", out3.w === 400 && out3.h === 300);

/* 无手写可抹时不做区域裁切（2026-12-15 阿司匹林反应式：
   仅靠可疑团块证据曾裁掉产物乙酰基下半截） */
const s3 = synth();
/* 抹掉合成图里的蓝笔与底部黑手写，只留印刷内容 */
for (let i = 0; i < s3.w * s3.h; i++) {
  const y = Math.floor(i / s3.w);
  if (y > 520 || isBlue(s3.d[i * 4], s3.d[i * 4 + 1], s3.d[i * 4 + 2])) {
    s3.d[i * 4] = 235; s3.d[i * 4 + 1] = 235; s3.d[i * 4 + 2] = 232;
  }
}
const out4 = E.cleanPhotoPixels(s3.d, s3.w, s3.h, false);
check("无手写抹除证据不区域裁切",
  !out4.stats.zoneCrop && out4.h === s3.h,
  "h=" + out4.h + " zoneCrop=" + out4.stats.zoneCrop +
  " blue=" + out4.stats.blueRemoved + " black=" + out4.stats.blackRemoved);

console.log(pass + " PASS, " + fail + " FAIL");
process.exit(fail ? 1 : 0);

"use strict";
/* 从 docs/index.html 抽取内联脚本，在 Node vm + DOM 桩里加载骨架锁定
   机理引擎，供回归测试直接调用页面里同一份代码（不复制引擎逻辑，
   页面改了测试就测新版）。DOM 桩只吸收页面初始化的界面操作；
   机理引擎本身是纯计算，不依赖真实 DOM。 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const INDEX_HTML = path.join(__dirname, "..", "docs", "index.html");

function extractInlineScript(html) {
  const m = html.match(/<script>\n([\s\S]*)\n\s*<\/script>\s*<\/body>/);
  if (!m) throw new Error("docs/index.html 里找不到内联 <script>（页面结构变了？）");
  return m[1];
}

function makeElement(tag) {
  const el = {
    tagName: String(tag || "div").toUpperCase(),
    children: [], style: {}, dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    value: "", textContent: "", innerHTML: "", disabled: false, checked: false,
    width: 300, height: 200,
    appendChild(c) { this.children.push(c); return c; },
    append(...c) { this.children.push(...c); },
    prepend(c) { this.children.unshift(c); },
    insertBefore(c) { return c; },
    replaceChildren() {}, remove() {},
    addEventListener() {}, removeEventListener() {},
    setAttribute() {}, getAttribute() { return null; }, removeAttribute() {},
    querySelector() { return makeElement(); },
    querySelectorAll() { return []; },
    closest() { return null; },
    getBoundingClientRect() {
      return { width: 300, height: 200, top: 0, left: 0, right: 300, bottom: 200, x: 0, y: 0 };
    },
    getContext() {
      return new Proxy({
        canvas: el,
        measureText: () => ({ width: 10 }),
        createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }),
        getImageData: () => ({ data: new Uint8ClampedArray(4) })
      }, {
        get(t, p) { return p in t ? t[p] : (() => {}); },
        set() { return true; }
      });
    },
    focus() {}, click() {}, scrollIntoView() {},
    cloneNode() { return makeElement(tag); }
  };
  return new Proxy(el, {
    get(t, p) { return p in t ? t[p] : undefined; },
    set(t, p, v) { t[p] = v; return true; }
  });
}

function loadEngine() {
  const html = fs.readFileSync(INDEX_HTML, "utf8");
  let code = extractInlineScript(html);
  /* 把要测的引擎函数挂到 globalThis 上；页面本体一字不改 */
  code += "\n;globalThis.__engine = {" +
    "prepareLockedContext, executeLockedAnswer, executeLockedAnswerOnce," +
    "validateMechanismStep, parseSMILES, identityFingerprint, smilesIdentity," +
    "structureValenceIssue, structCounts, totalCharge, inferLockedStepType," +
    "adjudicateDualStructures, dualCandidateInfo, cleanedDecimerSmiles, repairLabelStubStructures," +
    "mergeRecognizedStructures, mergeCandidateStructures," +
    "mechanismDiagramHTML, recognitionQuality," +
    "recognizeSelective, recognitionHighQuality," +
    "decimerReviewHTML, detectPhotoOrientation, orientationScore, rotateGray," +
    "cleanPhotoPixels, grayscalePhotoPixels, colorArrowSuppressPixels, hasColorTintPixels, backgroundTintFlattenPixels, expandAbbreviationLabel," +
    "ORGANIC_COMPOUND_DICT, lookupCompoundName, resolveChemicalTerm, searchCompoundDict," +
    "FUKUYAMA_ELECTRONEGATIVITY, FUKUYAMA_PKA_TABLE, pkaFavorability," +
    "applyRDKitVerdicts, validateRecognitionWithRDKitJs, loadRDKitJs," +
    "LOCKED_STEP_TYPES, LOCKED_REAGENTS, COMPOUNDS, MECHANISMS," +
    "tautomersEquivalent, diagnoseGivenMismatch, tautomerGraphOf };";

  const storage = {
    _: {},
    getItem(k) { return k in this._ ? this._[k] : null; },
    setItem(k, v) { this._[k] = String(v); },
    removeItem(k) { delete this._[k]; }
  };
  const documentStub = {
    querySelector: () => makeElement(),
    querySelectorAll: () => [],
    createElement: (t) => makeElement(t),
    createElementNS: (ns, t) => makeElement(t),
    createTextNode: (t) => ({ textContent: t }),
    body: makeElement("body"), head: makeElement("head"),
    documentElement: makeElement("html"),
    addEventListener() {}, removeEventListener() {},
    getElementById: () => makeElement(),
    title: ""
  };
  const sandbox = {
    console,
    document: documentStub,
    localStorage: storage, sessionStorage: storage,
    navigator: { userAgent: "node", language: "zh-CN", clipboard: { writeText: async () => {} } },
    location: { href: "https://example.test/", origin: "https://example.test", pathname: "/", search: "", hash: "" },
    history: { pushState() {}, replaceState() {} },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {} }),
    requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    fetch: () => Promise.reject(new Error("tests must not use the network")),
    URL, URLSearchParams,
    Blob: class {}, FileReader: class {}, Image: class {}, Audio: class {},
    IntersectionObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    devicePixelRatio: 1, innerWidth: 1200, innerHeight: 800,
    addEventListener() {}, removeEventListener() {},
    alert() {}, confirm: () => false, prompt: () => null,
    getComputedStyle: () => new Proxy({}, { get: () => "" }),
    crypto: require("crypto").webcrypto,
    performance, TextEncoder, TextDecoder, atob, btoa, queueMicrotask
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: "docs/index.html:inline-script", timeout: 60000 });
  if (!sandbox.__engine) throw new Error("引擎没有挂上 __engine");
  return sandbox.__engine;
}

module.exports = { loadEngine, INDEX_HTML };

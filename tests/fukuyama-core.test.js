"use strict";
/* 福山透《通过练习学习有机反应机理》核心规则与初级篇（Part A）综合验证：
   1. 附录表① Pauling 电负性、表② pKa、pKeq = pKa(HA) - pKa(HB) 方向判定
   2. p.7 常见试剂/碱/配体/保护基中英简繁词典与缩写片段展开
   3. 26 道不同于 cases.js 的福山透初级篇 A001–A074 变体机理题：
      - executeLockedAnswer 无 issues、给定产物命中
      - validateMechanismStep 每步守恒/价态/箭头合法
      - mechanismDiagramHTML 渲染完整 SVG 且无 NaN / Infinity / undefined 坐标
   用法：node tests/fukuyama-core.test.js */
const { loadEngine } = require("./engine");
const E = loadEngine();

let pass = 0, fail = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) { pass++; console.log("PASS " + name); }
  else {
    fail++;
    console.log("FAIL " + name + (detail ? "  " + detail : ""));
    failures.push({ name, detail: detail || "" });
  }
}

/* ---------- 1. 电负性与 pKa 方向判定 ---------- */
const en = E.FUKUYAMA_ELECTRONEGATIVITY;
check("福山表① Pauling 电负性趋势 F > O > N > Cl > Br > C ≈ S > H > Si > Mg",
  en && en.F === 4.0 && en.O === 3.5 && en.N === 3.0 && en.Cl === 3.0 &&
  en.Br === 2.8 && en.C === 2.5 && en.S === 2.5 && en.H === 2.1 &&
  en.Si === 1.8 && en.Mg === 1.2 && en.Li === 1.0 && en.Na === 0.9 && en.K === 0.8);

const pka = E.FUKUYAMA_PKA_TABLE;
check("福山表② 关键 pKa（H2SO4/MeSO3H/H3O+/AcOH/EtNH3+/H2O/EtOH/malonate/iPr2NH/nBuH）",
  pka && pka.H2SO4 === -10 && pka.MeSO3H === -6 && pka["H3O+"] === -1.7 &&
  pka.AcOH === 4.8 && pka["EtNH3+"] === 10.6 && pka.H2O === 15.7 &&
  pka.EtOH === 16.0 && pka.RO2CCH2CO2R === 13.0 && pka.iPr2NH === 36.0 && pka.nBuH === 50.0);

const rMalonate = E.pkaFavorability("RO2CCH2CO2R", "EtOH");
check("pKeq：丙二酸二乙酯(13) + EtO-(EtOH 16) => pKeq = -3, 向右有利",
  rMalonate && rMalonate.pKeq === -3 && Math.round(rMalonate.Keq) === 1000 && rMalonate.favorable === true,
  JSON.stringify(rMalonate));

const rLda = E.pkaFavorability("iPr2NH", "nBuH");
check("pKeq：i-Pr2NH(36) + n-BuLi(n-BuH 50) => pKeq = -14, 向右有利",
  rLda && rLda.pKeq === -14 && rLda.favorable === true, JSON.stringify(rLda));

const rEsterWeak = E.pkaFavorability("CH3CO2R", "EtOH");
check("pKeq：酯 α-H(24) + EtO-(16) => pKeq = +8, 平衡偏向左侧",
  rEsterWeak && rEsterWeak.pKeq === 8 && rEsterWeak.favorable === false, JSON.stringify(rEsterWeak));

const rLg = E.pkaFavorability("MeSO3H", "H2O");
check("离去基团 pKa 差距：MeSO3H(-6) 远强于 H2O(15.7)，ΔpKa = -21.7",
  rLg && rLg.pKeq === -21.7 && rLg.favorable === true, JSON.stringify(rLg));

check("未知 pKa 键返回 null 不猜数值", E.pkaFavorability("UNKNOWN_X", "EtOH") === null);

/* ---------- 2. p.7 试剂/配体/保护基缩写 ---------- */
const newTerms = [
  "TsOH", "TfOH", "TFAA", "MsOH", "CSA", "DBU", "DABCO", "NMM", "NMO",
  "NCS", "NIS", "HMPA", "DEAD", "EDCI", "AIBN", "TBAF", "KHMDS",
  "TMSCl", "TBSCl", "TsCl", "MsCl", "TosMIC", "DPPE", "dppb", "POCl3", "PBr3", "CSI", "BH3"
];
const missingTerms = newTerms.filter((t) => !E.resolveChemicalTerm(t));
check("福山 p.7 新增 28 个试剂/配体均可查到中英简繁词条",
  missingTerms.length === 0, "missing=" + missingTerms.join(","));

check("新增取代基缩写片段：MEM/OMEM/Tr/OTr 均可展开且合法",
  ["MEM", "OMEM", "Tr", "OTr"].every((k) => {
    const frag = E.expandAbbreviationLabel(k);
    if (!frag) return false;
    try {
      const st = E.parseSMILES("C" + frag);
      return !E.structureValenceIssue(st);
    } catch (e) { return false; }
  }));

/* ---------- 3. 福山初级篇 A001–A074 新变体机理 + SVG 渲染 ---------- */
const F = (id, name, structures, roles, steps, expect) =>
  ({ id, name, structures, roles, steps, expect });

const mechCases = [
  /* A001 酯碱水解（丙酸甲酯） */
  F("A001-saponification", "A001 丙酸甲酯碱水解",
    ["CCC(=O)OC", "CCC(=O)[O-]"], ["substrate", "product"],
    [["carbonyl_addition", "氢氧根进攻酯羰基碳", ["S1", "OH"]],
     ["tetrahedral_collapse", "四面体塌陷排出甲氧基", []],
     ["proton_transfer", "质子转移生成丙酸根", ["S1"]]],
    ["CCC(=O)[O-]", "CO"]),

  /* A002 酸催化 Fischer 酯化（乙酸 + 乙醇，必须先质子化羰基氧） */
  F("A002-fischer", "A002 酸催化 Fischer 酯化（乙酸 + 乙醇）",
    ["CC(=O)O", "CCO", "CCOC(C)=O"], ["substrate", "substrate", "product"],
    [["proton_transfer", "水合氢质子化羧酸羰基氧", ["S1", "H3O"]],
     ["carbonyl_addition", "乙醇进攻质子化羰基碳", ["S1", "S2"]],
     ["proton_transfer", "质子转移到待离去羟基", ["S1"]],
     ["tetrahedral_collapse", "四面体塌陷脱水生成质子化酯", ["S1"]],
     ["proton_transfer", "水夺取质子生成乙酸乙酯", ["S1", "H2O"]]],
    ["CCOC(C)=O"]),

  /* A003 羧酸/醇 + SOCl2 */
  F("A003-socl2", "A003 1-丙醇 + SOCl2 -> 1-氯丙烷",
    ["CCCO", "CCCCl"], ["substrate", "product"],
    [["heteroatom_substitution", "醇氧进攻氯化亚砜硫原子", ["S1", "SOCL2"]],
     ["sn2", "氯离子背面进攻生成氯代烷", ["S1"]]],
    ["CCCCl"]),

  /* A004 格氏加成（环己酮 + MeMgBr） */
  F("A004-grignard", "A004 环己酮 + MeMgBr",
    ["O=C1CCCCC1", "C[Mg]Br", "CC1(O)CCCCC1"], ["substrate", "reagent", "product"],
    [["organometallic_addition", "甲基格氏试剂进攻酮羰基碳", ["S1", "S2"]],
     ["proton_transfer", "水合氢质子化醇盐生成叔醇", ["S1", "H3O"]]],
    ["CC1(O)CCCCC1"]),

  /* A008 缩酮生成（环己酮 + 甲醇） */
  F("A008-ketal", "A008 环己酮二甲缩酮生成",
    ["O=C1CCCCC1", "COC1(OC)CCCCC1"], ["substrate", "product"],
    [["proton_transfer", "水合氢质子化酮羰基氧", ["S1", "H3O"]],
     ["carbonyl_addition", "甲醇进攻质子化酮羰基碳", ["MEOH"]],
     ["proton_transfer", "水夺取质子生成半缩酮", ["H2O"]],
     ["proton_transfer", "水合氢质子化半缩酮羟基", ["H3O_2"]],
     ["tetrahedral_collapse", "四面体塌陷脱水生成氧鎓离子", []],
     ["carbonyl_addition", "第二分子甲醇进攻氧鎓碳", ["MEOH_2"]],
     ["proton_transfer", "水夺取质子生成二甲缩酮", ["H2O_2"]]],
    ["COC1(OC)CCCCC1"]),

  /* A009 分子内半缩醛 6 元环（5-羟基己醛 -> 2-羟基-6-甲基四氢吡喃） */
  F("A009-intramol-hemiacetal", "A009 5-羟基己醛酸催化关 6 元环半缩醛",
    ["CC(O)CCCC=O", "CC1CCCC(O)O1"], ["substrate", "product"],
    [["proton_transfer", "水合氢质子化醛羰基氧", ["S1", "H3O"]],
     ["carbonyl_addition", "分子内羟基氧进攻羰基碳关 6 元环", ["S1"]],
     ["proton_transfer", "水夺取氧上质子生成环状半缩醛", ["S1", "H2O"]]],
    ["CC1CCCC(O)O1"]),

  /* A012 Vilsmeier-Haack（苯甲醚甲酰化，DMF 氧先进攻 POCl3） */
  F("A012-vilsmeier-anisole", "A012 Vilsmeier-Haack：苯甲醚甲酰化",
    ["COc1ccccc1", "CN(C)C=O", "O=P(Cl)(Cl)Cl", "COc1ccc(C=O)cc1"],
    ["substrate", "reagent", "reagent", "product"],
    [["coordination", "DMF 羰基氧孤对配位三氯氧磷的磷", ["S2", "S3"]],
     ["heterolysis", "磷氯键异裂放出氯离子", ["S3"]],
     ["carbonyl_addition", "氯离子进攻活化 DMF 的碳", ["S2", "S3"]],
     ["tetrahedral_collapse", "氮孤对形成碳氮双键、氯离去生成氯亚胺盐", ["S2"]],
     ["aromatic_attack", "苯甲醚对位进攻氯亚胺盐碳生成 σ 络合物", ["S1", "S2"]],
     ["rearomatization", "水夺 σ 络合物环碳氢恢复芳香性", ["S1", "H2O"]],
     ["heterolysis", "碳氯键异裂、氮孤对形成亚胺盐", ["S1"]],
     ["carbonyl_addition", "水进攻亚胺盐碳水解", ["S1", "H2O_2"]],
     ["tetrahedral_collapse", "氧孤对形成碳氧双键、二甲胺离去", ["S1"]],
     ["proton_transfer", "水夺氧上质子得对甲氧基苯甲醛", ["S1", "H2O_3"]]],
    ["COc1ccc(C=O)cc1"]),

  /* A013 Mannich（苯乙酮 + 甲醛 + 二甲胺，写全亚胺盐形成与烯醇化中间体） */
  F("A013-mannich", "A013 Mannich：苯乙酮 + 甲醛 + 二甲胺",
    ["CC(=O)c1ccccc1", "CN(C)CCC(=O)c1ccccc1"], ["substrate", "product"],
    [["carbonyl_addition", "二甲胺进攻甲醛羰基碳", ["FORMALDEHYDE", "DIMETHYLAMINE"]],
     ["proton_transfer", "质子转移生成半缩胺醇", ["FORMALDEHYDE"]],
     ["iminium_formation", "酸促脱水生成亚胺盐", ["FORMALDEHYDE", "H3O"]],
     ["proton_transfer", "酮羰基氧质子化", ["S1", "H3O_2"]],
     ["enolization", "烯醇化生成烯醇", ["S1", "H2O"]],
     ["carbonyl_addition", "烯醇亲核加成进攻亚胺盐", ["S1"]],
     ["proton_transfer", "去质子生成 Mannich 碱", ["S1"]]],
    ["CN(C)CCC(=O)c1ccccc1"]),

  /* A020 羟醛 + E1cb 脱水（丙酮自缩合） */
  F("A020-aldol-acetone", "A020 丙酮羟醛加成",
    ["CC(C)=O", "CC(=O)CC(C)(C)O"], ["substrate", "product"],
    [["enolate_formation", "氢氧根夺 α-H 生成烯醇负离子", ["S1", "OH"]],
     ["carbonyl_addition", "烯醇负离子进攻第二分子丙酮羰基", ["S1", "S1_2"]],
     ["proton_transfer", "水提供质子生成 β-羟基酮", ["S1", "H2O"]]],
    ["CC(=O)CC(C)(C)O"]),

  /* A021 Dieckmann 6 元环关环（庚二酸二乙酯 -> 2-乙氧羰基环己酮） */
  F("A021-dieckmann-6", "A021 Dieckmann 6 元环：庚二酸二乙酯",
    ["CCOC(=O)CCCCCC(=O)OCC", "CCOC(=O)C1CCCCC1=O"], ["substrate", "product"],
    [["enolate_formation", "氢氧根夺 α-H 生成烯醇负离子", ["S1", "OH"]],
     ["carbonyl_addition", "分子内烯醇负离子进攻酯羰基关 6 元环", ["S1"]],
     ["tetrahedral_collapse", "四面体中间体塌陷排出乙氧基", ["S1"]]],
    ["CCOC(=O)C1CCCCC1=O"]),

  /* A022 Stork 烯胺烷基化（环己酮烯胺 + 溴甲烷） */
  F("A022-stork-cyclohex", "A022 Stork 烯胺烷基化：环己酮吡咯烷烯胺 + 溴甲烷",
    ["C1CCC(N2CCCC2)=CC1", "CBr", "CC1CCCCC1=O"], ["substrate", "reagent", "product"],
    [["sn2", "烯胺 β-碳亲核取代进攻溴甲烷", ["S1", "S2"]],
     ["nucleophilic_capture", "水捕获亚胺鎓碳", ["S1", "H2O"]],
     ["tetrahedral_collapse", "四面体塌陷排出吡咯烷", ["S1"]],
     ["proton_transfer", "水夺氧上质子得 2-甲基环己酮", ["S1", "H2O_2"]]],
    ["CC1CCCCC1=O"]),

  /* A028 硼氢化-氧化（1-丁烯 -> 1-丁醇，反马氏） */
  F("A028-hydroboration", "A028 1-丁烯硼氢化-氧化 -> 1-丁醇",
    ["CCC=C", "CCCCO"], ["substrate", "product"],
    [["hydroboration", "硼氢化：硼加到位阻小的末端碳", ["S1", "BH3"]],
     ["borane_oxidation", "过氧化氢氧化迁移", ["HOO"]],
     ["heteroatom_substitution", "水解烷氧基硼烷", ["H2O"]],
     ["proton_transfer", "质子转移得 1-丁醇", ["S1"]]],
    ["CCCCO"]),

  /* A029 臭氧化（环己烯 -> 己二醛，含 Criegee 重组步骤） */
  F("A029-ozonolysis", "A029 环己烯臭氧化 -> 己二醛",
    ["C1CCC=CC1", "O=CCCCCC=O"], ["substrate", "product"],
    [["ozonolysis_addition", "臭氧环加成生成初级臭氧化物", ["S1", "O3"]],
     ["ozonide_cleavage", "初级臭氧化物碎裂成羰基和羰基氧化物", ["S1"]],
     ["dipolar_cycloaddition", "1,3-偶极环加成重组二级臭氧化物", ["S1"]],
     ["ozonide_reduction", "二甲硫醚还原臭氧化物得己二醛", ["S1", "DMS"]]],
    ["O=CCCCCC=O"]),

  /* A035 Reimer-Tiemann（邻甲基苯酚 + 氯仿/OH-） */
  F("A035-reimer-tiemann", "A035 Reimer-Tiemann：邻甲基苯酚甲酰化",
    ["Cc1ccccc1O", "ClC(Cl)Cl", "[OH-]", "Cc1cccc(C=O)c1O"], ["substrate", "reagent", "reagent", "product"],
    [["proton_transfer", "氢氧根夺酚羟基氢生成酚氧负离子", ["S1", "S3"]],
     ["alpha_elimination", "氢氧根夺氯仿氢、氯离去 α-消除生成二氯卡宾", ["S2", "OH"]],
     ["aromatic_attack", "酚氧负离子芳环邻位碳进攻二氯卡宾碳生成 σ 络合物", ["S1", "S2"]],
     ["rearomatization", "碱夺 σ 络合物邻位碳氢恢复芳香性", ["S1", "OH_2"]],
     ["proton_transfer", "水质子化二氯甲基负离子生成邻二氯甲基酚", ["S1", "H2O"]],
     ["sn1_ionization", "二氯甲基碳氯键电离生成苄位碳正离子", ["S1"]],
     ["nucleophilic_capture", "氢氧根捕获苄位碳正离子生成氯代半缩醛", ["S1", "OH_3"]],
     ["proton_transfer", "氢氧根夺氯代半缩醛羟基氢", ["S1", "OH_4"]],
     ["tetrahedral_collapse", "氧负离子形成碳氧双键、氯离去生成醛", ["S1"]],
     ["proton_transfer", "水质子化酚氧负离子得产物", ["S1", "H2O_2"]]],
    ["Cc1cccc(C=O)c1O"]),

  /* A038 Birch 还原（甲苯） */
  F("A038-birch-toluene", "A038 Birch 还原：甲苯",
    ["Cc1ccccc1", "CC1=CCC=CC1"], ["substrate", "product"],
    [["single_electron_transfer", "金属钠单电子转移还原芳环", ["S1", "NA"]],
     ["proton_transfer", "乙醇质子化自由基负离子", ["S1", "ETOH"]],
     ["single_electron_transfer", "第二次单电子转移生成负离子", ["S1", "NA_2"]],
     ["proton_transfer", "乙醇质子化生成 1,4-二烯", ["S1", "ETOH_2"]]],
    ["CC1=CCC=CC1"]),

  /* A040 SNAr（邻硝基氯苯 + 甲氧负离子） */
  F("A040-snar", "A040 SNAr：邻硝基氯苯 + 甲氧负离子",
    ["Clc1ccccc1[N+](=O)[O-]", "COc1ccccc1[N+](=O)[O-]"], ["substrate", "product"],
    [["snar_addition", "甲氧负离子加成到连氯碳生成 Meisenheimer 络合物", ["S1", "MEO"]],
     ["snar_elimination", "恢复芳香性排出氯离子", []]],
    ["COc1ccccc1[N+](=O)[O-]"]),

  /* A043 Swern（乙醇 -> 乙醛） */
  F("A043-swern-ethanol", "A043 Swern 氧化：乙醇 -> 乙醛",
    ["CCO", "CC=O"], ["substrate", "product"],
    [["swern_activation", "DMSO 进攻草酰氯活化", ["DMSO", "OXALYL_CL"]],
     ["swern_fragmentation", "氯离子进攻硫", ["DMSO"]],
     ["swern_fragmentation", "草酰碎片碎裂放出 CO 和 CO2", ["OXALYL_CL"]],
     ["swern_alkoxysulfonium", "醇进攻氯锍生成烷氧基锍盐", ["S1", "DMSO"]],
     ["proton_transfer", "三乙胺夺氧上质子", ["S1", "ET3N"]],
     ["swern_ylide", "三乙胺夺锍甲基氢生成硫叶立德", ["S1", "ET3N_2"]],
     ["swern_elimination", "硫叶立德分子内夺氢消除生成乙醛", ["S1"]]],
    ["CC=O", "CSC"]),

  /* A044 高碘酸裂解邻二醇（1,2-环己二醇 -> 己二醛） */
  F("A044-periodate", "A044 高碘酸裂解：1,2-环己二醇 -> 己二醛",
    ["OC1CCCCC1O", "O=CCCCCC=O"], ["substrate", "product"],
    [["periodate_cleavage", "高碘酸根氧化断裂邻二醇生成二醛", ["S1", "PERIODATE"]]],
    ["O=CCCCCC=O"]),

  /* A045 Mitsunobu（2-丁醇 + 乙酸） */
  F("A045-mitsunobu-sbu", "A045 Mitsunobu：2-丁醇 + 乙酸",
    ["CCC(C)O", "CC(=O)O", "c1ccc(P(c2ccccc2)c2ccccc2)cc1", "CCOC(=O)N=NC(=O)OCC", "CCC(C)OC(C)=O"],
    ["substrate", "substrate", "reagent", "reagent", "product"],
    [["coordination", "三苯基膦进攻偶氮氮生成两性离子", ["S3", "S4"]],
     ["proton_transfer", "乙酸质子转移给肼负离子", ["S2", "S4"]],
     ["heteroatom_substitution", "醇氧进攻磷中心生成烷氧基磷鎓", ["S1", "S3"]],
     ["sn2", "乙酸根背面进攻连氧碳 SN2 生成酯", ["S1", "S2"]]],
    ["CCC(C)OC(C)=O"]),

  /* A047 Pinacol（1,1'-二羟基二环己基 -> 螺[5.6]十二烷-7-酮，C=O 在 7 元环上） */
  F("A047-pinacol-cyclopent", "A047 频哪醇重排：1,1'-二羟基二环己基 -> 螺环酮",
    ["OC1(CCCCC1)C2(O)CCCCC2", "O=C1CCCCCC12CCCCC2"], ["substrate", "product"],
    [["proton_transfer", "水合氢质子化羟基", ["S1", "H3O"]],
     ["heterolysis", "C-O 键异裂脱水生成碳正离子", []],
     ["rearrangement", "环碳 1,2-迁移扩环生成螺环酮", ["S1"]],
     ["proton_transfer", "水夺氧上质子得螺环酮", ["S1", "H2O"]]],
    ["O=C1CCCCCC12CCCCC2"]),

  /* A049 Ritter（苯甲腈 + 叔丁醇） */
  F("A049-ritter-phcn", "A049 Ritter：苯甲腈 + 叔丁醇",
    ["N#Cc1ccccc1", "CC(C)(C)O", "CC(C)(C)NC(=O)c1ccccc1"], ["substrate", "substrate", "product"],
    [["proton_transfer", "浓硫酸质子化醇羟基氧", ["S2", "H2SO4"]],
     ["sn1_ionization", "离去基团水离去生成碳正离子", ["S2"]],
     ["nucleophilic_capture", "腈氮捕获碳正离子", ["S1", "S2"]],
     ["carbonyl_addition", "水进攻腈鎓碳", ["S1", "H2O"]],
     ["proton_transfer", "水夺氧上质子去质子化", ["S1", "H2O_2"]],
     ["proton_transfer", "羟基氧上质子转移到氮上互变异构成酰胺", ["S1"]]],
    ["CC(C)(C)NC(=O)c1ccccc1"]),

  /* A054 Baeyer-Villiger（环戊酮 -> δ-戊内酯） */
  F("A054-bv-cyclopentanone", "A054 Baeyer-Villiger：环戊酮 -> δ-戊内酯",
    ["O=C1CCCC1", "O=C1CCCCO1"], ["substrate", "product"],
    [["criegee_formation", "Baeyer-Villiger 生成 Criegee 中间体", ["S1", "MCPBA"]],
     ["proton_transfer", "质子转移生成中性中间体", ["S1"]],
     ["bv_migration", "烷基迁移到氧扩环成内酯", []],
     ["proton_transfer", "质子转移生成 δ-戊内酯", ["S1"]]],
    ["O=C1CCCCO1"]),

  /* A055 Beckmann（环戊酮肟 -> δ-戊内酰胺） */
  F("A055-beckmann-cyclopent", "A055 Beckmann：环戊酮肟 -> δ-戊内酰胺",
    ["ON=C1CCCC1", "O=C1CCCCN1"], ["substrate", "product"],
    [["beckmann_rearrangement", "肟羟基质子化", ["S1", "H3O"]],
     ["beckmann_rearrangement", "Beckmann 迁移扩环生成腈鎓离子", ["S1"]],
     ["carbonyl_addition", "水进攻腈鎓碳", ["S1", "H3O"]],
     ["proton_transfer", "去质子生成亚胺酸", ["S1"]],
     ["proton_transfer", "亚胺酸互变异构生成酰胺", ["S1"]]],
    ["O=C1CCCCN1"]),

  /* A058 Curtius（环己基甲酰叠氮） */
  F("A058-curtius-chex", "A058 Curtius：环己基甲酰叠氮 -> 异氰酸酯",
    ["O=C(N=[N+]=[N-])C1CCCCC1", "O=C=NC1CCCCC1"], ["substrate", "product"],
    [["curtius_rearrangement", "Curtius 重排生成环己基异氰酸酯", ["S1"]]],
    ["O=C=NC1CCCCC1", "N#N"]),

  /* A062 Claisen 重排（烯丙基苯基醚 -> 邻烯丙基苯酚） */
  F("A062-aromatic-claisen", "A062 Claisen 重排：烯丙基苯基醚",
    ["C=CCOc1ccccc1", "C=CCc1ccccc1O"], ["substrate", "product"],
    [["sigmatropic_33", "Claisen [3,3] σ 键迁移", ["S1"]],
     ["proton_transfer", "酮-烯醇互变异构恢复芳香性", ["S1"]]],
    ["C=CCc1ccccc1O"]),

  /* A064 Diels-Alder（环戊二烯 + 丙烯醛） */
  F("A064-diels-alder-cp", "A064 Diels-Alder：环戊二烯 + 丙烯醛",
    ["C1=CCC=C1", "C=CC=O", "O=CC1CC2C=CC1C2"], ["substrate", "substrate", "product"],
    [["diels_alder", "Diels-Alder 环加成生成降冰片烯醛", ["S1", "S2"]]],
    ["O=CC1CC2C=CC1C2"]),

  /* A069 Wittig（环己酮 + 亚甲基三苯基膦） */
  F("A069-wittig-cyclohex", "A069 Wittig：环己酮 -> 亚甲基环己烷",
    ["O=C1CCCCC1", "C[P+](c1ccccc1)(c1ccccc1)c1ccccc1", "C=C1CCCCC1"],
    ["substrate", "reagent", "product"],
    [["proton_transfer", "氢氧根夺鏻盐甲基氢生成叶立德", ["S2", "OH"]],
     ["carbonyl_addition", "叶立德碳进攻酮羰基碳", ["S1", "S2"]],
     ["coordination", "氧配位磷关氧磷杂环丁烷", ["S2"]],
     ["wittig_collapse", "氧磷杂环丁烷塌陷成烯", ["S2"]]],
    ["C=C1CCCCC1", "O=P(c1ccccc1)(c1ccccc1)c1ccccc1"]),

  /* A070 Arbuzov（溴乙烷 + 亚磷酸三乙酯） */
  F("A070-arbuzov-et", "A070 Arbuzov：溴乙烷 + 亚磷酸三乙酯",
    ["CCBr", "CCOP(OCC)OCC", "CCOP(=O)(CC)OCC"], ["substrate", "substrate", "product"],
    [["sn2", "亚磷酸酯磷背面进攻溴乙烷 SN2 生成磷鎓盐", ["S1", "S2"]],
     ["sn2", "溴离子背面进攻乙氧基碳 SN2 脱烷基", ["S1", "S2"]]],
    ["CCOP(=O)(CC)OCC"]),

  /* A071 HWE（环己酮 + HWE 膦酸酯） */
  F("A071-hwe-cyclohex", "A071 HWE：环己酮 + 膦酸酯",
    ["O=C1CCCCC1", "CCOC(=O)C=C1CCCCC1"], ["substrate", "product"],
    [["enolate_formation", "LDA 夺膦酸酯 α-H 生成碳负离子", ["HWE", "LDA"]],
     ["carbonyl_addition", "碳负离子进攻酮羰基碳", ["S1"]],
     ["hwe_elimination", "HWE 膦酸酯消除成烯", []]],
    ["CCOC(=O)C=C1CCCCC1"])
];

for (const c of mechCases) {
  const problems = [];
  const ctx = E.prepareLockedContext(c.structures);
  if (!ctx || ctx.rejected.length) {
    check(c.id + "  " + c.name, false, "rejected=" + (ctx ? ctx.rejected.join(",") : "null"));
    continue;
  }
  const ai = {
    title: c.name,
    structure_roles: c.roles.map((role, i) => ({ id: "S" + (i + 1), role })),
    arrow_steps: c.steps.map(([type, label, species]) => ({ label, step_type: type, species }))
  };
  let out;
  try {
    out = E.executeLockedAnswer(ai, ctx);
  } catch (err) {
    check(c.id + "  " + c.name, false, "throw:" + err.message);
    continue;
  }
  (out.issues || []).forEach((m) => problems.push("issues:" + m));
  const steps = (out.data.mechanism_diagram || {}).steps || [];
  if (!steps.length) problems.push("无执行步骤");
  (out.givenChecks || []).forEach((g) => {
    if (!g.matched) problems.push("未命中给定:" + g.id);
  });
  steps.forEach((step, i) => {
    if (!step.arrows || !step.arrows.length) problems.push("第" + (i + 1) + "步无弯箭头");
    const v = E.validateMechanismStep(JSON.parse(JSON.stringify(step)), { locked: true });
    if (v.state !== "pass") v.issues.forEach((m) => problems.push("第" + (i + 1) + "步:" + m));
  });
  const productFps = (out.data.products || []).map((p) => E.smilesIdentity(p.smiles));
  (c.expect || []).forEach((smi) => {
    const fp = E.smilesIdentity(smi);
    if (!fp || !productFps.includes(fp)) {
      problems.push("缺产物:" + smi + " got=[" + (out.data.products || []).map((p) => p.smiles).join(",") + "]");
    }
  });
  /* SVG 渲染健全性检查：不得含 NaN / Infinity / undefined 坐标 */
  if (steps.length) {
    try {
      const html = E.mechanismDiagramHTML(out.data.mechanism_diagram);
      if (!html || !/<svg\b/i.test(html)) problems.push("未生成 SVG");
      else if (/\bNaN\b|\bInfinity\b|\bundefined\b/.test(html)) problems.push("SVG 坐标含非法值");
    } catch (err) {
      problems.push("SVG渲染抛错:" + err.message);
    }
  }
  check(c.id + "  " + c.name, problems.length === 0, problems.join(" | "));
}

console.log("\n共 " + (pass + fail) + " 例：PASS " + pass + "，FAIL " + fail);
if (failures.length) {
  console.log("\n失败摘要：");
  for (const f of failures) console.log("  - " + f.name + " :: " + f.detail);
}
process.exit(fail ? 1 : 0);

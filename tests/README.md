# 机理引擎回归测试

骨架锁定机理引擎（`docs/index.html` 内联脚本里的
`executeLockedAnswer` / `validateMechanismStep` 等 82 种基元步模板）
的自动回归。GitHub Actions 在页面或测试变更时自动运行
（`.github/workflows/mechanism-regression.yml`），本地也能直接跑：

```sh
node tests/run.js            # 全部用例
node tests/run.js suzuki     # 只跑 id 含 suzuki 的用例
node tests/dual-model.test.js          # 双模型裁决+标签嫁接
node tests/recognition-upgrade.test.js # 缩写词典/去色/RDKit.js裁决/Arndt Cl-
node tests/clean-photo.test.js         # 裁切+手写抑制
node tests/rotation.test.js            # 方向校正
```

不需要安装任何依赖，只用 Node 自带的 `vm` / `fs`。

## 怎么测的

`engine.js` 从 `docs/index.html` 抽出内联 `<script>`，在 Node `vm`
加 DOM 桩里加载页面里同一份引擎代码——不复制引擎逻辑，页面改了
测试就测新版。DOM 桩只吸收页面初始化的界面操作；机理引擎是纯计算。

每例（`cases.js`）模拟拍照解题时 AI 给出的计划：结构表
（S1、S2…）+ 结构角色 + 分步计划（步类型、标题、参与结构 id；
试剂 id 见页面 `LOCKED_REAGENTS`，第二分子同一试剂写 `X_2`）。
结构和弯箭头全部由程序模板生成，测试断言：

1. `executeLockedAnswer` 无 issues、计划步全部执行
   （引擎自动补的质子转移收尾步除外）；
2. 给定产物/中间体被生成物同构命中（`givenChecks`）；
3. 每步过页面自己的 `validateMechanismStep`：原子/电荷守恒、
   价态、箭头编号存在且断键相连、箭头碰到参与物；
4. 每步实际步类型与计划一致；
5. 期望产物按同构指纹出现在最终产物里。

覆盖：质子转移、烯醇负离子、SN1/SN2、E1/E2/E1cb、亲电加成、
卤鎓、水合、傅克酰基化/烷基化、硝化、溴化、磺化、SNAr、
Diels–Alder 及逆反应、Claisen 重排、电环化、[2+2]、点击化学、
螯变、硼氢化-氧化、臭氧化、mCPBA/Sharpless 环氧化、OsO4 双羟化、
环氧开环、半缩醛/内酯关环、酮咯酸式关环、缩醛、亚胺、烯胺、
格氏、NaBH4、皂化、酰基取代、羟醛、Claisen 缩合、Michael、
Wittig、HWE、Mannich、催化氢化、Lindlar、PCC、Jones、Swern、
Dess–Martin、Suzuki 两条路径、Heck、Sonogashira、烯烃复分解、
Baeyer–Villiger、Beckmann、Curtius、频哪醇、Cannizzaro、安息香、
Strecker、自由基链、Birch、α-消除、脱羧、配位、SOCl2 活化。

## knownFail（xfail）

已知引擎问题标 `knownFail` 并写明原因：该例仍运行并打印失败，
但不让 CI 变红；修好后会报 XPASS 并让 CI 变红，提醒删掉标记。
不要用它掩盖用例写错——先确认步序符合页面提示词里的固定配方。

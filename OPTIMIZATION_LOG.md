# CS2 Tactical Studio — Autonomous Optimization Log

---

## Round 1 — 真实 CS2 Demo 测试集构建与雷达/坐标/事件全量审计
- **发现的问题 / 测试发现**：
  1. 在早版本 CS2 Demo（`arsham_infernocs2_1stSept23.dem` 与 `pov.dem`）中，`bomb_planted` / `bomb_beginplant` 事件返回的 `user_X` / `user_Y` 为 `null`，仅携带 `site` 实体 ID；原先直接读取 `(0, 0)` 会将 12 次下包全部误判为 B 包点。
  2. 在 `de_nuke` 社区服录像（`nuke_real.dem`，Patch 14002）中，`bomb_planted` 事件缺失，仅存在 `bomb_beginplant`（精确带有 `site` 与世界坐标 `X/Y/Z`）及后续 `bomb_exploded` / `bomb_defused`，同时存在开赛前刀局/重置导致 `round_announce_match_start` 多次触发且出现 `winner: null, reason: null` 的无效回合。
  3. 原先渲染器使用硬编码 `round.number >= 13` 判定换边，无法兼容加时赛与跳过开局回合的录像；且缺少 `bomb_plant_start` / `bomb_defuse_start` 读条与 5s 拆弹器区分。
- **根因分析**：
  - CS2 早期版本与部分服务器配置在事件参数裁剪或赛事插件控制下，会省略冗余事件或重复触发匹配起始标记。
  - 状态推演逻辑分散在渲染器中，缺乏纯函数确定性状态机与每帧显式阵营标志位。
- **修复与重构方案**：
  - 建立 gitignored 真实测试集 `test-demos/`，覆盖 `de_dust2`、`de_mirage`、`de_nuke`、`de_train`、`de_inferno`、`de_ancient`、`de_anubis` 与 CS:GO 旧版拒收样本（`HL2DEMO`）。
  - 新增纯确定性状态引擎 `src/engine/replayState.ts`：实现 `resolveBombsite`、按帧位标 `flags & 256`（`bit 128 = CT`）与加时换边判定 `resolvePlayerSide`、可逆回滚 `computeC4StateAtTick`（含 5s/10s 拆弹与缺失 `bomb_planted` 自动晋升）、`computeActiveUtilitiesAtTick` 及 `computePlayerFlashAlpha`。
  - 升级 `tools/convert-demo.mjs` 与 `src/workers/demParser.worker.ts`：加入 `PBDEMS2` / `HL2DEMO` 魔数校验、热身与空结果回合过滤、`siteEntityCache` + 存活 T 位置回退、缺失 `bomb_planted` 自动合成、道具携带掩码 `utilMask` 提取。
- **验证证据**：
  - `node tools/verify-real-demos.mjs` 实测：`de_dust2` (451/451, 100.0%, yaw medianErr=0.47°, plants A=7/B=7)、`de_mirage` (429/429, 100.0%, yaw medianErr=0.61°, plants A=7/B=8)、`de_nuke` (481/481, 100.0%, upper=435/lower=46, yaw medianErr=0.55°, inferredPlants A=3/B=5)、`de_train` (435/435, 100.0%, upper=18/lower=417, yaw medianErr=0.51°, plants B=2)、`de_inferno` (123/123 & 449/449, 100.0%)、`de_ancient` (143/143, 100.0%)、`de_anubis` (151/151, 100.0%)、`csgo_legacy_reject.dem` (`HL2DEMO` 准确识别拒绝)。

---

## Round 2 — 真实多图轻量复盘资源生成与 2D HUD / C4 生命周期接入
- **发现的问题 / 优化点**：
  - 内置开箱体验需要覆盖真实 `de_nuke` 上下层下包拆弹与 `de_mirage` / `de_dust2` 半场换边，同时控制静态资源体积（仅保留 `.cstec.json.gz`）。
  - `TeamHud.tsx` 需要完整展示选手当前携带道具图标（烟/双闪/火/雷）。
- **修复与重构方案**：
  - 接入 `ReplayRenderer.ts` 与 `replayState.ts`、`TeamHud.tsx` 道具掩码绘制。
  - 通过 `tools/convert-demo.mjs` 从真实 Demo 抽取高光与换边回合生成高压缩资产：`public/demos/real-match.cstec.json.gz` (286.5 KB)、`nuke-real.cstec.json.gz` (404.3 KB, R5/R7/R8/R12/R13/R16)、`mirage-real.cstec.json.gz` (377.6 KB, R1/R3/R12/R13/R16)，并在 `src/App.tsx` 自动挂载到对局列表。
- **验证证据**：
  - Node 解压校验：`nuke-real.cstec.json.gz` 正确还原 `R5:B, R7:A, R8:A, R16:B` 下包、拆弹（含无钳 10s 与有钳 5s）及 R12->R13 换边；`mirage-real` 与 `real-match` 均正确编码 CT/T 5v5 换边与道具携带数据。
  - `npx.cmd tsc --noEmit` 退出码 0。

---

## Round 3 — 自定义战术沙盘效率与直观直操重构
- **发现的痛点**：
  - 原先左侧工具栏宽 `w-56` 挤压画布空间，缺少编辑/演示模式分离，缺少一键 5 人布阵、站位-落点端点微调、朝向手柄、框选/批量操作、时间轴横向拖拽微调以及完整工具快捷键。
  - MkDocs 宿主脚本 `extra.js` 在缺少 `.ml3` / `#video1` 元素页面会抛出异常。
- **修复与重构方案**：
  - Store (`useStudioStore.ts`)：新增 `stratViewMode` (`edit` | `present`)、`selectedIds` 多选、`loopPhaseId` 阶段循环、`applyFormation`、`batchDeleteSelected`、`duplicateSelected`、`commitStratSnapshot`（拖拽结束后单次入栈撤销），撤销栈上限增至 50。
  - UI 重构：`StratToolbar.tsx` 瘦身为 `54px` 图标工具轨并新增 7 图一键布阵弹窗；`TopBar.tsx` 增加「编排 / 演示」切换；`StratInspector.tsx` 支持多选批处理、阶段内联编辑与循环锁定；`StratTimeline.tsx` 支持水平拖拽调整道具触发时刻与队员关键帧并支持阶段跳转/双击循环；`Modals.tsx` 增加只读演示模式 MkDocs 嵌入片段与完整快捷键表。
  - 画布直操 (`StratAnimator.ts` + `TacticalCanvas.tsx` + `App.tsx`)：增加队员朝向手柄拖拽旋转、关键帧节点拖拽、道具/瞄点 `from`/`to` 端点微调、框选与 `Shift+点击` 批量拖拽、双击快速铺设路径点、选区悬浮微工具条、悬停/点击瞄点详情浮窗、`Space+拖拽` 平移、以及受输入控件焦距保护的完整单键快捷键（`V/W/U/A/D/P/Z/T/E/1-4/Esc/Del/Ctrl+Z/Shift+Z/Ctrl+D/0/R/M`）。
  - 宿主兼容：`mkdocsBridge.ts` 与 `cs2-tactics-embed.js` 支持 `?present=1` / `data-present="1"`；修复 `extra.js` 空选择器保护。
- **验证证据**：
  - `npx.cmd tsc --noEmit` 退出码 0（0 Error）。

---

## Round 4 — ErrorBoundary 容错兜底、自动化单元测试与资源防泄漏巡检
- **发现的问题 / 检查项**：
  - 根组件 `<App />` 尚未外包 React ErrorBoundary；大文件/损坏文件提示缺少返回恢复操作按钮；Worker 解码需确保所有失败路径（含 `onmessageerror`）都能释放内存并终止线程。
  - 核心状态机与协调器模块缺少回归单测。
- **修复与重构方案**：
  - 在 `src/main.tsx` 中用 `ErrorBoundary` 包裹 `<App />`；在 `src/App.tsx` 中添加 600MB 体积上限拦截与错误恢复关闭按钮；在 `src/utils/demoLoader.ts` 中新增 `validateDemHeader` / `validateStratDocument` 并完善 Worker `finish()` 单次清理与 `onmessageerror` 终止保护。
  - 对 `TacticalCanvas.tsx`（rAF / ResizeObserver / window keydown/keyup/blur）、`StratTimeline.tsx`（window mousemove/mouseup 卸除保护）、`mkdocsBridge.ts`（MutationObserver / message）与 `cs2-tactics-embed.js`（`navigation.instant` 重入前调用 `activeCleanup`）完成生命周期清理审计。
  - 引入 Vitest 5.1.2，编写 4 个单元测试集：`src/__tests__/coordMapper.test.ts`、`replayState.test.ts`、`stratStore.test.ts`、`errorHandling.test.ts`。
- **验证证据**：
  - `npx.cmd tsc --noEmit`：0 错误。
  - `npm.cmd run test`：4/4 测试文件、14/14 用例 100% 通过（341ms）。
  - `npm.cmd run build` & `npm.cmd run sync:mkdocs`：构建 2.20s 0 报错并同步至 `mkdocs-material/data/docs/apps/cs2-tactics`，`demos/` 仅包含 4 个 `.cstec.json.gz` 压缩文件。

---

## Round 5 — Material for MkDocs 9.6.8 实机联调、浏览器 E2E 视觉验收与细节打磨
- **发现的问题 / 验收发现**：
  1. 在 `StratTimeline.tsx` / `StratInspector.tsx` 新增第 4 阶段时，起止区间默认跨度（`0s–33s`）会与前 3 个阶段重叠；同时横向拖拽道具条时 `u.label` 中的 `@ Xs` 前缀未同步刷新。
  2. 浏览器焦点在画布或特定按键映射下，`Ctrl+Shift+Z` 重做需同时匹配 `e.code === 'KeyZ'`。
  3. 嵌入 `/cs2/tactics/` 工作台切换进入「战术板」编排模式时，桌面端可自动展开 `54px` 左侧工具栏以减少二次点击。
- **修复与重构方案**：
  - 修复新增阶段顺延排期（接续上一阶段 `end` 并自动跳转播放头）与道具 `label` 时间戳同步（`StratTimeline.tsx`、`StratInspector.tsx`）。
  - 为 `Ctrl+Shift+Z` / `Ctrl+Y` / `Ctrl+D` 补充 `e.code` 判定（`App.tsx`）。
  - 优化 `TopBar.tsx` 桌面端点击进入「战术板」自动展开工具栏，并收紧 `TacticalCanvas.tsx` 阶段解说浮卡尺寸。
- **验证证据**：
  - 最终构建与单测验证：`npx.cmd tsc --noEmit` 0 错误；`npm.cmd run test` 4/4 测试文件、14/14 用例 100% 通过（422ms）；`npm.cmd run build` 2.68s 成功；`npm.cmd run sync:mkdocs` 同步成功；`mkdocs build`（Material for MkDocs 9.6.8）0 报错构建成功。
  - 真实浏览器端到端验收（`http://127.0.0.1:8000/`）：
    - **Demo 复盘实测**：`dust2-real-match`（R1 下包拆弹、R13 换边比分 `3:10` 与倒拖回滚）、`nuke-real-match`（上下层 `双层并排` / `叠层透视` / `仅上层` / `仅下层` 切换与 R5/R7 实测）、`mirage-real-match`（`2x` 倍速与切回合）全部通过，全程本地控制台 0 报错、PageError 0 异常、本地网络 0 404/500。
    - **战术沙盘 E2E**：一键 `T 默认开局` 布阵 -> 新增阶段 4 (`28s–34s` 无重叠) -> 1-drag 烟/闪投掷 -> 时间轴横向拖拽调时 (`19.4s`) -> 创建并编辑道具瞄点卡与悬停/点击详情浮窗 -> 拖拽队员 + 悬浮微工具条 -> `Ctrl+Z` 撤销 & `Ctrl+Shift+Z` 键盘重做 -> 切换「演示」模式播放 -> 导出分享链接加载无损还原。
    - **MkDocs 9.6.8 实机集成**：开启 `navigation.instant` 在 `/cs2/tactics/` <-> `/cs2/mirage/` <-> `/cs2/dust2/` 间切换无重复 iframe 与监听器残留；实时响应 `slate` 夜间 / `default` 日间主题同步；`1440×900` 与 `1366×768` 下 0 双滚动条、0 按钮换行溢出；测试结束后已将 `mkdocs.yml` 的 `navigation.instant` 注释还原至初始配置并关闭后台服务。

---

## 最终验收终止条件核对清单
- [x] 条件 1：多图真实 `.dem`（含多层地图 `de_nuke` 与 `de_train`，以及 `de_dust2` / `de_mirage` / `de_inferno` / `de_ancient` / `de_anubis`）全部解析、播放、倍速、跳转、倒拖回滚无异常，且旧版 CS:GO `HL2DEMO` 与畸形输入显式拒绝并可恢复。
- [x] 条件 2：雷达坐标对齐 100.0%、A/B 包点判定、C4 生命周期（40s 倒计时与 5s/10s 拆弹）、道具持续清除与换边逻辑经真实脚本审计与多张实际截图复核准确无误。
- [x] 条件 3：战术沙盘完成极简画布优先布局、编排/演示分流、站位-落点直拖与端点微调、朝向手柄、框选批处理、1 键 5 人开局布阵、分阶段可拖拽时间轴、全套防误触快捷键、多步撤销重做及无损 JSON/Hash 导入导出。
- [x] 条件 4：在 Material for MkDocs 9.6.8 实机环境完成 `navigation.instant`、明暗主题实时同步、全屏嵌入及双分辨率响应式验收。
- [x] 条件 5：`tsc --noEmit`、`vitest run`（14/14）、`vite build`、`mkdocs build` 全部通过，浏览器本地控制台与网络 0 异常。

---

## Round 6 — 9 图完整扩容（Overpass / 垂直双层 Vertigo）、队徽素材接入与真实 `.dem` 数据扩充
- **发现的问题 / 迭代目标**：
  1. 原图池为 7 张图，缺少 `de_overpass` 与垂直多层结构代表图 `de_vertigo`；且需获取真实多回合 `.dem` 生成高压缩 `.cstec.json.gz` 资产以丰富内置复盘库（`Vertigo`、`Train`、`Ancient`、`Anubis`、`Inferno`）。
  2. 原 `de_nuke` / `de_train` 的单层包点判定假设（`upper=A, lower=B`）不适用于 **Vertigo（A 与 B 包点均位于上层 `Z >= 11700`）**；`de_inferno` 官方雷达 PNG 存在 `pngjs` 同步流校验兼容性问题导致全量审计脚本中途报错。
- **修复与重构方案**：
  - 资产与地图元信息：`tools/fetch-maps.mjs` 升级至 `curl.exe -4` 多 CDN 回退并下载全部 9 张图雷达、`de_overpass`/`de_vertigo`/`de_vertigo_lower`、以及 9 张官方战徽图标 `public/maps/icons/*.png`；`tools/build-vector-maps.mjs` 生成 `de_overpass`、`de_vertigo`、`de_vertigo_lower` 建筑CAD矢量雷达。
  - 更新 `src/types/map.ts`、`src/data/maps.ts`、`src/data/formations.ts`，补全 `de_overpass` 与 `de_vertigo` 坐标标定、上下层 Z 阈值（`lowerMaxZ: 11700`）、双向包点中心、双语地名及 18 套（9 图 × T/CT）5 人默认开局预设。
  - 修复 `src/engine/replayState.ts`、`tools/convert-demo.mjs` 与 `tools/verify-real-demos.mjs` 中的 `resolveBombsite`/`resolveSite`，改为仅在 `floorSites.length === 1` 时直接归属，否则继续按雷达空间距离判定，确保 `de_vertigo` 双上层包点 100% 准确；同时为 `verify-real-demos.mjs` 补充 `_vector.png` 回退读取。
  - 通过 `tools/convert-demo.mjs` 生成并挂载 8 局真实压缩复盘资产至 `public/demos/*.cstec.json.gz`（含 `vertigo-real`、`train-real`、`inferno-real`、`ancient-real`、`anubis-pro` 等）。
- **验证证据**：
  - `node tools/verify-real-demos.mjs` 全部 9 张地图通过：新增 `de_vertigo` (195/195, 100.0%, Z split 11700 `upper=138/lower=57`, yaw `0.50 deg`, plants A=4 `minSiteMargin=580.4px`)、`de_overpass` (71/71, 100.0%, yaw `0.46 deg`)、`de_inferno` (`arsham` 123/123 & `pov` 449/449, 100.0%)、`de_ancient` (143/143, 100.0%)、`de_anubis` (151/151, 100.0%)。

---

## Round 7 — Skybox / HLTV 赛事级复盘分析与测量引擎
- **发现的问题 / 优化点**：
  - 复盘器缺少实时转播级全局 HUD（存活圆点/C4倒计时/5s与10s强拆可行性）、全场比赛统计与经济波次抽屉、可点击定位的 Killfeed、多维度热力图以及地图 2D 跑图测距尺。
- **修复与重构方案**：
  - 新增纯计算模块 `src/engine/tacticalMath.ts`（`computeTacticalMeasurement` 计算直线像素/距离与以跑刀 250 u/s 估算的转点秒数、`classifyRoundBuy` 手枪/ECO/强起/全起经济分级、`evaluateCatmullRom2D`）与 `src/engine/matchAnalytics.ts`（全队 K/D/A/ADR/HS%/FK/FA/Util）。
  - 新增 `src/components/ReplayBroadcastHud.tsx`（CT/T 存活圆点、回合时钟/40s 雷倒计时与 5s/10s 拆弹可行性徽标、第一视角跟随退出胶囊）、`src/components/MatchStatsDrawer.tsx`（选手赛后面板 + 可点击回合经济分布快速跳转）、以及可点击回跳至击杀前 2s 并区分穿烟标记的 `src/components/Killfeed.tsx`。
  - 扩展 `src/engine/ReplayRenderer.ts` 支持 `heatmapMode` 三态切换（`off` / `kills` / `positions` / `utility`）与 `drawRulerOverlay` 地图标尺叠加层。

---

## Round 8 — 30+ 职业道具库 SVG 瞄点图、Catmull-Rom 平滑轨迹与 6 套动画战术
- **发现的问题 / 优化点**：
  - 战术沙盘需要开箱即用的多图经典职业执行模板与可检索的标准投掷瞄点卡；走位路线需要平滑曲线切换、便捷右键上下文菜单及本地草稿持久化。
- **修复与重构方案**：
  - 新增 `src/utils/aimCardSvg.ts` 生成程序化 SVG 投掷瞄点参考图卡，并在 `src/data/proLineups.ts` 内置覆盖 9 张地图共 30+ 条验证道具点位（含瞄点图卡与投掷类型标签）。
  - 在 `mirageAExec.ts` 与 `infernoBExec.ts` 之外新增 4 套 5 人分阶段协同动画模板：`dust2FastBExec.ts`、`nukeOutsideSecretSplit.ts`、`ancientAExec.ts`、`overpassBExec.ts`（共 6 套）。
  - 升级 `src/engine/StratAnimator.ts`（Catmull-Rom 平滑插值与切线朝向插值）与 `src/store/useStudioStore.ts`（`localStorage` 自动持久化与安全 SSR `typeof window` 守卫、`+ 新建` / `删除自定义战术` / `insertProLineup`），并在 `TacticalCanvas.tsx` 新增右侧上下文菜单、`StratInspector.tsx` 新增内联重命名与平滑路径开关、`StratToolbar.tsx` 新增道具库面板与 `G` 键测距尺。

---

## Round 9 — Material for MkDocs 9.6.8 多图战术专栏扩容与自动化测试加固
- **修复与重构方案**：
  - 更新 `mkdocs-material/data/docs/cs2/dust2.md`（嵌入 Dust2 R1 复盘 + `dust2-b-rush-exec` 演示）、`mirage.md`（支持 `data-present="1"` 演示模式）、新增 `nuke.md`（多层外场秘道夹B教学）与 `inferno.md`（香蕉道控图与 B 区爆弹），并更新 `mkdocs-material/data/mkdocs.yml` 导航与 `overrides/tactics.html` 的 `__cs2TacticsWorkbenchCleanup` 清理钩子。
  - 将 Vitest 测试集扩充至 7 个测试文件共 21 条自动化用例（覆盖 `coordMapper`、`replayState`、`errorHandling`、`tacticalMath`、`matchAnalytics`、`stratStore` 与全部 8 份压缩 `.cstec.json.gz` + 6 套战术 + 9 图开局布阵 + 30+ 道具库完整度校验 `fixturesIntegrity.test.ts`）。
- **验证证据**：
  - `npx.cmd tsc --noEmit`：0 错误；`npm.cmd run test`：7/7 测试文件、21/21 用例 100% 通过（520ms）；`npm.cmd run build`：2.08s 构建成功；`npm.cmd run sync:mkdocs` 同步成功（`demos/` 仅含 8 个 `.cstec.json.gz`）；`mkdocs build` 0 报错（0.42s）。

---

## Round 10 — 浏览器实机多分辨率 Visual QA、TopBar 窄屏溢出修复与最终验收
- **发现的问题 / 实机检查发现**：
  1. 在 `1366×768` 工作台（`/cs2/tactics/`，iframe 宽 `1318px`）与文章内嵌窄栏（`/cs2/nuke/`，iframe 宽 `839px`）下，实机截图检查发现 `TopBar.tsx` 的按钮文字标签在 `xl`/`md` 断点提前展开，导致顶部栏出现横向滚动条并裁切最右侧「切换右侧面板」等按钮（`11px`–`85px` 溢出）。
  2. 核对全部 8 份静态 `.cstec.json.gz` 资产网络加载与多视口交互表现。
- **修复与重构方案**：
  - 优化 `src/components/TopBar.tsx` 响应式断点策略：将文字标签收敛至 `2xl:`（`>= 1536px`）或超短 `lg:` 缩写（`导入`、`导出`），并紧凑化下拉选择器最大宽度，确保 `839px` 窄嵌视图与 `1366×768` 笔记本屏幕下所有功能键单排居中对齐且无溢出。
- **验证证据**：
  - 浏览器 E2E 与截图复核（`http://127.0.0.1:8000/`）：
    - **独立工作室 (`/apps/cs2-tactics/`, `1440×900` & `1920×1080`)**：8 份 `.cstec.json.gz` 真实录像全部 HTTP 200 加载；`vertigo-real-match` 双层雷达 + `<ReplayBroadcastHud />` + `<MatchStatsDrawer />` 跳转 + `<Killfeed />` 点击回跳（前 2s）+ `POV` 跟随退出胶囊、极简矢量底图切换（`V`）、三态热力图循环（`kills -> positions -> utility`）、2D 转点测距尺拖拽（`G`，输出距离与持刀/步枪跑位耗时）全部实测通过；战术板 `+ 新建`、切换 `Overpass`、插入职业道具库生成 SVG 瞄点图卡与大图 Lightbox、画布右键上下文菜单、`dust2-b-rush-exec` 动画与 `1920×1080` 演示模式全部通过。
    - **Material for MkDocs 9.6.8 实机集成**：开启 `navigation.instant` 在 `/cs2/tactics/`、`/cs2/dust2/`、`/cs2/mirage/`、`/cs2/nuke/`、`/cs2/inferno/` 间无刷新切换无重复实例与控制台错误；明暗主题切换（`slate` <-> `default`）同步至内嵌画布；`TopBar.tsx` 修复后于 `1366×768` 重测 `/cs2/tactics/`（`rightPanelBtnRight=1335.5 <= 1342`）与 `/cs2/nuke/` 双内嵌视窗（`rightPanelBtnRight=849.5 <= 856`），截图复核 0 横向滚动条、0 按钮裁切、本地控制台 0 Error、本地网络 0 `>= 400` 响应。
  - 收尾清理与全量复测：已恢复 `mkdocs-material/data/mkdocs.yml` 第 39 行 `# - navigation.instant` 注释并终止后台 `mkdocs serve` 进程；`npx.cmd tsc --noEmit` 0 错误、`npm.cmd run test`（7/7 文件、21/21 用例 431ms 通过）、`npm.cmd run build`（2.02s）、`npm.cmd run sync:mkdocs`、`mkdocs.exe build`（0.39s）全部通过。

---

## 最终验收终止条件核对清单
- [x] 条件 1：9 图真实 `.dem` 资产与 8 份内置压缩复盘（含多层地图 `de_nuke` / `de_train` / `de_vertigo`，以及 `de_dust2` / `de_mirage` / `de_inferno` / `de_ancient` / `de_anubis`，并覆盖 `de_overpass` 实机脚本审计）全部解析、播放、倍速、跳转、倒拖回滚无异常，且旧版 CS:GO `HL2DEMO` 显式拒绝。
- [x] 条件 2：全 9 图 `verify-real-demos.mjs` 实测 `inBounds = 100.0%` 与 `onRadarGeo = 100.0%`、Z 轴分层、A/B 包点归属（含 `de_vertigo` 双上层包点）、C4 生命周期、道具生命周期与换边逻辑经脚本与实机截图复核准确无误。
- [x] 条件 3：战术沙盘完成极简画布优先布局、编排/演示分流、站位-落点直拖与端点微调、Catmull-Rom 平滑轨迹、30+ 职业道具库与程序化 SVG 瞄点卡、6 套 5 人协同动画模板、右键上下文菜单、1 键 9 图布阵、可拖拽分阶段时间轴、`localStorage` 持久化及多步撤销/重做。
- [x] 条件 4：在 Material for MkDocs 9.6.8 实机环境完成 `navigation.instant`、明暗主题实时同步、全屏嵌入及 `1920×1080` / `1440×900` / `1366×768` / 839px 窄栏嵌入式布局验收。
- [x] 条件 5：`tsc --noEmit`、`vitest run`（21/21）、`vite build`、`mkdocs build` 全部通过，浏览器本地控制台与网络 0 异常。

---

## Round 11 — Inferno 全图修复、全 9 图包点标定、A* 走廊寻路引擎、悬浮工具提示与 MkDocs CS2 章节导航重构
- **发现的问题 / 用户反馈痛点**：
  1. `de_inferno_radar.png` 下载文件仅 32,768 字节截断（缺少 `IEND`），导致炼狱小镇下半张地图（香蕉道中段至 T 家 / A 二楼）缺失。
  2. 极简矢量模式下全 9 图包点矩形边界/文字及部分点位坐标存在偏移，且 `de_train.sites` 误设楼层触发下包判定将 `train_real.dem` 错判为 `A=0, B=2`。
  3. 战术板原直线 / Catmull-Rom 路径算法会“穿墙飘移”；工具栏鼠标悬停缺少即刻功能与快捷键说明浮窗；缺少 `Vertigo` 内置战术模板与充足全图道具点位库。
  4. 点击 MkDocs 顶栏 `CS2` 标签直接跳转隐藏侧边栏的 `/cs2/tactics/`，无法自由浏览或切换各个地图战术章节；`Vertigo`/`Nuke` 双层并排 Split 模式下跨楼层路线存在横穿左右面板空白分隔带的斜线；独立访问缺 favicon 引起控制台 404，主页 `#box1` 定时器在 `navigation.instant` 下空指针报错。
- **修复与重构方案**：
  - **地图资产与包点精度**：在 `tools/fetch-maps.mjs` 接入 `pngjs` 强制校验 `IEND` 尾块与 `PNG.sync.read()` 完整分辨率，重新抓取并验证全套 33 个 `public/maps/` PNG（`de_inferno_radar.png` 恢复为完整 `109,883B` `1024×1024`）；在 `src/types/map.ts`、`src/data/maps.ts`、`src/data/formations.ts` 精确标定全 9 图 A/B 包点中心与包围框 `box`，并移除 `de_train.sites` 误标 `floor` 修正为 `A=2, B=0 (minSiteMargin=181.4px)`；升级 `tools/build-vector-maps.mjs` 与 `src/engine/ReplayRenderer.ts` 绘制高对比度 L 型角标包点围栏。
  - **A* 真实走廊寻路与双层楼梯传送**：新增 `tools/build-nav-grids.mjs` 离线提取全 12 张雷达图/楼层 `160×160` 可行域 NavGrid 位图（`src/data/navGrids.ts`）与 `src/engine/mapPathfinder.ts`（8 方向中心线偏好 A*、`2.0px` 雷达 LOS 拉直、防穿墙倒角与等弧长匀速前瞻朝向）；更新 `src/engine/StratAnimator.ts` 渲染真实走廊折弯轨迹，并在双层 Split 视图下自动将跨楼层路线断点改为 `↑`/`↓` 楼梯传送标记；在 `TacticalCanvas.tsx` 与 `StratInspector.tsx` 接入 `W` 工具实时走廊距离/耗时预览、时间校准、`+ T`/`+ CT` 队员增删及 `+2s 架枪`；补齐第 7 套 `vertigo-a-ramp-exec` 与 36+ 条职业道具卡（9 图全覆盖）。
  - **工具悬停提示与 MkDocs 导航重构**：新增 `src/components/TacticalTooltip.tsx` 挂载于 `StratToolbar.tsx`、`TopBar.tsx`、`StratTimeline.tsx`、`ReplayTimeline.tsx`；新增 `mkdocs-material/data/docs/cs2/index.md` 并设为 `mkdocs.yml` `CS2:` 导航首项（保留左侧栏与章节目录），并在 `overrides/tactics.html` 新增明暗自适应 `34px` `#cs2-workbench-nav` 章节切换条与「沉浸全屏」开关；补充 `index.html` SVG favicon 与 `mkdocs-material/data/docs/index.md` `#box1` 空值防护。
- **验证证据**：
  - `npx.cmd tsc --noEmit`：0 错误。
  - `npm.cmd run test`：8/8 测试文件、26/26 用例 100% 通过（1.01s，新增 `mapPathfinder.test.ts` 与全 33 张 PNG 解码完整性检验）。
  - `npm.cmd run build` & `npm.cmd run sync:mkdocs` & `mkdocs.exe build`：全部 0 报错通过（2.01s / 0.39s），并已恢复 `mkdocs.yml` 第 39 行 `# - navigation.instant`。
  - `node tools\e2e-verify.mjs`（实机无头 Chromium + 人工逐张审阅 11 张截图）：验证 `de_inferno` 完整 `1024×1024` 渲染、9 图矢量包点精准对齐、Tooltips（含快捷键 `1` / `M` 等）、Dust2 B 洞真走廊走位、Vertigo 双层并排楼梯传送、`W` 工具寻路预览、`CS2` 顶栏侧边栏与 `#cs2-workbench-nav` 切换及 `1366×768` 零溢出（`Errors summary -> console:0, page:0, http:0`）。

---

## Round 12 — CS2 官方 SVG 图标体系、真实投掷物反弹轨迹、CS2 物理特性（炸烟/火焰蔓延/烟灭火）、混烟与双侧观战面板全面升级
- **发现的问题 / 用户反馈痛点**：
  1. 真实 Demo 投掷物受限于旧版 `grenade_entity_id` 合并与口袋道具混入，跨回合 ID 复用导致大量手雷/燃烧瓶飞行轨迹退化；烟雾缺少地形遮挡约束与“HE 炸烟开孔”、燃烧瓶/燃烧弹缺少 NavGrid 贴墙渐进蔓延及“烟灭火”物理还原。
  2. 雷达选手状态细节不足：缺少“混烟”透视标示、持枪真实 CS2 轮廓图标、蹲伏/静步/受伤/灼烧等高密度战术信息。
  3. 双侧面板（CT / T HUD）与击杀提示图标偏简陋，缺少 CS2 原生枪械/防弹衣/拆弹器/投掷物/击杀方式 SVG、主武+当前手持双态展示与全队道具剩余/总经济统计条。
- **修复与重构方案**：
  - **官方 CS2 全套 SVG 图标库**：新增 [fetch-cs2-icons.mjs](tools/fetch-cs2-icons.mjs) 与自动生成的 [cs2IconMeta.ts](src/data/cs2IconMeta.ts)，拉取并校验 **58 枚** Valve CS2 Panorama 官方单色矢量 SVG（52 枚枪械/匕首/防弹衣/C4/拆弹器/道具 + 6 枚击杀特征图标）至 `public/icons/cs2/`；全面升级 [CsIcons.tsx](src/components/icons/CsIcons.tsx)（CSS `mask-image` 等比着色的 `<Cs2Icon />` 及全部别名解析）、[MapAssetCache.ts](src/engine/MapAssetCache.ts) 与 Canvas 离屏着色缓存。
  - **真实弹道采样与 6 局实战录像全量重转**：扩展 [replay.ts](src/types/replay.ts) 元组支持 `primaryWeapon`、`equipValue`、`ducking/walking` 与 `bounces`/`extinguishedTick`；重构 [convert-demo.mjs](tools/convert-demo.mjs) 为基于连续 `Projectile` 飞行分段与方向突变（`>22°`）自动提取墙面反弹点 `bounces`，区分 CT 燃烧弹（`incendiary`, `5.5s`）与 T 燃烧瓶（`molotov`, `7.0s`），并增加从 `parseTicks` 兜底注册选手逻辑（同步修复了 `train_real.dem` `parsePlayerInfo()` 为空导致帧内选手缺失的隐患）。重转全套 6 份真实录像 `.cstec.json.gz`（Dust2 `48/48`、Mirage `54/54`、Nuke `76/76`、Train `52/52`、Vertigo `17/17`、Inferno `11/19` 均具真实轨迹），并同步更新 [demParser.worker.ts](src/workers/demParser.worker.ts) 与 [mirageShowcase.ts](src/data/demos/mirageShowcase.ts)（增加反弹弹道、CT 炸烟 HE 与 T 烟灭火场景）。
  - **CS2 道具物理内核与雷达人物状态**：新增纯确定性引擎 [utilityPhysics.ts](src/engine/utilityPhysics.ts)（支持时间轴任意快进/回退零残留）并与 [replayState.ts](src/engine/replayState.ts)、[ReplayRenderer.ts](src/engine/ReplayRenderer.ts)、[StratAnimator.ts](src/engine/StratAnimator.ts) 联调：
    - **炸烟物理（`computeSmokeBreakState`）**：HE 引爆后 `0.14s` 炸开孔洞、`0.95s` 维持通透、`1.85s` 体积烟回填，通过离屏 Canvas `destination-out` 抠空烟云并叠加强烈冲击波环与透明化中央计时器；
    - **NavGrid 贴墙传播与烟灭火（`getVolumetricSmokeLobes` / `getFireSpreadLobes` / `computeFireExtinguishBySmoke`）**：基于 `160×160` 可行域 BFS 向外渐进点燃走廊/拐角火斑而不穿墙，遭遇烟雾时触发 `1.05s` 白色蒸汽消散效果；
    - **人物状态打磨**：实时判定 `inSmoke`（混烟状态：缩短雾化 FOV + 虚线烟雾光环 +「烟」角标，HE 炸开处自动解除混烟）、`inFire` 灼烧环、`recentlyHurt` 受击红圈、`ducking/walking` 姿态环，以及选手名牌旁紧邻绘制离屏着色官方 CS2 持枪矢量轮廓。
  - **赛事级双侧面板与 Killfeed**：重构 [TeamHud.tsx](src/components/TeamHud.tsx)、[Killfeed.tsx](src/components/Killfeed.tsx) 与 [App.tsx](src/App.tsx)，增加全队存活进度格、存活道具汇总条与全队总现金（`| $K`）、主武器 + 当前手持副武器/道具双态展示、官配护甲/头盔/拆弹器/C4/手雷腰带 SVG、实时「烟/闪/火」徽标与 `K/A/D`、`EQ` 经济估值，并将 Killfeed 全部替换为 CS2 官方 SVG。
- **验证证据**：
  - `npx.cmd tsc --noEmit`：0 错误。
  - `npm.cmd run test`：9/9 测试文件、33/33 用例 100% 通过（新增 [utilityPhysics.test.ts](src/__tests__/utilityPhysics.test.ts) 6 项物理与映射测试，扩展 [fixturesIntegrity.test.ts](src/__tests__/fixturesIntegrity.test.ts) 校验全 58 枚 SVG 与真实录像轨迹）。
  - `node tools/verify-real-demos.mjs`：全 10 份真实 CS2 Demo `inBounds = 100.0%` 与 `onRadarGeo = 100.0%`。
  - `node tools\e2e-verify.mjs`（16 张实机截图全量人工审阅）：验证 Mirage 燃烧弹蔓延与抛物反弹、HE 炸烟开孔、选手混烟标示、74 枚双侧面板官方 CS2 SVG 图标渲染、Dust2 实战多点弹道与 `1366×768` 零溢出（`Errors summary -> console:0, page:0, http:0`）。
  - 最终收尾构建：`mkdocs.yml` 已恢复 `# - navigation.instant` 注释状态，后台进程已全部清理，`vite build`（0 报错）与 `mkdocs.exe build` 均顺利通过。

## Round 13 — CS2 语义色彩重构、全屏/非全屏人机工程学自适应与 MkDocs 全站视觉改版
- **发现的问题 / 用户反馈痛点**：
  1. 极简 CAD 矢量底图与雷达叠加层中，T 出生点（T Spawn）沿用绿色买枪区，未能体现经典匪黄色（Terrorist Gold）语义区分；包点标注与 T/CT 出生点色彩耦合度不够清晰。
  2. 全屏模式（以及宽屏大分辨率视口）下顶部导航栏、左侧工具条、播放按钮与左下缩放控件尺寸偏小，操作热区不够舒展；非全屏与文档内嵌时又必须守住 `1366×768` 零溢出基线。
  3. 原 MkDocs 站点（Material for MkDocs 9.6.8）保留了旧版 `#B189D9` 紫色主题、外链失效 `.ico` 与 `polyfill.io` 死链，整体视觉与 CS2 战术黑曜石/金蓝美学割裂。
- **修复与重构方案**：
  - **语义级 CS2 配色统一**：
    - 更新 [build-vector-maps.mjs](tools/build-vector-maps.mjs)，为全部 9 张图（含 Nuke / Vertigo / Train 双层共 12 张）建立 `SPAWN_ZONES` 空间判定并重绘全套 `_vector.png`：T Spawn 固定渲染经典匪金 `#F0B232` (`rgb(240, 178, 50)`)，CT Spawn 渲染战术蓝 `#4DA6FF` (`rgb(77, 166, 255)`)，A/B 包点升级为警示红橙 `#EF5C40` (`rgb(239, 92, 64)`)；同步修改 [ReplayRenderer.ts](src/engine/ReplayRenderer.ts) 的包点 L 型护角与双语地名徽章渲染，形成与底层 100% 一致的视觉语义。
    - 更新 [tokens.css](src/styles/tokens.css)，补充 `--bg-canvas` 语义变量并将主高亮色统一为 `--accent`（暗色 `#4da6ff` / 亮色 `#1d7fe2`）。
  - **全屏与非全屏多尺度人机工程学适配**：
    - 在 [tokens.css](src/styles/tokens.css) 建立响应式密度 Token（`--tb-h`、`--ctl-h`、`--ctl-icon`、`--rail-w`、`--rail-btn`、`--play-btn`、`--hud-w`、`--zoom-btn`），在 `>=1280px`、`>=1680px` 与全屏模式 `:root[data-fullscreen='1']` 下自动平滑放大（全屏顶栏 `56px`、按钮 `40px` 并展开中文文字标签、工具轨按钮 `44px`、播放按钮 `42px`、侧栏 `280px`、缩放键 `40px`），同时保持 `1366×768` 及文章 `686px` 窄栏零换行零滚动条。
    - 扩充 [useStudioStore.ts](src/store/useStudioStore.ts)（`isFullscreen`、`data-fullscreen`）与 [mkdocsBridge.ts](src/bridge/mkdocsBridge.ts)（`fullscreenchange` + `cs2-tactics:fullscreen-state` 跨 iframe 状态同步），同步重构 [TopBar.tsx](src/components/TopBar.tsx)、[StratToolbar.tsx](src/components/StratToolbar.tsx)（1–4 道具键替换为原生 `<GrenadeGlyph />`）、[ReplayTimeline.tsx](src/components/ReplayTimeline.tsx)、[StratTimeline.tsx](src/components/StratTimeline.tsx)、[TeamHud.tsx](src/components/TeamHud.tsx) 与 [TacticalCanvas.tsx](src/components/TacticalCanvas.tsx)。
  - **Material for MkDocs 9.6.8 全站 CS2 主题重构**：
    - 新增本地几何准星 Logo/Favicon（[logo.svg](mkdocs-material/data/docs/assets/logo.svg)、[favicon.svg](mkdocs-material/data/docs/assets/favicon.svg)），在 [mkdocs.yml](mkdocs-material/data/mkdocs.yml) 中切换为黑曜石（`slate` 默认）+ 明亮（`default`）双态方案并移除死链 `polyfill.io`。
    - 新增 [cs2-site-theme.css](mkdocs-material/data/docs/stylesheets/cs2-site-theme.css) 并清理 [extra.css](mkdocs-material/data/docs/stylesheets/extra.css) 残留紫调，重塑站点首页（[index.md](mkdocs-material/data/docs/index.md) Hero Banner + KPI 遥测条 + 4 张导航卡 + 站点运行计时器）、[cs2/index.md](mkdocs-material/data/docs/cs2/index.md)（4 地图战术本徽章卡片 + 9 图快启胶囊）、[tag.md](mkdocs-material/data/docs/tag.md)，以及升级版全视口模板 [tactics.html](mkdocs-material/data/docs/overrides/tactics.html) 与 [cs2-tactics-embed.js](mkdocs-material/data/docs/javascripts/cs2-tactics-embed.js)（支持 URL 参数透传与沉浸全屏状态同步）。
- **验证证据**：
  - `npx.cmd tsc --noEmit`：0 错误。
  - `npm.cmd run test`：9/9 测试文件、33/33 用例 100% 通过。
  - `node tools/verify-real-demos.mjs`：全 10 份真实 CS2 Demo `inBounds = 100.0%`、`onRadarGeo = 100.0%`，旧版 CS:GO 拒绝测试通过。
  - `node tools\e2e-verify.mjs`：Console 0 报错、PageError 0 异常、HTTP 0 失败；实测 `1920×1080` 全屏 `hdrH=56px` / `playW=42px` / `mapBtnH=40px`、`1366×768` 非全屏与 `686px` 文章嵌入零溢出、MkDocs Home/CS2 Hub/Tactics 沉浸全屏与明暗切换（`slate -> default`）全部通过，完整审阅 Mirage/Inferno/Dust2 矢量新配色、全屏放大布局及全站暗亮实机截图。
  - `npm.cmd run build`、`npm.cmd run sync:mkdocs` 与 `mkdocs.exe build` 均 0 报错通过，且 `mkdocs.yml` 已恢复 `# - navigation.instant` 注释状态，后台进程清空。

## Round 14 — 极简矢量雷达引擎重绘、Valve NavMesh 全 9 图报点校准、非全屏工作台瘦身与 MkDocs 全站艺术改版
- **发现的问题 / 用户反馈痛点**：
  1. 非全屏模式下双侧面板偏宽，压缩了中央核心战术地图的视觉比重；底部战术板提示胶囊在紧凑视口下轻微贴近缩放键。
  2. 旧版极简矢量雷达生成器（[build-vector-maps.mjs](tools/build-vector-maps.mjs)）误用硬编码亮度阈值 `lum > 74`，将大量可行走暗色路面（如 Mirage/Inferno/Dust2/Ancient）误判为阴影墙面导致模糊噪点，且 Anubis 大面积砂岩像素触发无边界橙红误染，同时遗漏了细微噪点滤除。
  3. 地图报点存在明显错位（如 Mirage `t_spawn` 原标在 `(892, 590)`，实际 Valve NavMesh 出生点中心为 `(895, 369)`，偏差达 221px）。
  4. MkDocs 站点与工作台视觉统筹度仍可进一步拉高：亮色模式下 Hero 仍为暗色块、卡片层次单薄、缺乏直播级雷达橱窗与视觉记忆点。
- **修复与重构方案**：
  - **高对比 CAD 极简矢量雷达重绘（[build-vector-maps.mjs](tools/build-vector-maps.mjs) & [ReplayRenderer.ts](src/engine/ReplayRenderer.ts)）**：
    - 彻底抛弃固定亮度阈值，改为直接从官方雷达 Alpha 几何提取可行域并清除孤立 `< 24 px` 十字准星噪点；针对每张图独立计算中性通行面 10%–90% 自适应亮度分位与纯通行域 `3×3` 平滑高程，绘制三段清晰石板通路、2px 锐利建筑轮廓线（`#7C9BC4` / `#4A6487`）与 Sobel 掩体高程线；
    - 为全部 12 张底图引入空间边界限定的 `SITE_BOXES` 与 `SPAWN_BOXES`，根治 Anubis/Nuke/Train 橙红误染并准确着色 T 匪金（`#F0B232`）与 CT 战术蓝（`#4DA6FF`）；同步在 [ReplayRenderer.ts](src/engine/ReplayRenderer.ts) 启用高精度平滑缩放。
  - **Valve NavMesh 真实战局全 9 图报点精准校准（[maps.ts](src/data/maps.ts) & [mirageShowcase.ts](src/data/demos/mirageShowcase.ts)）**：
    - 基于 `@laihoe/demoparser2` 解析 9 张图真实 `.dem` 的 `last_place_name` 质心与官方雷达买枪区轮廓，全面重校 Mirage（修复 `t_spawn` 至 `(895, 369)` 等）、Inferno、Dust2、Ancient、Nuke（上下层）、Anubis、Train、Overpass、Vertigo 全部报点坐标，并修正 [mirageShowcase.ts](src/data/demos/mirageShowcase.ts) R1/R2 开局 T 阵营出生点与首段走位路线；
    - 在 [fixturesIntegrity.test.ts](src/__tests__/fixturesIntegrity.test.ts) 新增全 12 张矢量雷达清晰度/防误染测试与全 9 图报点贴合官方几何测试。
  - **非全屏侧栏瘦身与播报对称美学（[tokens.css](src/styles/tokens.css)、[index.css](src/styles/index.css)、[TeamHud.tsx](src/components/TeamHud.tsx)、[StratInspector.tsx](src/components/StratInspector.tsx)）**：
    - 收窄非全屏侧边栏宽度（`1366×768` 下 `TeamHud` 收窄至 `204px`，中央地图画布扩展至 `958px` / `70%+`；战术板检查器改用自适应 `--inspector-w`），保持 `1920×1080` 全屏模式大热区不变（顶栏 `56px` / 播放键 `42px` / 按钮 `40px`）；
    - 为 [TeamHud.tsx](src/components/TeamHud.tsx) 增加 2px 顶部阵营色条与左右镜像血条方向（CT 左填充 / T 右填充），统一 [TopBar.tsx](src/components/TopBar.tsx)、[ReplayBroadcastHud.tsx](src/components/ReplayBroadcastHud.tsx)、[ReplayTimeline.tsx](src/components/ReplayTimeline.tsx) 高光质感，并修复 [TacticalCanvas.tsx](src/components/TacticalCanvas.tsx) 左下角工具提示与缩放键间距。
  - **Material for MkDocs 9.6.8 “BLAST / Skybox Tactical Editorial” 全站视觉升级**：
    - 新增 [main.html](mkdocs-material/data/docs/overrides/main.html) 引入 `Chakra Petch` + `Inter` + `JetBrains Mono` 字体栈；重写 [cs2-site-theme.css](mkdocs-material/data/docs/stylesheets/cs2-site-theme.css) 打造深色黑曜石与亮白洁净双套独立主题规范（含亮色原生白底浅蓝高对比 Hero、28px 微点阵工程底纹）；
    - 升级 [index.md](mkdocs-material/data/docs/index.md) 为不对称两栏 Hero（右侧嵌入 `de_mirage_vector.png` 实时扫描雷达视窗）+ 2×2 建筑编号 Bento 导航网格；升级 [cs2/index.md](mkdocs-material/data/docs/cs2/index.md) 为顶部带矢量雷达横幅与角标的 4 图精选卡片 + 9 图快启矩阵，同步升级 [tag.md](mkdocs-material/data/docs/tag.md) 与 [tactics.html](mkdocs-material/data/docs/overrides/tactics.html)。
- **验证证据**：
  - `npx.cmd tsc --noEmit`：0 错误。
  - `npm.cmd run test`：9/9 测试文件、35/35 用例 100% 通过（含矢量雷达质量与全 9 图报点几何回归测试）。
  - `node tools/verify-real-demos.mjs`：全 10 份真实 CS2 Demo `inBounds = 100.0%`、`onRadarGeo = 100.0%`。
  - `node tools\e2e-verify.mjs`：Console 0 报错、PageError 0 异常、HTTP 0 失败；实测 `1366×768` 非全屏 `ctHudW=204px / tHudW=204px / canvasW=958px` 零溢出、`1920×1080` 全屏 `hdrH=56px / playW=42px / mapBtnH=40px`，并完整审阅 Mirage/Inferno/Dust2/Anubis 矢量底图、非全屏与全屏工作台及 MkDocs 暗亮全站实机截图。
  - `npm.cmd run build`、`npm.cmd run sync:mkdocs` 与 `mkdocs.exe build` 均 0 报错通过，且 `mkdocs.yml` 已恢复 `# - navigation.instant` 注释状态，后台进程清空。

## Round 15 — Dust2 T 家极简矢量边界修复、全站亮暗双主题配色体系升级与滚动叙事微交互引擎
- **发现的问题 / 用户反馈痛点**：
  1. Dust II 极简矢量底图下 T 出生点（T Spawn）同时出现过粗的黄框与外部突出双框伪影，源于官网雷达绿色买枪区自带 `10px` 扩散绿晕被宽松阈值全部吞入，以及额外的合成 `onEdge` 外框重叠。
  2. 原站亮/暗双主题在顶栏、搜索栏与内容区质感上尚缺高级色彩体系统筹，缺乏丰富的沉浸式动效体验。
- **修复与重构方案**：
  - **Dust2 及全 12 张极简矢量买枪边界精准修复（[build-vector-maps.mjs](tools/build-vector-maps.mjs)）**：
    - 取消含官方绿色轮廓出生点的外部合成 `onEdge` 矩形，仅在无官方买枪绿线的地图保留简洁内嵌角落护角；
    - 新增分阵营自适应核心线检测（计算区域绿通道净峰值 `maxGD` 并设阈值 `coreThresh = Math.max(42, maxGD * 0.56)`），将 Dust2 T Spawn 精准收束为贴合原图几何的 `2px` 匪金（`#F0B232`）实线与 `9%` 极轻内部填色，彻底消除外部模糊绿晕吞没与双框错位；并在 [fixturesIntegrity.test.ts](src/__tests__/fixturesIntegrity.test.ts) 补充 Dust2 T Spawn 锐利描边占比回归测试（`< 12%`）。
  - **高定双主题色卡体系与视觉统一（[cs2-site-theme.css](mkdocs-material/data/docs/stylesheets/cs2-site-theme.css)、[extra.css](mkdocs-material/data/docs/stylesheets/extra.css)、[tokens.css](src/styles/tokens.css)）**：
    - 构建 **Carbon Obsidian（暗色 `slate`：`#070A10` / `#0D121B` / `#F5B731` / `#4DA6FF`）** 与 **Nordic Alabaster（亮色 `default`：`#F6F8FC` / `#FFFFFF` / 磨砂浅白顶栏+粘性页签 / 深藏青 `#0B1324` 字色 + `#B7790A` 暗金点缀）** 双套精致色彩系统；清理 [extra.css](mkdocs-material/data/docs/stylesheets/extra.css) 残留旧字体与亮蓝斜纹滚动条，统一 Studio 与 MkDocs 滚动条/选区/毛玻璃观感。
  - **滚动叙事与全站高级动画引擎（[cs2-motion.js](mkdocs-material/data/docs/javascripts/cs2-motion.js)、[mkdocs.yml](mkdocs-material/data/mkdocs.yml)、[index.md](mkdocs-material/data/docs/index.md)、[cs2/index.md](mkdocs-material/data/docs/cs2/index.md)、[tag.md](mkdocs-material/data/docs/tag.md)）**：
    - 启用 `- navigation.tabs.sticky` 并新增顶部动态阅读进度条与吸顶加深效果（`body.cs2-scrolled`）；
    - 实现桌面端 `CS2` 页签 **悬停战术预览菜单**（`#cs2-hover-menu` 遮罩展开，提供 4 张主力地图与工作台直达）；
    - 首页升级为 **分层视差 Hero + 光标聚光光晕 + KPI 数字递增 + 边缘渐隐无缝跑马灯 + 滚动触发三段式叙事橱窗（`.cs2-narrative` 粘性右侧雷达舞台自动联动切换 Mirage / Dust2 / Nuke）+ 可拖拽/按钮导航的全 9 图横向画廊（`.cs2-hscroll-wrap`）+ 交错遮罩渐显 Bento 导航卡**，同时完整支持 `prefers-reduced-motion` 无障碍降级与 `document$` 无刷新路由清理。
- **验证证据**：
  - `node tools/build-vector-maps.mjs`：全 12 张矢量雷达重绘完成，人工通过 `read_file` 检验 `de_dust2_vector.png` 确认 T 家 2px 轮廓锐利、无双框及噪点。
  - `npx.cmd tsc --noEmit`：0 错误。
  - `npm.cmd run test`：9/9 测试文件、35/35 用例 100% 通过。
  - `node tools/verify-real-demos.mjs`：全 10 份真实 CS2 Demo `inBounds = 100.0%`、`onRadarGeo = 100.0%`。
  - `node tools\e2e-verify.mjs`：Console 0 / PageError 0 / HTTP 0；实测悬停预览菜单、滚动叙事章节联动、横向画廊拖拽与按钮滚动、吸顶进度条、亮暗主题平滑切换与 `1366×768` / `1920×1080` 全屏嵌入式全部通过，完整审阅实机截图。
  - `npm.cmd run build`、`npm.cmd run sync:mkdocs` 与 `mkdocs.exe build` 均 0 报错通过，`mkdocs.yml` 已恢复 `# - navigation.instant`，后台进程已清空。

---

## Round 16（滚轮防外溢隔离 · 极简几何标志 · 去冗余 3D 主页 & 建筑感降噪双主题重塑）
- **发现的问题 / 优化目标**：
  1. 在 MkDocs 嵌入式沙盘（如 Inferno 攻略页）中使用鼠标滚轮缩放雷达时，外层网页会同步上下滚动。
  2. 网站与工作台图标需更简约且具几何辨识度。
  3. 首页文案偏冗长，需精简为“特色介绍 + 上手步骤 + 快捷键 + 地图直达”，并以哑光 3D 建筑感视觉与矢量步骤插画替代大段装饰文案。
  4. 全站色彩体系（参照设计类去廉价感双色卡原则）需从霓虹渐变转向低饱和高对比的瑞士暖石白（`default` 默认首发）+ 哑光黑曜石（`slate` 暗色）体系。
- **根因分析 & 修复与重构方案**：
  1. **滚轮事件穿透隔离**（[TacticalCanvas.tsx](src/components/TacticalCanvas.tsx)、[index.css](src/styles/index.css)、[cs2-tactics-embed.css](mkdocs-material/data/docs/stylesheets/cs2-tactics-embed.css)）：将 React 合成被动 `onWheel` 替换为 `containerRef` 上的原生非被动监听 `{ passive: false }`，统一 `deltaMode` 并调用 `e.preventDefault()` + `e.stopPropagation()`，配合容器 `overscroll-behavior: contain` 与 `touch-none` 彻底消除外层联动滚动。
  2. **极简几何棱镜图标**（[logo.svg](mkdocs-material/data/docs/assets/logo.svg)、[favicon.svg](mkdocs-material/data/docs/assets/favicon.svg)、[index.html](index.html)）：重绘“瑞士等距战术棱镜”极简几何标志（`#171614` 墨黑圆角框、`#F6F4EF` 棱镜与锐角折线、`#C94A29` 朱砂焦点）。
  3. **去冗余主页、3D 视觉资产与步骤插画**（[index.md](mkdocs-material/data/docs/index.md)、[cs2/index.md](mkdocs-material/data/docs/cs2/index.md)、[tag.md](mkdocs-material/data/docs/tag.md)、`hero-3d-light.jpg` / `hero-3d-dark.jpg`）：生成亮暗双套哑光建筑庭院风 3D 主视觉，首页精简为“2D 战术雷达与沙盘 + 3 步使用方法 + 6 键速查条（`minmax(225px, 1fr)` 整齐双行）+ 9 图横向轨道”。
  4. **高质感双主题配色与微交互引擎**（[mkdocs.yml](mkdocs-material/data/mkdocs.yml)、[main.html](mkdocs-material/data/docs/overrides/main.html)、[tactics.html](mkdocs-material/data/docs/overrides/tactics.html)、[cs2-site-theme.css](mkdocs-material/data/docs/stylesheets/cs2-site-theme.css)、[cs2-motion.js](mkdocs-material/data/docs/javascripts/cs2-motion.js)、[tokens.css](src/styles/tokens.css)）：切换默认主题顺序为 `default`（浅色暖石白 `#F6F4EF` + 朱砂 `#C94A29` + 钢蓝 `#2F5D8C`）优先、`slate`（哑光黑 `#111110` + `#E0613F` + `#7CA7D3`）次之；移除旧版 `LXGW WenKai` 与亮蓝条纹滚动条覆盖；保留吸顶进度条、导航悬停预览菜单、3D 倾斜视差舞台、边缘渐隐跑马灯与横向拖拽地图画廊。
- **验证证据**：
  - `node tools\e2e-verify.mjs`（针对实机 `mkdocs serve`）：Console 0 / PageError 0 / HTTP 0；实测 `/cs2/inferno/` 滚轮缩放前后 `window.scrollY` 保持 `244 -> 244` 零滚动渗透、主导航悬停菜单展开、横向地图画廊按钮与拖拽滚动、亮暗双主题同步、`1366×768` 与 `1920×1080` 全屏嵌入式全部通过，并完成 `27_mkdocs_hscroll_gallery.png`、`20_mkdocs_cs2_hub_dark.png`、`24_mkdocs_cs2_hub_light.png` 实机截图复核。
  - `npx.cmd tsc --noEmit`：0 错误。
  - `npm.cmd run test`：9 个测试文件、35 条用例全部通过。
  - `npm.cmd run build`、`npm.cmd run sync:mkdocs` 与 `mkdocs.exe build` 均 0 报错通过，`mkdocs.yml` 已恢复 `# - navigation.instant`，后台进程已清空。

---

## Round 17（现代编辑风页脚 · 可扩展悬浮菜单 · 大白话文案精简 · 内置 Markdown 战术笔记联动 · Docker / Linux / Windows 部署体系）
- **发现的问题 / 优化目标**：
  1. 原页脚依赖旧式内联样式、嵌套 `<footer>` 标签且浅色模式下底栏为死黑大色块，需现代化多栏改版。
  2. 顶栏 `CS2` 悬浮预览菜单固定为 4 张卡片且仅写死两枚 CTA，后续战术笔记增多后容易撑破视口或缺少检索与同步能力。
  3. 界面及首页仍残留 `A*`、`CAD`、`Z 轴`、`WASM`、`PLAYBOOK` 等内部技术术语，需全部替换为直白易懂的大白话，例如 `打开 A* 战术板` → `打开战术板`。
  4. 缺少内置且可实时联动同步至战术笔记库的 Markdown 编辑工作台。
  5. 需提供完整的 Linux / Windows 原生部署与 Docker Compose 一键部署方案。
- **架构设计与实现**：
  1. **现代化页脚改版**（[footer.html](mkdocs-material/data/docs/overrides/partials/footer.html)、[cs2-site-theme.css](mkdocs-material/data/docs/stylesheets/cs2-site-theme.css)）：移除内联 `<style>` 与嵌套 `<footer>`，重构为适配明暗双主题的三栏结构（品牌介绍 + 功能导航 + 主力地图战术本）与卡片化上下页切换，底部对齐版权声明、工信部备案链接与社交按钮。
  2. **可扩展悬浮菜单与中心动态同步**（[cs2-motion.js](mkdocs-material/data/docs/javascripts/cs2-motion.js)、[cs2-site-theme.css](mkdocs-material/data/docs/stylesheets/cs2-site-theme.css)、[cs2/index.md](mkdocs-material/data/docs/cs2/index.md)）：支持从 `cs2-notes-manifest.json` + 浏览器同步镜像实时拉取全部笔记；内置搜索框、按地图筛选胶囊、视口自适应限高内部滚动列表（`.cs2-hm-scroll`）与固定三按钮底栏（`打开 2D 复盘`、`打开战术板`、`写战术笔记`）；同步新增的自定义笔记同时自动卡片化展示于 `/cs2/` 中心页。
  3. **直白文案重整**（[index.md](mkdocs-material/data/docs/index.md)、[cs2/index.md](mkdocs-material/data/docs/cs2/index.md)、[tag.md](mkdocs-material/data/docs/tag.md)、[TopBar.tsx](src/components/TopBar.tsx)、[StratInspector.tsx](src/components/StratInspector.tsx)、[StratToolbar.tsx](src/components/StratToolbar.tsx)、[TacticalCanvas.tsx](src/components/TacticalCanvas.tsx)、[ReplayBroadcastHud.tsx](src/components/ReplayBroadcastHud.tsx)、[TeamHud.tsx](src/components/TeamHud.tsx)、[Modals.tsx](src/components/Modals.tsx)）：全面清除用户可见文本中的技术黑话与冗余前缀。
  4. **内置 Markdown 战术笔记工作台与双模同步**（[NotesStudio.tsx](src/components/NotesStudio.tsx)、[notesSync.ts](src/utils/notesSync.ts)、[notes.ts](src/types/notes.ts)、[notes-sync-server.mjs](server/notes-sync-server.mjs)、[sync-mkdocs.mjs](tools/sync-mkdocs.mjs)、[editor.md](mkdocs-material/data/docs/cs2/editor.md)、[tactics.html](mkdocs-material/data/docs/overrides/tactics.html)）：基于 `marked` + `DOMPurify` 实现分屏/纯编辑/预览切换，支持一键「插入当前战术板 / 复盘回合 / 5 人分工表」与预览卡片即时拉起交互沙盘；通过 `/assets/cs2-notes-capabilities.json` 自动感知后端状态，在线时通过 `/api/notes` 直接写入 `docs/cs2/` 并自动更新 `mkdocs.yml` 导航与触发 `mkdocs build`，纯静态部署时通过 `BroadcastChannel` + `localStorage` 与 `.md` 导出/直写目录实现零报错无缝同步。
  5. **Docker 与多平台部署交付**（[Dockerfile](Dockerfile)、[docker-compose.yml](docker-compose.yml)、[nginx.conf](deploy/nginx.conf)、[entrypoint.sh](deploy/entrypoint.sh)、[DEPLOYMENT.md](DEPLOYMENT.md)）：多阶段镜像封装 Node 20 + Python 3.12 + MkDocs Material 9.6.8 + Nginx + Notes Sync API，并提供 Linux `systemd`、Windows PowerShell 与纯静态托管说明。
- **验证证据**：
  - `npx.cmd tsc --noEmit`：0 错误。
  - `npm.cmd run test`：10 个测试文件、40 条单元测试（含 [notesStudio.test.ts](src/__tests__/notesStudio.test.ts) 对 XSS 过滤、提示框紧跟标题排版、导航增删与路径防穿越校验）全部通过。
  - 独立 Node REST 冒烟测试：实测 `notes-sync-server.mjs` 健康检查、`401` 口令校验、`PUT` 新建与 `mkdocs.yml` 导航写入、`GET` 读取与 `DELETE` 清理全部通过。
  - `node tools\e2e-verify.mjs`（针对实机 `mkdocs serve`）：Console 0 / PageError 0 / HTTP 0；实测 14 条压测笔记下悬浮菜单滚动与 `mirage` 搜索过滤、亮/暗主题现代页脚、`/cs2/editor/` 新建爆弹笔记插入沙盘后实时同步显示在 `/cs2/`、以及 `1366×768` 下 `/cs2/nuke/` 与 `/cs2/tactics/` 顶栏零溢出，并完成实机截图视觉复核。
  - `npm.cmd run build`、`npm.cmd run sync:mkdocs` 与 `mkdocs.exe build` 均 0 报错且 0 警告通过，`mkdocs.yml` 已恢复 `# - navigation.instant`，后台进程已清空。

---

## Round 18（极简双行页脚 · 类 Word 所见即所得 Markdown 战术笔记工作台）
- **发现的问题 / 优化目标**：
  1. 进一步精简页脚布局：移除页脚上方的大块「上一页 / 下一页」卡片以及占用高度的三栏大块结构，让整站收尾更轻盈干练。
  2. 将内置 Markdown 战术笔记工作台从“左源码右预览”升级为 **Typora / Word 式的所见即所得直接编辑体验**，配齐大纲导航、居中图标工具栏、可交互待办清单、动态表格上下文工具条、内嵌可展开 CS2 沙盘卡片与底部字数统计栏。
- **架构设计与实现**：
  1. **极简双行页脚**（[footer.html](mkdocs-material/data/docs/overrides/partials/footer.html)、[cs2-site-theme.css](mkdocs-material/data/docs/stylesheets/cs2-site-theme.css)）：彻底移除 `.cs2-footer-nav`（上一页 / 下一页）与三栏块，改为桌面总高约 `132px` 的极简双行结构（上行：品牌 Logo + 单行文字导航；下行：版权 + 工信部备案号 + 圆角社交按钮）。
  2. **双向无损 Markdown 编解码引擎**（[markdownCodec.ts](src/utils/markdownCodec.ts)、[turndown-gfm.d.ts](src/utils/turndown-gfm.d.ts)）：使用 `marked` + `DOMPurify` + `Turndown`（含空容器 `blankReplacement` 规则）实现 GFM 表格、可勾选任务列表（`- [ ]` / `- [x]`）、文字高亮（`==text==`）、MkDocs `!!! tip` 提示框与 `<div class="cs2-tactics-embed">` 交互沙盘标签的双向精准解析与还原。
  3. **自定义文档级节点与类 Word 编辑器**（[tiptapExtensions.tsx](src/components/notes/tiptapExtensions.tsx)、[NotesStudio.tsx](src/components/NotesStudio.tsx)、[index.css](src/styles/index.css)、[useStudioStore.ts](src/store/useStudioStore.ts)、[mkdocsBridge.ts](src/bridge/mkdocsBridge.ts)）：
     - 基于 Tiptap v3 构建居中 A4 纸感编辑画布（默认「直观编辑」，并保留「源码 / 双栏对照」模式切换）。
     - 左侧边栏支持 **「大纲」（实时提取 H1–H4 标题并点击跳转滚动）** 与 **「笔记」（检索与模板新建）** 单行页签切换。
     - 顶部提供类 Word 居中图标格式化栏（标题级数、粗体/斜体/下划线/删除线/高亮/行内代码、无序/有序/任务清单、引用、代码块、表格、分割线、链接/图片弹窗、撤销/重做、文内查找、提示框、插入当前战术板/复盘回合），光标落入表格时自动弹出表格行列编辑子工具条；底部实时显示文件名、章节数与中英混排字数/字符/行数统计。
- **验证证据**：
  - `npx.cmd tsc --noEmit`：0 错误。
  - `npm.cmd run test`：10 个测试文件、42 条单元测试全部通过（[notesStudio.test.ts](src/__tests__/notesStudio.test.ts) 覆盖 GFM 表格、可勾选任务列表、`!!! tip`、高亮与 `cs2-tactics-embed` 空标签双向还原及 XSS 防护）。
  - `node tools\e2e-verify.mjs`（针对实机 `mkdocs serve`）：Console 0 / PageError 0 / HTTP 0；实测极简页脚无 `pager` 卡片且高度 `132px`、`/cs2/editor/` 默认所见即所得直输入、大纲联动跳转、插回实时沙盘卡片、暗亮双主题与同步 `/cs2/` 全部通过，并完成 `28_mkdocs_footer_light.png`、`29_mkdocs_footer_dark.png`、`31_notes_editor_split.png`、`33_notes_editor_dark.png`、`32_notes_synced_hub.png` 实机截图复核。
  - `npm.cmd run build`、`npm.cmd run sync:mkdocs` 与 `mkdocs.exe build` 均 0 报错通过；`mkdocs.yml` 已恢复 `# - navigation.instant`，后台进程已清空。

## Round 19–21: 视觉统一、内置图床、无痕双语切换、动效系统升级与开源脱敏发布准备

- **解决的问题**：
  1. 统一 MkDocs 发布页 `!!! tip` / `.note` / `.warning` 提示框为暖橙/钢蓝/琥珀视觉体系，彻底消除与所见即所得编辑器的绿色偏色落差。
  2. 修复页脚 ICP 备案号未居中对齐问题（改为 `1fr auto 1fr` 三列对称网格，`icpCenterOffset = 0px`）。
  3. 根治 `#cs2-hover-menu` 悬停菜单在点击筛选胶囊后立即关闭的 DOM 分离问题（改为 `stopPropagation` + `e.composedPath()`）。
  4. 去除外部图床依赖，建立双模 **内置图床**（`POST/GET/DELETE /api/notes/images` 直写 `docs/assets/uploads/`，静态部署浏览器压缩持久化，支持编辑器 `Ctrl+V` 截图粘贴）。
  5. 构建全站 **中英双语切换（`/` ↔ `/en/` + 工作台 `中/EN` 开关）**：移除顶栏多余 `English` Tab，改为 `.md-select` 无痕原地切换，保留当前 `scrollY` 位置并弹出底部提示胶囊（`#cs2-lang-toast`），同步本地化顶栏/侧边栏/TOC。
  6. 增加 **首次访问启动开屏动画（`#cs2-boot-splash`）**、**轻量顶部路由进度条（`#cs2-route-loader`）**、**嵌入雷达与工作台加载脉冲指示**，以及全站 & 工作台 **明暗模式圆形视口扩散切换动画（`document.startViewTransition` + 降级色卡过渡）**。
  7. 完成开源发布脱敏与文档配套（清理个人隐私信息、微调 `TopBar` 窄栏响应式边距使 1366×768 `/cs2/nuke/` 无横向溢出、补齐 MIT `LICENSE`/`.env.example` 与中英 `README.md` / `README.en.md` / `DEPLOYMENT.md`）。
- **关键改动文件**：
  - [cs2-site-theme.css](mkdocs-material/data/docs/stylesheets/cs2-site-theme.css)、[cs2-tactics-embed.css](mkdocs-material/data/docs/stylesheets/cs2-tactics-embed.css)、[main.html](mkdocs-material/data/docs/overrides/main.html)、[footer.html](mkdocs-material/data/docs/overrides/partials/footer.html)、[tactics.html](mkdocs-material/data/docs/overrides/tactics.html)、[cs2-motion.js](mkdocs-material/data/docs/javascripts/cs2-motion.js)、[cs2-tactics-embed.js](mkdocs-material/data/docs/javascripts/cs2-tactics-embed.js)
  - [en/index.md](mkdocs-material/data/docs/en/index.md)、[en/tag.md](mkdocs-material/data/docs/en/tag.md)、[en/cs2/index.md](mkdocs-material/data/docs/en/cs2/index.md)、[en/cs2/dust2.md](mkdocs-material/data/docs/en/cs2/dust2.md)、[en/cs2/mirage.md](mkdocs-material/data/docs/en/cs2/mirage.md)、[en/cs2/nuke.md](mkdocs-material/data/docs/en/cs2/nuke.md)、[en/cs2/inferno.md](mkdocs-material/data/docs/en/cs2/inferno.md)、[en/cs2/tactics.md](mkdocs-material/data/docs/en/cs2/tactics.md)、[en/cs2/editor.md](mkdocs-material/data/docs/en/cs2/editor.md)
  - [notes-sync-server.mjs](server/notes-sync-server.mjs)、[imageBed.ts](src/utils/imageBed.ts)、[studioI18n.ts](src/i18n/studioI18n.ts)、[NotesStudio.tsx](src/components/NotesStudio.tsx)、[TopBar.tsx](src/components/TopBar.tsx)、[Modals.tsx](src/components/Modals.tsx)、[App.tsx](src/App.tsx)、[tokens.css](src/styles/tokens.css)、[index.html](index.html)
- **验证证据**：
  - `npx.cmd tsc --noEmit`：0 错误。
  - `npm.cmd run test`：10/10 测试文件、44/44 单元测试通过（含内置图床校验与 `studioI18n` 测试）。
  - `notes-sync-server.mjs` REST 实测：`POST/GET/DELETE /api/notes/images` 返回 200 且文件同步写入与清理验证通过。
  - `node tools/e2e-verify.mjs`（实机 `mkdocs serve`）：Console 0 / PageError 0 / HTTP 0；验证 `/cs2/nuke/` `686px` 无溢出、页脚 ICP `0px` 居中、悬停胶囊连续筛选、Inferno 暖橙提示框 `rgb(201, 74, 41)`、内置图床上传与插入编辑器、首次开屏动画（`38_boot_splash.png`）、无痕中英切换 `scrollY=240` 原位保持与底部提示条（`39_en_inferno_seamless.png`）。
  - 隐私扫描：全仓源码/配置/文档 0 匹配，个人隐私路径与历史外链已清零。

### Round 21b（标签页语言隔离与英语侧边栏补全）
- **修复问题**：
  1. 解决 `/tag/` 与 `/en/tag/` 同时显示中英双语文档链接以及 `mirage2` 标签命名不统一问题。
  2. 解决英语页面（`/en/cs2/` 等）因移除顶栏 `English` Tab 导致的左侧主导航栏空缺及右侧 `目录` 文案未替换问题。
- **实现方案**：
  - 统一 `mirage.md` 标签为 `mirage`；新增构建期钩子 [i18n_site.py](mkdocs-material/data/docs/overrides/hooks/i18n_site.py) 并在 [mkdocs.yml](mkdocs-material/data/mkdocs.yml) 注册：构建阶段自动按语言过滤 `/tag/` 与 `/en/tag/` 下跨语言条目及空标签目录，并为 `/en/*` 页面完整注入英语顶栏高亮、激活态左侧主导航、展开态 CS2 子导航及 `On this page` 右侧 TOC。
  - 同步优化 [cs2-motion.js](mkdocs-material/data/docs/javascripts/cs2-motion.js) 运行时导航更新（保留 `<span class="md-nav__icon md-icon"></span>` 与 `.md-ellipsis` 结构）与英文悬停菜单内置卡片本地化。
- **验证证据**：`node tools/e2e-verify.mjs` 实机通过 `Console 0 / PageError 0 / HTTP 0`，`40_zh_tags_only.png`、`41_en_tags_only.png` 与 `42_en_cs2_hub_sidebars.png` 人工审阅确认单语标签隔离与英语双侧边栏展示完整。

---

### Round 22（移动端/窄屏交互全面升级、全 9 图内置战术补全与 Docker 实时同步自检修复）
- **发现的问题 / 优化点**：
  1. **Docker 容器内默认降级问题**：`tools/sync-mkdocs.mjs` 硬编码写出 `{"syncApi": false}` 且 `deploy/entrypoint.sh` 启动时调用 `sync-mkdocs.mjs`，导致 Docker 环境 `/api/notes` 已启动却仍被前端识别为“本地同步模式”。
  2. **内置战术模板与精选地图缺口**：`public/demos/` 已配备 8 场真实录像，但内置 `BUILTIN_STRATS` 缺少 Anubis 与 Train 动画执行，且 MkDocs 仅收录 4 张精选图本（缺 `Ancient` / `Anubis`）。
  3. **手机端（390×844）与平板端（768×1024）交互卡点**：`TopBar` 隐藏 `战术笔记` Tab 与次要控件导致手机端无法切入笔记；`TeamHud` / `StratToolbar` / `StratInspector` / `NotesStudio` 侧栏内联挤占窄屏画布；`TacticalCanvas` 缺少双指捏合缩放/双指平移与触控命中容差；`ReplayTimeline` / `StratTimeline` 仅绑定鼠标 `mousedown/mousemove` 导致触屏无法拖拽进度条。
- **修复与重构方案**：
  - **Docker 同步能力自适配**：更新 [sync-mkdocs.mjs](tools/sync-mkdocs.mjs)、[entrypoint.sh](deploy/entrypoint.sh) 与 [notes-sync-server.mjs](server/notes-sync-server.mjs)，在 Docker / Sync Server 环境下通过 `ENABLE_NOTES_SYNC_API=1` 输出 `{"syncApi": true}` 并保持纯静态部署仍默认 `{syncApi: false}`。
  - **全 9 图模板与精选双语攻略扩充**：新增 [anubisAExec.ts](src/data/strats/anubisAExec.ts) 与 [trainAExec.ts](src/data/strats/trainAExec.ts) 注册至 [useStudioStore.ts](src/store/useStudioStore.ts)（补齐 9/9 全图覆盖）；新增中英双语 [ancient.md](mkdocs-material/data/docs/cs2/ancient.md) / [en/cs2/ancient.md](mkdocs-material/data/docs/en/cs2/ancient.md) / [anubis.md](mkdocs-material/data/docs/cs2/anubis.md) / [en/cs2/anubis.md](mkdocs-material/data/docs/en/cs2/anubis.md) 并完整接入 `mkdocs.yml`、`cs2/index.md`、`tactics.html`、`i18n_site.py` 与 `cs2-motion.js`。
  - **移动端与触控彻底重做**：新增 [useViewport.ts](src/hooks/useViewport.ts)；[TopBar.tsx](src/components/TopBar.tsx) 保持全尺寸 3 模式切换常显并引入 `<1024px` 溢出菜单 `⋯`；[App.tsx](src/App.tsx)、[TeamHud.tsx](src/components/TeamHud.tsx)、[StratToolbar.tsx](src/components/StratToolbar.tsx)、[StratInspector.tsx](src/components/StratInspector.tsx) 与 [NotesStudio.tsx](src/components/NotesStudio.tsx) 在窄屏全面改为半透明遮罩抽屉且小屏互斥不挤占画布；[ReplayBroadcastHud.tsx](src/components/ReplayBroadcastHud.tsx) 手机常显且点击 CT/T 状态徽章即可呼出对应队伍抽屉；[TacticalCanvas.tsx](src/components/TacticalCanvas.tsx) 支持双指 Pinch 缩放、双指平移、`onPointerCancel` 清理与 `1.45x` 触控拾取放大；[ReplayTimeline.tsx](src/components/ReplayTimeline.tsx) 与 [StratTimeline.tsx](src/components/StratTimeline.tsx) 迁移至 Pointer Events 进度条拖拽并在小屏采用两行自适应轨道；更新 [cs2-site-theme.css](mkdocs-material/data/docs/stylesheets/cs2-site-theme.css)、[cs2-tactics-embed.css](mkdocs-material/data/docs/stylesheets/cs2-tactics-embed.css) 与 [tactics.html](mkdocs-material/data/docs/overrides/tactics.html)（`visualViewport` 高度跟踪及独立滚动章节条）。
- **验证证据**：
  - `npx.cmd tsc --noEmit`：0 错误。
  - `npm.cmd run test`：10/10 测试文件、44/44 用例 100% 通过（验证全 9 图内置战术与走廊寻路）。
  - `node tools/e2e-verify.mjs`：覆盖桌面（1440×900 / 1366×768 / 1920×1080）、手机触控（390×844 `hasTouch: true`）与平板（768×1024）共 50 张实机截图，输出 `console:0, page:0, http:0`，全页面 `scrollWidth === innerWidth` 零横向溢出。

---

### Round 23（外部体验审计整改：零 CDN 字体 · 96% 首屏减重 · 代码按需分包 · 中英搜索修复 · 全 9 图匿名高深度录像与战术本 · `cs2-tactics-analyst` Agent Skill）
- **外部审计发现与对应根因**：
  1. **国外字体与未用 MathJax CDN 拖慢加载**：`index.html`、`main.html` 与 `mkdocs.yml` 加载了 `fonts.googleapis.com` 与 `cdn.jsdelivr.net` MathJax，触发海外网络阻塞。
  2. **首页封图与工作台首屏过重**：暗/亮两张 `hero-3d-*.jpg` 各约 `463 KB` 且以 `<img src>` 双双加载；工作台首屏一次性打包 `@tiptap/*` + `marked` + `turndown`（~1.3 MB JS）并在初始化阶段并行拉取全部 `.cstec.json.gz` 录像。
  3. **中文搜索及前缀检索失效**：`mkdocs.yml` 原未启用 `jieba` 中文分词；改为 `[zh, en]` 时又触发 Material 9.6.8 `lunr.zh.min.js`（依赖 Node 端 `@node-rs/jieba`）浏览器 Worker 异常，且默认 `stemmer` 导致英文后缀匹配失败。
  4. **战术本仅覆盖 6/9 张图、缺少站位/回合证据、录像带 Steam64 ID**：缺少 `Train` / `Overpass` / `Vertigo` 页面，缺少 `1–5 号位` 分工、`PRO_LINEUPS` 坐标及录像回合证据表，且旧 `.cstec.json.gz` 含原始 17 位 Steam64 ID。
  5. **缺少面向外部开发者/Agent 的协议文档与专属分析 Skill**：未文档化 `.cstec.json` / `.strat.json` / Notes API / MIT 授权，也无配套分析与发布自动化 Skill。
  6. **Nginx 静态配置规则冲突 & 原子化构建**：`deploy/nginx.conf` 缺失 `error_page 404`、`robots.txt`、`gzip_vary on` 且与 `expires` 冲突，预压缩 `.cstec.json.gz` 未禁用二次 gzip；`mkdocs build` 需先写 `site.staging` 再原子替换 `site/` 防止 503。
- **修复与重构方案**：
  - **零外链资源与 96% 首页视觉减重**（[mkdocs.yml](mkdocs-material/data/mkdocs.yml)、[main.html](mkdocs-material/data/docs/overrides/main.html)、[index.html](index.html)、[cs2-site-theme.css](mkdocs-material/data/docs/stylesheets/cs2-site-theme.css)、[index.css](src/styles/index.css)）：设置 `theme.font: false`、移除 Google Fonts 与 MathJax CDN，改为系统无衬线 + 等宽字体栈；将 `hero-3d-light.webp`（`16,220 B`）与 `hero-3d-dark.webp`（`16,816 B`）按当前主题通过 CSS 按需加载。
  - **Vite 懒加载分包与录像按需加载**（[App.tsx](src/App.tsx)、[vite.config.ts](vite.config.ts)、[embedSnippet.ts](src/utils/embedSnippet.ts)、[demoCatalog.ts](src/data/demoCatalog.ts)、[useStudioStore.ts](src/store/useStudioStore.ts)）：使用 `React.lazy` 分离 `NotesStudio` / `MatchStatsDrawer` / `Modals` 与 `tiptap`/`markdown`/`icons`/`react`/`state` 分片（首屏核心入口 `index-*.js` 降至 `375.90 kB` / `gzip 107.05 kB`）；建立 `STATIC_DEMO_CATALOG` 按需拉取，进入复盘工作台初始请求 `0` 个 `.cstec.json.gz` 文件。
  - **中英双语检索精调与基础设施加固**（[mkdocs.yml](mkdocs-material/data/mkdocs.yml)、[Dockerfile](Dockerfile)、[deploy/nginx.conf](deploy/nginx.conf)、[deploy/entrypoint.sh](deploy/entrypoint.sh)、[server/notes-sync-server.mjs](server/notes-sync-server.mjs)、[robots.txt](mkdocs-material/data/docs/robots.txt)）：在 Python 环境与 Docker 中预装 `jieba==0.42.1`，`plugins.search` 配置 `lang: [en]` + `pipeline: [stopWordFilter]` + 含 `\u200b` 分隔符，实测同时稳定命中 `荒漠迷城`（3）、`列车停放站`（3）与 `mirage`（10）；修复 Nginx 404/gzip/cache 与原子化 `site.staging` 切换。
  - **全 9 图匿名深层战术本与协议文档**（[tools/convert-demo.mjs](tools/convert-demo.mjs)、[api-and-schema.md](mkdocs-material/data/docs/cs2/api-and-schema.md)、[train.md](mkdocs-material/data/docs/cs2/train.md)、[overpass.md](mkdocs-material/data/docs/cs2/overpass.md)、[vertigo.md](mkdocs-material/data/docs/cs2/vertigo.md) 及全 9 图双语攻略、[fixturesIntegrity.test.ts](src/__tests__/fixturesIntegrity.test.ts)）：`convert-demo.mjs` 默认剥离 17 位 Steam64 ID，重生成全部 9 张图 8–10 回合样本（Train 8R、其余 8 图各 10R），全部 9 张地图均补齐 `1–5 号位分工`、`PRO_LINEUPS` 瞄点坐标表与真实回合证据索引表，修复 Ancient 攻略 `data-round` 越界，并上线中英双语 `api-and-schema` 开发者文档与 `RESERVED_SLUGS` 保护。
  - **创建 `.agents/skills/cs2-tactics-analyst/` Skill**（[SKILL.md](.agents/skills/cs2-tactics-analyst/SKILL.md)、[analyze-demo.mjs](.agents/skills/cs2-tactics-analyst/scripts/analyze-demo.mjs)、[validate-strat.mjs](.agents/skills/cs2-tactics-analyst/scripts/validate-strat.mjs)、[publish-to-studio.mjs](.agents/skills/cs2-tactics-analyst/scripts/publish-to-studio.mjs)、[references/schema-and-api.md](.agents/skills/cs2-tactics-analyst/references/schema-and-api.md)、[references/map-coordinates.md](.agents/skills/cs2-tactics-analyst/references/map-coordinates.md)）：支持 Agent 本地解析玩家 `.dem`/`.cstec.json.gz`、校验 `.strat.json` 地图越界与自动发布至站点或 `/api/notes`。
- **验证证据**：
  - `npx.cmd tsc --noEmit`：0 错误。
  - `npm.cmd run test`：11 个测试文件、47 条单元测试 100% 通过（含全 9 图 `.cstec.json.gz` 零 Steam64 ID 回归守护及 `skillTools.test.ts`）。
  - `npm.cmd run build` + `npm.cmd run sync:mkdocs`：`index-*.js` 375.90 kB（gzip 107.05 kB），`NotesStudio` 60.54 kB、`tiptap` 487.54 kB、`markdown` 112.79 kB 与 `demParser.worker` 466.94 kB 完全拆离首屏。
  - `node tools/e2e-verify.mjs`（启用 `navigation.instant` 实机 `mkdocs serve`）：`console:0, page:0, http:0, forbiddenCdn:0`；实测零 Google Fonts/jsDelivr 请求、WebP Hero 激活、初始 `.cstec.json.gz` 请求为 `0` 且切换地图按需拉取、`荒漠迷城`/`列车停放站`/`mirage` 检索命中、`/robots.txt` 返回 200、不存在路由返回 404、全 9 张战术本与 API 文档页访问正常，并人工通过 `read_file` 复核核心及移动端实机截图。

---

### Round 24（独立顶层「数据与API」导航拆分 · OpenResty IPv6 502 根因根治 · 主流 AI Agent 全平台 Skill 统一同步）
- **背景与目标**：
  1. 将数据协议、嵌入接口与 AI Skill 文档从 `CS2` 战术本目录中拆出，建立独立顶层导航Tab（`数据与API` / `API & Schema`，路径 `/api/` 与 `/en/api/`），让玩家地图攻略与开发者文档各归其位。
  2. 记录并固化服务端 1Panel OpenResty `localhost` IPv6 `[::1]:8111` 引发 502/503 的真实根因修复与 301 旧链接兼容重定向。
  3. 让 `cs2-tactics-analyst` Skill 兼容全部主流 AI 编程代理与 IDE（Antigravity、Claude Code、OpenAI Codex、Gemini CLI、Cursor、Windsurf、GitHub Copilot、Roo Code、Cline、OpenCode、`npx skills`）。
- **核心改动**：
  - **独立顶层 `数据与API` 导航架构**（[mkdocs.yml](mkdocs-material/data/mkdocs.yml)、[api/index.md](mkdocs-material/data/docs/api/index.md)、[api/skills.md](mkdocs-material/data/docs/api/skills.md)、[en/api/index.md](mkdocs-material/data/docs/en/api/index.md)、[en/api/skills.md](mkdocs-material/data/docs/en/api/skills.md)、[i18n_site.py](mkdocs-material/data/docs/overrides/hooks/i18n_site.py)、[cs2-motion.js](mkdocs-material/data/docs/javascripts/cs2-motion.js)、[footer.html](mkdocs-material/data/docs/overrides/partials/footer.html)、[tactics.html](mkdocs-material/data/docs/overrides/tactics.html)、[cs2/index.md](mkdocs-material/data/docs/cs2/index.md)、[robots.txt](mkdocs-material/data/docs/robots.txt)、[deploy/nginx.conf](deploy/nginx.conf)）：
    - 移除原 `cs2/api-and-schema.md`，新增顶层第 4 页签 `数据与API`（`api/index.md` + `api/skills.md`）与完整 `/en/api/` 英文镜像，并在 `deploy/nginx.conf` 增加 `/cs2/api-and-schema/` → `/api/` 与 `/en/cs2/api-and-schema/` → `/en/api/` 的 301 跳转，`robots.txt` 收窄为 `Disallow: /api/notes/`；重构 `i18n_site.py` 与 `cs2-motion.js` 按 section (`__nav_3` vs `__nav_4`) 独立激活双语顶栏与左侧导航。
  - **多平台主流 Skill 自动同步与路径自适应**（[.agents/skills/cs2-tactics-analyst/SKILL.md](.agents/skills/cs2-tactics-analyst/SKILL.md)、[tools/sync-skills.mjs](tools/sync-skills.mjs)、[package.json](package.json)、[src/__tests__/skillTools.test.ts](src/__tests__/skillTools.test.ts)）：
    - 为 `SKILL.md` 补充 `license`/`compatibility`/`allowed-tools`/`metadata` 标准字段，为脚本补充与目录深度无关的 `resolveRepoRoot()` 与内置 `references/maps-meta.json` 兜底（全局安装也能独立校验 `.strat.json` 坐标）；
    - 新增 `npm run sync:skills` 从单源同步至 `skills/`（`npx skills add` / AgentSkills.io）、`.claude/skills/` + `CLAUDE.md`、`.cursor/skills/` + `.cursor/rules/cs2-tactics-analyst.mdc`、`.windsurf/skills/` + `.windsurf/workflows/cs2-tactics-analyst.md`、`.github/skills/` + `.github/copilot-instructions.md`、`.roo/skills/`、`.clinerules/cs2-tactics-analyst.md` 与 `AGENTS.md`，并在 [skillTools.test.ts](src/__tests__/skillTools.test.ts) 加入防漂移单元测试。
  - **OpenResty 反代修复与文档同步**（[README.md](README.md)、[README.en.md](README.en.md)、[DEPLOYMENT.md](DEPLOYMENT.md)）：补充 `proxy_pass http://127.0.0.1:<PORT>` 防 IPv6 502 说明与全平台 Skill 路径表格。

---

### Round 25（内置 Markdown 战术笔记工作台新增非破坏性「隐藏 / 取消隐藏」能力）
- **背景与目标**：
  - 解决原先战术笔记只能直接删除、无法暂时从公开站点隐藏的问题。隐藏后保留原 `.md` 正文与所有内容，仅在战术笔记工作台可见并可随时恢复；同步从公开导航、标签页、搜索索引、悬浮战术菜单及 `/cs2/` 战术中心移除。
- **核心改动**：
  - **服务端与清单协议**（[notes-sync-server.mjs](server/notes-sync-server.mjs)、[notes-sync-server.d.mts](server/notes-sync-server.d.mts)、[sync-mkdocs.mjs](tools/sync-mkdocs.mjs)）：新增 `setFrontmatterHidden` 纯函数、`parseFrontmatterMeta.hidden` 解析、`PUT /api/notes/:slug` 可选 `hidden` 字段与独立鉴权接口 `PATCH /api/notes/:slug/visibility`，隐藏时保留 `.md` 文件写入 `hidden: true` 并移除 `mkdocs.yml` 导航项；取消隐藏时剥离 `hidden: true` 并恢复导航项，静态清单 `cs2-notes-manifest.json` 同步输出 `hidden`。
  - **MkDocs 构建钩子与静态端过滤**（[i18n_site.py](mkdocs-material/data/docs/overrides/hooks/i18n_site.py)、[cs2-motion.js](mkdocs-material/data/docs/javascripts/cs2-motion.js)）：`on_config` 与 `on_files`（`@event_priority(100)`）在 `tags`/`search`/页面渲染前剔除带 `hidden: true` 的 `cs2/*.md` 笔记与导航项，并在 `/cs2/`、`/en/cs2/` 首页卡片中剔除隐藏项；前端 `cs2-motion.js` 同时兼容服务器清单 `hidden` 与纯静态 `localStorage`（`cs2_tactics_hidden_notes_v1`）覆盖，实时隐藏/恢复悬浮菜单、战术中心卡片及左侧栏链接。
  - **工作台交互与双语界面**（[notes.ts](src/types/notes.ts)、[notesSync.ts](src/utils/notesSync.ts)、[studioI18n.ts](src/i18n/studioI18n.ts)、[NotesStudio.tsx](src/components/NotesStudio.tsx)）：新增 `全部 / 公开 / 已隐藏` 计数筛选栏、每条笔记的 `Eye / EyeOff` 快捷切换按钮与 `已隐藏` 徽章（含内置 9 图攻略）、顶部元数据栏状态开关与编辑区顶部「仅工作台可见 + 一键取消隐藏」提示条，并在 Tiptap WYSIWYG `onUpdate` 中始终保留 `hidden: noteHiddenRef.current`。
  - **测试与文档**（[notesStudio.test.ts](src/__tests__/notesStudio.test.ts)、[e2e-verify.mjs](tools/e2e-verify.mjs)、[api/index.md](mkdocs-material/data/docs/api/index.md)、[en/api/index.md](mkdocs-material/data/docs/en/api/index.md)、[README.md](README.md)、[README.en.md](README.en.md)）：补充 frontmatter 往返保留、服务端 `PATCH /visibility` 鉴权/导航同步/保留文件单测，以及浏览器 E2E 隐藏->验证消失->截图->取消隐藏->恢复显示完整闭环。











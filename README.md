<div align="center">

# CS2 Tactical Studio · 2D 复盘与战术笔记工作台

简体中文 | [English](./README.en.md)

**纯浏览器本地解析 `.dem` 录像 · 动画战术沙盘 · 类 Word 所见即所得 Markdown 战术笔记工作台**

[![License: MIT](https://img.shields.io/badge/License-MIT-C94A29.svg)](./LICENSE)
[![Material for MkDocs](https://img.shields.io/badge/MkDocs--Material-9.6.8-2F5D8C.svg)](https://squidfunk.github.io/mkdocs-material/)
[![Node](https://img.shields.io/badge/Node.js-20%2B-3F7358.svg)](https://nodejs.org/)

</div>

---

## 项目简介

**CS2 Tactical Studio** 是一套面向 **CS2 战队复盘、战术推演与个人战术知识库（基于 Material for MkDocs 9.6.8）** 的一体化开源工具：

- **纯前端 2D Demo 复盘播放器**：
  - 浏览器本地 Web Worker 直接解析 `.dem` 对局录像，无需后端上传；内置全 9 张主力地图（Mirage、Dust II、Inferno、Nuke、Ancient、Anubis、Train、Overpass、Vertigo）的**实景雷达与极简平面底图**双风格无缝切换。
  - 完整还原玩家视野、血量/护甲/武器/道具状态、击杀提示（含爆头/穿烟/盲狙/盲杀）、回合连播、0.25x–4x 倍速、第一视角跟随、三模式热力图与测距尺。
  - 精准呈现烟雾弹扩散、**手雷炸烟开孔**、**燃烧瓶沿地面蔓延**与**烟雾灭火**，并支持 Nuke / Vertigo / Train **上下双层视图切换**（并排 / 叠层 / 仅上层 / 仅下层）。
- **动态战术板（Strat Board & Animator）**：
  - 支持从 CT / T / 双方出生点或空白地图创建新板（`?builder=manual`），也支持通过「Demo 制板」（`?builder=demo` 或 `tools/create-round-board.mjs`）生成双边时间同步复盘板、关联回合证据并从任意时刻「从此刻推演」另存独立练习分支。
  - 支持 1–5 号位同步走位、沿地图走廊自动绕开墙体寻路与一键时间校准；提供我的战术板管理库（`?tool=boards`）与新手交互教程（`?tool=guide`）。
  - 按 `1–4` 直接从站位拖向落点生成实时投掷轨迹与生效效果，支持分阶段时间轴编排、瞄点说明卡、画笔/箭头/控图区域绘制以及 PNG / WebM 视频导出。
- **内置类 Word Markdown 战术笔记工作台（Notes Studio）**：
  - 基于 Tiptap v3 + Turndown 构建 **Typora / Word 风格所见即所得直接编辑体验**，支持大纲树实时跳转、粗斜/高亮/代码/可勾选待办清单、动态表格增删行列、提示框与源码双栏对照。
  - **内置图床 & 剪贴板粘贴**：支持本地上传或 `Ctrl+V` 截图粘贴自动压缩存入内置图床（服务端直写 `docs/assets/uploads/`，静态部署降级浏览器压缩持久化），彻底摆脱第三方外部图床。
  - 在编辑器中点击「插入当前战术板」或「插入当前复盘回合」，即可将交互式 CS2 沙盘卡片直接嵌入 Markdown 文章，保存后同步更新顶栏导航与战术中心；支持**非破坏性隐藏 / 取消隐藏**（写入 `hidden: true`，仅在工作台保留且支持筛选查看，自动从导航、标签、搜索、悬浮菜单与战术中心隐藏）。
- **双模无缝同步 · 中英双语 · 双主题融合**：
  - 同时支持 **Docker / 服务端实时写入（`ENABLE_NOTES_SYNC_API=1` 自动激活 `/api/notes` 更新 `docs/cs2/` 并重建 MkDocs）** 与 **GitHub Pages 纯静态浏览器本地同步**，全站支持 **简体中文 / English (`/en/`)** 与工作台右上角 `中/EN` 实时切换，自动同步 MkDocs 亮色 / 暗色主题。
- **全端响应与移动端触控优化**：
  - 全面适配手机（390px）与平板触控交互：侧栏自动切换为不挤占雷达的遮罩抽屉、双指捏合缩放与双指平移画布、Pointer Events 触控进度条、顶部极简模式切换与 `⋯` 全功能溢出菜单，并内置 **9/9 全图动态战术模板** 与 **全 9 张匿名实战录像（各 8–10 回合，已剥离 Steam64 ID）+ 双语深度战术本**（含 1–5 号位分工、标准道具坐标及真实回合证据表）。
- **零外部 CDN · 3D 自适应首页 · 首屏按需分包 · 中英全文检索**：
  - 彻底移除 Google Fonts 与 MathJax 等外部 CDN 依赖；首页升级为自适应明暗双主题与 Three.js 交互式 3D B 点快攻模型（独立按需打包 `diorama.js`，支持无 WebGL 回退图、首访开屏动画与切页幕布转场），顶栏精简为 5 项直达入口（主页 / 战术库 / 工作台 / 标签 / 数据与API）；工作台入口拆离富文本与解析器（入口 JS gzip 仅 `~127 KB`），并按需拉取示例录像；`i18n_site.py` 自动为自定义 JS/CSS 与 `diorama.js` 追加内容哈希 `?v=`；内置 `jieba` 中文分词支持中英文即时检索（如 `荒漠迷城`、`列车停放站`、`mirage`）。
- **独立顶层 `数据与API` 文档与全平台 AI Agent Skill 集成（`cs2-tactics-analyst`）**：
  - 用 `cs2-matchboards` 与 `cs2-tactics-analyst` 制作五人复盘（基于 `tools/create-round-board.mjs` 与 `validate-strat.mjs --teaching`），核验双边证据、实投道具、口令、标签和公网渲染。 [SKILL.md](./.agents/skills/cs2-matchboards/SKILL.md)
  - 站点新增独立顶层导航页签 **`数据与API`**（[`api/index.md`](./mkdocs-material/data/docs/api/index.md) · [`AI Skill 集成指南`](./mkdocs-material/data/docs/api/skills.md) | 英文版 [`en/api/`](./mkdocs-material/data/docs/en/api/index.md)），完整公开 `.cstec.json`、`.strat.json` 坐标协议、Notes Sync REST API 与 MIT 许可说明，并与 `CS2` 战术本清晰分离；
  - 仓库内置跨平台 **`cs2-tactics-analyst` Agent Skill**，由单源 `.agents/skills/cs2-tactics-analyst/` 经 `npm run sync:skills` 自动同步至全部主流 AI 编程工具，开箱支持 `.dem` 脱敏分析、`.strat.json` 越界校验与一键发布战术笔记本：
    - **Antigravity / OpenAI Codex / Gemini CLI / OpenCode**：[`.agents/skills/cs2-tactics-analyst/SKILL.md`](./.agents/skills/cs2-tactics-analyst/SKILL.md) & [`AGENTS.md`](./AGENTS.md)
    - **AgentSkills.io (`npx skills`) / OpenClaw**：[`skills/cs2-tactics-analyst/SKILL.md`](./skills/cs2-tactics-analyst/SKILL.md)（支持 `npx skills add Andycommander66/cs2-tactics-studio`）
    - **Claude Code**：[`.claude/skills/cs2-tactics-analyst/SKILL.md`](./.claude/skills/cs2-tactics-analyst/SKILL.md) & [`CLAUDE.md`](./CLAUDE.md)
    - **Cursor / Windsurf / GitHub Copilot / Roo Code / Cline**：[`.cursor/`](./.cursor/skills/cs2-tactics-analyst/SKILL.md)、[`.windsurf/`](./.windsurf/skills/cs2-tactics-analyst/SKILL.md)、[`.github/skills/`](./.github/skills/cs2-tactics-analyst/SKILL.md)、[`.roo/skills/`](./.roo/skills/cs2-tactics-analyst/SKILL.md) 与 [`.clinerules/`](./.clinerules/cs2-tactics-analyst.md)

---

## 快速开始

### 方式一：Docker Compose 一键部署（推荐 · Linux & Windows 通用）

```bash
# 1. 克隆仓库
git clone https://github.com/Andycommander66/cs2-tactics-studio.git
cd cs2-tactics-studio

# 2. 复制环境变量配置（公网部署强烈建议设置 NOTES_SYNC_TOKEN 编辑口令）
cp .env.example .env

# 3. 构建并后台启动（含 Nginx + MkDocs 9.6.8 + 笔记实时同步服务）
docker compose up -d --build
```

启动完成后访问 `http://localhost:8080`（默认端口可在 `.env` 中通过 `PORT` 修改）。

### 方式二：本地开发与构建（Node.js 20+ & Python 3.10+）

> **Windows PowerShell**：请使用 `npm.cmd` / `npx.cmd` 与 `;` 分隔命令；完整 Linux `systemd` 与 Windows 部署指南请见 [DEPLOYMENT.md](./DEPLOYMENT.md)。

```bash
# 1. 安装前端依赖并打包工作台至 MkDocs 文档目录
npm ci
npm run build
npm run sync:mkdocs

# 2. 创建 Python 虚拟环境并安装 MkDocs Material 9.6.8（含 jieba 中文分词支持）
python -m venv .venv-mkdocs
# Linux / macOS: .venv-mkdocs/bin/pip install mkdocs==1.6.1 mkdocs-material==9.6.8 pymdown-extensions==10.21.3 jieba==0.42.1
# Windows:       .venv-mkdocs\Scripts\pip.exe install mkdocs==1.6.1 mkdocs-material==9.6.8 pymdown-extensions==10.21.3 jieba==0.42.1

# 3. 本地预览完整文档站点（默认端口 8000）
cd mkdocs-material/data
../../.venv-mkdocs/bin/mkdocs serve -a 127.0.0.1:8000
```

如需同时启用 **内置 Markdown 笔记直接写回磁盘**，可另起终端启动：

```bash
# 端口默认 3001，生产环境配合 Nginx 将 /api/notes 反代至此端口（详见 deploy/nginx.conf）
NOTES_SYNC_TOKEN="your-secret-token" npm run notes-server
```

---

## 配置与定制说明

### 1. 修改站点信息、备案号与仓库地址

编辑 [`mkdocs-material/data/mkdocs.yml`](./mkdocs-material/data/mkdocs.yml)：

```yaml
site_name: 'CS2 Tactical Studio'
site_url: https://your-domain.example/
site_author: YourName
repo_url: https://github.com/YourName/cs2-tactics-studio
copyright: Copyright &copy; 2025 YourName · MIT License
extra:
  icp:
    text: '' # 填写你的备案号，或留空以隐藏
    url: https://beian.miit.gov.cn/
```

### 2. 在任意 Markdown 文章中嵌入交互沙盘

在 `mkdocs-material/data/docs/cs2/` 任意 `.md` 页面（或内置编辑器内点击一键插入）粘贴如下标签即可：

```html
<!-- 嵌入内置动态战术板（只读演示模式） -->
<div class="cs2-tactics-embed"
     data-mode="strat"
     data-map="de_mirage"
     data-strat="mirage-a-exec-default"
     data-present="1"
     data-style="official"
     data-t="7.5"
     data-height="580px"></div>

<!-- 嵌入本地 .cstec.json.gz 复盘录像并跳转至第 4 回合 -->
<div class="cs2-tactics-embed"
     data-mode="replay"
     data-src="./demos/inferno-real.cstec.json.gz"
     data-round="4"
     data-style="official"
     data-height="620px"></div>
```

| 属性 | 说明 | 示例值 |
| --- | --- | --- |
| `data-mode` | 模块类型：`replay`（复盘） / `strat`（战术板） | `strat` |
| `data-map` | 初始地图 ID | `de_mirage`、`de_nuke` |
| `data-strat` / `data-demo` | 内置战术或复盘 ID | `mirage-a-exec-default` |
| `data-src` | 外部 `.cstec.json.gz` 或 `.strat.json` 路径 | `./demos/inferno-real.cstec.json.gz` |
| `data-round` / `data-t` | 复盘起始回合号 / 战术板起始秒数 | `4` / `7.5` |
| `data-style` | 底图风格：`official`（实景） / `vector`（极简） | `official` |
| `data-present` | 设为 `1` 时隐藏编辑栏，专注演示讲解 | `1` |
| `data-height` | 嵌入容器高度 | `580px` |

---

## 目录结构

```text
├── .agents/ & skills/          # 主流 AI Agent 通用 Skill 源（同步至 .claude/.cursor/.windsurf/.github/.roo/.clinerules）
├── AGENTS.md & CLAUDE.md       # Codex / Antigravity / OpenCode / Claude Code 根目录入口规范
├── src/                        # React 19 + TypeScript 前端核心（按需分包的复盘 / 战术板 / 笔记工作台）
│   ├── components/notes/       # Tiptap v3 自定义 CS2 沙盘卡片与提示框节点
│   ├── engine/                 # 坐标映射、道具物理、C4 状态机与路径规划引擎
│   └── utils/                  # .dem 解析调度、Markdown 双向编解码与笔记同步逻辑
├── server/                     # 零外部依赖 Node.js Markdown 实时同步后端（/api/notes）
├── tools/                      # build-vector-maps / convert-demo / sync-mkdocs / sync-skills / e2e-verify
├── mkdocs-material/data/       # Material for MkDocs 9.6.8 配置、主题与双语 docs/（cs2/ & api/）
├── deploy/                     # 生产 Nginx 配置与 Docker 容器启动脚本
├── Dockerfile & docker-compose.yml
└── DEPLOYMENT.md               # Docker / Linux / Windows / 纯静态详细部署手册
```

---

## 多回合对照与社区道具

- 在 **2D 复盘 → Scout** 中比较当前 Demo 的多个回合。手机版入口在「更多」。按冻结时间结束对齐，点击队员可单独观察，点击回合可切换叠加。支持 0.5× 到 4× 播放、烟火筛选和死亡点。Nuke 两层叠加在上层雷达上。
- 浏览器使用 [CS-Scout](https://github.com/EytleBB/CS-Scout/tree/07fed50650a83154f0eb8c422974e2fbe62444ad) 的 Canvas 回放引擎，沿用工作台本地 Demo 解析。保留 [MIT 许可](public/licenses/CS-Scout.txt)。5E 与完美平台监听、自动下载需要上游桌面环境，网页不连接客户端。
- 在 **战术板 → 左侧书本图标 → CS2Tricks** 中搜索站位、落点、投法，筛选地图、类型、阵营。数据来自 [CS2Tricks × NadeKing 公开目录](https://www.cs2tricks.com/nades)，收录 11 张地图共 1,555 条记录，614 条提供练习指令。原作者视频、图片和详细教学保留在来源页。
- 其中 1,402 条可在匹配的地图上插入二维路线。坐标由公开雷达点和练习坐标配对估算，采用同地图点对的中位比例和偏移量，尽量使用原始站位。动画使用工作台默认飞行时间，未模拟实际反弹、跨层高度或逐条验证瞄点。Cache、Cobblestone 暂无工作台底图，Vertigo 校准样本不足，仅提供查询。

## 测试与质量保障

```bash
npm run typecheck   # TypeScript 严格类型检查
npm run test        # Vitest 核心单测（含 0 SteamID 守护与全平台 Skill 同步校验）
npm run build       # Vite 生产打包
npm run sync:mkdocs # 同步静态资源与笔记索引清单到 MkDocs
npm run sync:skills # 将 .agents/skills/ 同步至 Claude Code / Cursor / Windsurf / Copilot / Roo / Cline / skills/
```

启动本地 MkDocs 站点后，运行 `node tools/verify-studio.mjs` 验证 Scout / 道具库 / 折叠嵌入，运行 `node tools/e2e-workspace.mjs` 验证 3D 首页 / 新手教程 / 战术板库 / 笔记同步流程，运行 `node tools/e2e-verify.mjs` 完成全站回归。三个脚本默认访问 `http://127.0.0.1:8000`，可以用 `BASE_URL` 调整。

更多生产运维、HTTPS 反代、systemd 与 Windows 部署步骤请阅读 **[DEPLOYMENT.md](./DEPLOYMENT.md)**。

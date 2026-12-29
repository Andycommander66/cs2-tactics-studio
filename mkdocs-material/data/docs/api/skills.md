---
title: AI Skill 集成指南
tags:
  - api
  - skills
  - cs2
comments: false
---

# AI Skill 集成指南

## 从 Demo 制作讲解板

[打开 Demo 制板](/cs2/tactics/?mode=replay&builder=demo)，选择录像、实际回合号和 CT 或 T 讲解视角。支持在浏览器本地导入 .dem 和 .cstec.json(.gz)。可以先打开 Dust II 样板，回看两线失守后的双人回防。

让 Agent 制板时，先运行第一条命令，对照双方实录填写 guide.json 的 roles、reading 和 call。逐人写分工，说明开局、对手动作、阵亡后的接替和支援被隔断时的备选口令。把动机标注为推测。再运行后两条命令生成并验证讲解板。

```bash
node tools/create-round-board.mjs --input match.dem --round 3 --side CT --out lesson.strat.json --outline guide.json
node tools/create-round-board.mjs --input match.dem --round 3 --side CT --out lesson.strat.json --annotations guide.json
node .agents/skills/cs2-tactics-analyst/scripts/validate-strat.mjs lesson.strat.json --teaching
```

点「从此刻推演」可另开手动战术板，只复制当前可见的存活队员。录像中的后续路线、阵亡和结果都不会带到推演板。

## 五人战术库

用 `cs2-matchboards` 制作五人复盘，核验实投证据、口令、标签和公网渲染。

安装时复制完整目录。在仓库根目录运行以下命令。仅全四图检查时使用 --v3。脚本无法验证游戏碰撞和截图是否精确。

```sh
npm run sync:skills
python3 .agents/skills/cs2-matchboards/scripts/audit.py boards --v3
```

运行 `node tools/export-matchboards.mjs > cs2-matchboards.json` 生成可审阅的源文件笔记。发布前需获得站点写入授权。

## cs2-tactics-analyst

**CS2 Tactical Studio** 内置的 `cs2-tactics-analyst` 遵循开放的 [Agent Skills (`SKILL.md`)](https://agentskills.io) 规范，由单一真源自动生成多平台目录，确保无论你在何种 AI 编程工具中打开本仓库（或通过 `npx skills` 全局安装），都可以直接驱动以下两套闭环工作流：

1. **Mode A · 个人录像分析与复盘发布**：将 `.dem` / `.cstec.json.gz` 离线脱敏转换（自动剥离 17 位 Steam64 ID），统计 K/D/ADR、首杀/首死、未投道具白死回合与 A/B 包点成功率，生成带真实回合证据与嵌入式 2D 播放器的战术笔记并一键发布到工作台。
2. **Mode B · 参考资料研判与战术板编排**：查阅真实职业录像/攻略并依据 9 图 `1024 × 1024` 坐标与双层 `lowerMaxZ` 阈值编写 `.strat.json`，经 `validate-strat.mjs` 越界与时机校验后直接发布为网站可交互攻略。

---

## 一、主流 AI 工具路径全兼容矩阵

仓库已开箱提供以下所有主流工具格式，全部由 `npm run sync:skills` 从 `.agents/skills/cs2-tactics-analyst/` 自动同步（脚本自动向上查找仓库根目录或读取内置 `references/maps-meta.json`，跨目录、独立安装均可运行）：

| AI Agent / IDE | 仓库内加载路径 | 说明 |
| --- | --- | --- |
| **Antigravity / OpenAI Codex / Gemini CLI / OpenCode** | `.agents/skills/cs2-tactics-analyst/SKILL.md` & 根目录 `AGENTS.md` | 原生读取标准 `SKILL.md` + `scripts/` + `references/` |
| **AgentSkills.io / `npx skills` / OpenClaw** | `skills/cs2-tactics-analyst/SKILL.md` | 符合开源标准仓库布局，可直接作为远端/本地 Skill 包安装 |
| **Claude Code / Claude Agent SDK** | `.claude/skills/cs2-tactics-analyst/SKILL.md` & `CLAUDE.md` | 含 `allowed-tools` 与 `argument-hint`，支持 `/cs2-tactics-analyst` 调用 |
| **Cursor** | `.cursor/skills/cs2-tactics-analyst/SKILL.md` & `.cursor/rules/cs2-tactics-analyst.mdc` | 同时兼容 Agent Skill 与 `.mdc` 规则（按图/战术关键词自动触发） |
| **Windsurf (Cascade)** | `.windsurf/skills/cs2-tactics-analyst/SKILL.md` & `.windsurf/workflows/cs2-tactics-analyst.md` | 支持 Skills 发现与 `/cs2-tactics-analyst` Workflow |
| **GitHub Copilot (VS Code Agent)** | `.github/skills/cs2-tactics-analyst/SKILL.md` & `.github/copilot-instructions.md` | GitHub Copilot Agent Mode 原生识别 |
| **Roo Code** | `.roo/skills/cs2-tactics-analyst/SKILL.md` | 兼容 Roo Code Skill 自动加载 |
| **Cline** | `.clinerules/cs2-tactics-analyst.md` | Cline 项目级规则自动注入执行工作流 |

---

## 二、快速安装与同步命令

### 1. 一键同步全部平台 Skill 文件（维护者 / 二次开发）

修改 `.agents/skills/cs2-tactics-analyst/` 后，只需运行一次同步脚本（Vitest 单元测会自动校验所有平台零漂移）：

```bash
npm run sync:skills
```

### 2. 通过 AgentSkills CLI 或全局拷贝在其他项目使用

```bash
# 从 GitHub 仓库一键安装（支持 Claude Code / Cursor / Codex / Windsurf / Antigravity）
npx skills add Andycommander66/cs2-tactics-studio

# 或将标准 skills/cs2-tactics-analyst 复制到任意全局目录，并通过环境变量指向站点源码根目录
export CS2_STUDIO_ROOT=/path/to/cs2-tactics-studio
```

---

## 三、核心可执行脚本一览

无论激活哪个平台的 Skill，底层均复用同一套纯 Node.js（Node 20+ 零外部运行时额外依赖）工具脚本：

| 脚本 | 核心能力 |
| --- | --- |
| `scripts/analyze-demo.mjs` | 将 `.dem` 转为脱敏 `.cstec.json.gz`，计算选手与逐回合指标并输出带 `.cs2-tactics-embed` 的 Markdown 草稿 |
| `scripts/validate-strat.mjs` | 校验 `.strat.json` 协议版本、1–5 号位关键帧递增、道具类型与 `1024×1024` 雷达几何边界 |
| `scripts/publish-to-studio.mjs` | 支持 `--local`（直接写入 `docs/cs2/` + 更新 `mkdocs.yml`）与 `--site https://... --token ...`（远端发布至 `/api/notes`） |

详情坐标与 API 字段请回到 [数据协议、嵌入接口与开源许可](./index.md)。

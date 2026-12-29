---
title: 数据格式与 API 文档
tags:
  - cs2
  - api
comments: false
---

# 数据协议、嵌入接口与开源许可

本页面向开发者、战队分析师与 AI Agent（配套规范见 [AI Skill 集成指南](./skills.md)），完整说明 **CS2 Tactical Studio** 的 `.cstec.json(.gz)` 复盘协议、`.strat.json` 战术板协议、MkDocs 嵌入规范、Notes Sync REST API 及开源授权信息。

!!! tip "全平台 AI Agent Skill 支持"
    本项目已适配 **Antigravity、Claude Code、OpenAI Codex、Gemini CLI、Cursor、Windsurf、GitHub Copilot、Cline、Roo Code** 与 `agentskills.io` 标准——点击查看 [AI Skill 集成指南](./skills.md) 获取路径矩阵与一键分析/编排用法。

---

## 一、CS2 世界坐标与雷达像素换算

CS2 雷达底图固定为 `1024 × 1024` 像素（多层地图分上/下两层）：

```text
radarX = (worldX - pos_x) / scale
radarY = (pos_y - worldY) / scale
```

反向由雷达像素 `(radarX, radarY)` 还原 CS2 世界坐标：

```text
worldX = pos_x + radarX * scale
worldY = pos_y - radarY * scale
```

- Nuke（`lowerMaxZ = -495`）、Vertigo（`lowerMaxZ = 11700`）、Train（`lowerMaxZ = -50`）当实体 `z < lowerMaxZ` 时判定为下层（`lower`）。
- 完整 9 张地图的 `pos_x` / `pos_y` / `scale` 定义见仓库 [`src/data/maps.ts`](https://github.com/Andycommander66/cs2-tactics-studio/blob/main/src/data/maps.ts) 或 [`public/maps/metadata.json`](../apps/cs2-tactics/maps/metadata.json)。

---

## 二、2D 复盘协议（`.cstec.json` / `.cstec.json.gz` v1）

推荐使用仓库脚本将原始 `.dem` 离线转为匿名化的轻量 `.cstec.json.gz`（默认剥离 17 位 Steam64 ID）：

```bash
node tools/convert-demo.mjs match.dem --out=public/demos/my-match.cstec.json --max-rounds=10 --sample=12 --gzip
```

顶层结构：

```json
{
  "version": 1,
  "id": "mirage-real",
  "title": "de_mirage — Match Replay",
  "source": "CS2 Demo",
  "meta": {
    "map": "de_mirage",
    "tickRate": 64,
    "sampleRate": 12,
    "teams": { "ct": "CT", "t": "T" },
    "players": [
      { "id": 1, "name": "Player1", "slot": 1, "initialSide": "CT" }
    ]
  },
  "rounds": [
    {
      "number": 1,
      "score": [1, 0],
      "winner": "CT",
      "reason": "bomb_defused",
      "startTick": 1200,
      "freezeEndTick": 1920,
      "endTick": 6400,
      "economy": { "ctEquip": 21500, "tEquip": 19800 },
      "frames": [],
      "events": []
    }
  ]
}
```

### 关键帧与位掩码编码

每帧 `frames[i]` 为 `{ t: number, p: Array, d?: Array, b?: [x, y, z, carrierId] }`，其中压缩玩家数组 `p[k]` 固定 11 个字段：

`[playerId, x, y, z, yaw, hp, armor, flags, weaponStr, utilMask, money]`

| 位字段 | 含义 |
| --- | --- |
| `flags & 1` | 存活 (`isAlive`) |
| `flags & 2` | 开镜 (`isScoped`) |
| `flags & 4` | 下蹲 (`isDucking`) |
| `flags & 8` | 持包 (`hasC4`) |
| `flags & 16` | 拆弹钳 (`hasDefuser`) |
| `flags & 32` | 拆包中 (`isDefusing`) |
| `flags & 64` | 持有头盔 (`hasHelmet`) |
| `flags & 128` | 当前属于 CT 阵营（需配合 `flags & 256` 使用） |
| `utilMask` | `1`=烟雾弹, `2`=闪1, `4`=闪2, `8`=燃烧瓶, `16`=手雷, `32`=诱饵 |

---

## 三、动态战术板协议（`.strat.json` v1）

```json
{
  "version": 1,
  "id": "custom-mirage-a-exec",
  "title": "Mirage A 区一线烟爆弹",
  "map": "de_mirage",
  "side": "T",
  "duration": 28,
  "description": "三颗一线烟隔离包点后双路夹 A",
  "phases": [
    { "id": "p1", "title": "1. 默认控图", "start": 0, "end": 8, "note": "..." }
  ],
  "actors": [
    {
      "id": "t1",
      "side": "T",
      "slot": 1,
      "label": "1号 · 突破",
      "keyframes": [{ "t": 0, "x": 1200, "y": -1400, "z": 0, "yaw": 180 }]
    }
  ],
  "utilities": [
    {
      "id": "u1",
      "type": "smoke",
      "actorId": "t3",
      "tThrow": 8.0,
      "flightSec": 2.1,
      "durationSec": 18,
      "from": [1250, -1420, 0],
      "to": [-520, -1210, 0],
      "label": "跳台烟"
    }
  ],
  "lineups": [],
  "drawings": []
}
```

### 双方复盘与独立推演

手动板允许零队员、零阶段，每个阵营最多五人。讲解板保留 v1 的 actors 和 utilities 表示主视角，新增可选的 review，包含 opponents、opposingUtilities、round、freezeTick、tickRate、moments、roles 和 caveats。

以冻结结束为零点。到 recording.until 时离场。缺失区间与轨迹终止不计为击杀。队友在五秒内击杀原击杀者，按最近一次有效阵亡计一次补枪。直线距离不能证明可见。作者解读与口令分别保存为 reading 和 call，独立推演通过 practice 保存来源与截取时间。

[制作 Demo 讲解板](skills.md) 或 [从出生点或空白画布开始](/cs2/tactics/?mode=strat&builder=manual)。

### Markdown 页面内嵌标签

```html
<!-- 内嵌 2D 复盘指定回合 -->
<div class="cs2-tactics-embed"
     data-mode="replay"
     data-src="./demos/mirage-real.cstec.json.gz"
     data-round="3"
     data-style="official"
     data-height="620px"></div>

<!-- 内嵌只读战术板动画（支持跳转秒数 data-t） -->
<div class="cs2-tactics-embed"
     data-mode="strat"
     data-strat="mirage-a-exec-default"
     data-present="1"
     data-style="official"
     data-t="7.5"
     data-height="580px"></div>
```

---

## 四、Notes Sync REST API（Docker / 服务端模式）

启用 `notes-sync-server.mjs` 时提供以下接口；若设置环境变量 `NOTES_SYNC_TOKEN`，写操作需携带请求头 `X-Notes-Token: <token>`：

| 方法与路径 | 说明 |
| --- | --- |
| `GET /assets/cs2-notes-capabilities.json` | 返回 `{"syncApi": true}` 或 `false` |
| `GET /api/notes/health` | 返回 `{"ok": true, "writable": true, "authRequired": boolean}` |
| `GET /api/notes` | 列出所有 Markdown 战术笔记元数据与正文 |
| `GET /api/notes/:slug` | 获取指定笔记正文（`[a-z0-9-]+`） |
| `PUT /api/notes/:slug` | 创建或更新笔记并原子触发 `mkdocs build`（支持可选布尔字段 `hidden`，需认证） |
| `PATCH /api/notes/:slug/visibility` | 切换笔记隐藏/公开状态（请求体 `{"hidden": true|false}`）：保留 `.md` 原文并写入/移除 `hidden: true`，同步更新 `mkdocs.yml`、清单与 `mkdocs build`（需认证） |
| `DELETE /api/notes/:slug` | 删除自定义笔记，系统保留页 `index/tactics/editor/api-and-schema` 受保护（需认证） |
| `PUT /api/notes/strat/:id` | 保存自定义 `.strat.json` 至 `docs/assets/strats/`（需认证） |
| `GET / POST / DELETE /api/notes/images` | 内置图床列表、上传 Base64 DataURL（≤4MB）与清理（写删需认证） |

---

<a id="license"></a>

## 五、开源许可与致谢

- 本项目源码采用 **MIT License** 开源，欢迎战队、解说与创作者自由二次开发与私有部署。
- 地图雷达底图与游戏武器剪影归 Valve Corporation / Counter-Strike 2 所有，仅作教学复盘与可视化参考使用。
- 站点文档基于 Material for MkDocs 9.6.8，富文本编辑器基于 Tiptap，客户端 `.dem` 解析采用 `cs2parser` / `@laihoe/demoparser2`。

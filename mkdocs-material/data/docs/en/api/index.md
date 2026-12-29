---
title: API & Schema Reference
tags:
  - cs2
  - api
comments: false
---

# Data Schemas, Embed API & Open-Source License

Developer reference for `.cstec.json(.gz)` replay files, `.strat.json` animated playbooks, MkDocs embed attributes, the Notes Sync REST API, multi-agent `cs2-tactics-analyst` skill integration, and licensing.

!!! tip "Multi-Platform AI Agent Skills"
    `cs2-tactics-analyst` ships natively for **Antigravity, Claude Code, OpenAI Codex, Gemini CLI, Cursor, Windsurf, GitHub Copilot, Cline, Roo Code**, and the `agentskills.io` CLI standard. See [AI Skills Integration](./skills.md).

---

## 1. CS2 World-to-Radar Coordinate Mapping

All CS2 radar backgrounds use a `1024 × 1024` pixel coordinate space (split into Upper / Lower canvases on multi-floor maps):

```text
radarX = (worldX - pos_x) / scale
radarY = (pos_y - worldY) / scale

worldX = pos_x + radarX * scale
worldY = pos_y - radarY * scale
```

- Multi-floor thresholds (`z < lowerMaxZ` -> `'lower'`): Nuke (`-495`), Vertigo (`11700`), Train (`-50`).
- Full metadata for all 9 maps lives in [`src/data/maps.ts`](https://github.com/Andycommander66/cs2-tactics-studio/blob/main/src/data/maps.ts) and [`public/maps/metadata.json`](../../apps/cs2-tactics/maps/metadata.json).

---

## 2. 2D Replay Schema (`.cstec.json` / `.cstec.json.gz` v1)

Use `tools/convert-demo.mjs` to convert raw CS2 `.dem` files offline while stripping 17-digit Steam64 IDs by default:

```bash
node tools/convert-demo.mjs match.dem --out=public/demos/my-match.cstec.json --max-rounds=10 --sample=12 --gzip
```

Each sampled frame stores compact 11-element player tuples:
`[playerId, x, y, z, yaw, hp, armor, flags, weaponStr, utilMask, money]`
where `flags` packs alive (`1`), scoped (`2`), ducking (`4`), C4 carrier (`8`), defuser (`16`), defusing (`32`), helmet (`64`), CT side (`128`), and explicit-side flag (`256`).

---

## 3. Animated Strat Schema (`.strat.json` v1) & Embed Tags

```json
{
  "version": 1,
  "id": "custom-mirage-a-exec",
  "title": "Mirage A-Site Execute",
  "map": "de_mirage",
  "side": "T",
  "duration": 28,
  "phases": [{ "id": "p1", "title": "1. Default", "start": 0, "end": 8, "note": "..." }],
  "actors": [{ "id": "t1", "side": "T", "slot": 1, "label": "Entry", "keyframes": [{ "t": 0, "x": 1200, "y": -1400, "z": 0, "yaw": 180 }] }],
  "utilities": [],
  "lineups": [],
  "drawings": []
}
```

Embed interactive replay rounds or read-only strat animations in any Markdown article:

```html
<div class="cs2-tactics-embed"
     data-mode="replay"
     data-src="./demos/mirage-real.cstec.json.gz"
     data-round="3"
     data-style="official"
     data-lang="en"
     data-height="620px"></div>
```

---

### Recorded reviews

v1 supports manual boards with zero players or up to five players per side. Empty phases are valid on manual boards. A demo review stores the teaching side in actors and utilities. The optional review object holds opponents, opposingUtilities, round, freezeTick, tickRate, moments, roles and caveats. Time zero is the end of freeze time. A track is hidden from recording.until onwards. Gaps and track ends do not prove deaths. A trade is an eligible teammate killing the attacker within five seconds. Each trade answers only one loss.

[Create a demo review](skills.md) or [start a manual board](/en/cs2/tactics/?mode=strat&builder=manual).

## 4. Notes Sync REST API (`/api/notes`)

When deployed with `notes-sync-server.mjs` (Docker or standalone Node), `/assets/cs2-notes-capabilities.json` reports `{"syncApi": true}`. Write requests require `X-Notes-Token: <token>` when `NOTES_SYNC_TOKEN` is configured:

| Method & Endpoint | Description |
| --- | --- |
| `GET /api/notes/health` | Returns `{ ok, writable, authRequired }` |
| `GET /api/notes` | Lists all Markdown tactical notes |
| `GET / PUT / DELETE /api/notes/:slug` | Read, upsert (optional boolean `hidden`, with atomic `mkdocs build`), or delete notes |
| `PATCH /api/notes/:slug/visibility` | Toggle note visibility (`{"hidden": true|false}`): keeps the `.md` file intact, toggles `hidden: true` frontmatter, updates `mkdocs.yml` / manifest, and rebuilds (auth required) |
| `PUT /api/notes/strat/:id` | Persist custom `.strat.json` under `docs/assets/strats/` |
| `GET / POST / DELETE /api/notes/images` | Built-in image bed gallery & upload (≤4 MB PNG/JPG/WebP/GIF) |

---

<a id="license"></a>

## 5. License & Attribution

- Source code is licensed under the **MIT License**.
- CS2 map radar imagery and weapon silhouettes remain the property of Valve Corporation, used strictly for educational match review and tactical analysis.
- Powered by Material for MkDocs 9.6.8, Tiptap v3, `cs2parser`, and `@laihoe/demoparser2`.

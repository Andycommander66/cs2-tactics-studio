<div align="center">

# CS2 Tactical Studio

[简体中文](./README.md) | English

**Browser-Native CS2 `.dem` 2D Replay · Animated Strat Board · Word-Style Markdown Tactical Notes Studio**

[![License: MIT](https://img.shields.io/badge/License-MIT-C94A29.svg)](./LICENSE)
[![Material for MkDocs](https://img.shields.io/badge/MkDocs--Material-9.6.8-2F5D8C.svg)](https://squidfunk.github.io/mkdocs-material/)
[![Node](https://img.shields.io/badge/Node.js-20%2B-3F7358.svg)](https://nodejs.org/)

</div>

---

## Overview

**CS2 Tactical Studio** combines a browser-native CS2 `.dem` 2D replay analyzer, a synchronized team strat animator, and a **Typora / Word-style WYSIWYG Markdown Notes Studio** designed to embed seamlessly into **Material for MkDocs 9.6.8**:

- **Client-Side 2D Demo Replay**: Drag-and-drop native CS2 `.dem` files directly in the browser (parsed in a Web Worker — no server upload needed). Covers all 9 competitive maps (Mirage, Dust II, Inferno, Nuke, Ancient, Anubis, Train, Overpass, Vertigo) with dual-style maps (Official Radar & Minimalist Vector) plus Nuke/Vertigo/Train multi-floor views.
- **Tactical Strat Animator & Two-Team Demo Reviews**: Create boards from CT / T / both spawns or a blank map (`?builder=manual`), or build two-team evidence-backed round reviews from demos (`?builder=demo` / `tools/create-round-board.mjs`) with independent "Practice from here" branching. Includes 5-player corridor pathing, timing auto-calibration, Board Library (`?tool=boards`), Guided Quick Tour (`?tool=guide`), drag-to-throw utility trajectories (smokes, HE smoke-break, spreading molotovs, smoke-extinguish, flashes), phase timelines, and PNG/WebM export.
- **Word-Style Markdown Notes Studio & Built-In Image Bed**: Powered by Tiptap v3 + Turndown for direct WYSIWYG editing alongside source/split views, live H1–H4 outline navigation, interactive task checklists, contextual table editing, **non-destructive hide/unhide** (`hidden: true` frontmatter removes notes from site nav, tags, search, hover menu, and hub while keeping them viewable/editable/restorable in Studio), **built-in image bed** (`Ctrl+V` screenshot paste + upload gallery saved to `docs/assets/uploads/` or browser storage), and one-click embedding of active tactical boards or replay rounds right inside Markdown articles.
- **Bilingual (ZH / EN) & Dual-Mode Sync**: Full-site **Chinese / English (`/en/`)** documentation plus an instant **`中 / EN` workbench toggle**. Automatically detects `ENABLE_NOTES_SYNC_API=1` inside Docker/server deployments to persist notes & uploaded images via `/api/notes`, or falls back seamlessly to `BroadcastChannel` + `localStorage` on static hosting.
- **Mobile & Touch-First + Full 9-Map Deep Coverage**: Responsive overlays for team HUDs, strat tools, inspector, and Notes Studio outline on phones & tablets; two-finger pinch-to-zoom & pan; Pointer Events scrubbing timelines; **9/9 built-in strat templates**, **9/9 Steam64-anonymized real match demos (8–10 rounds each)**, and **all 9 bilingual map playbooks** complete with 1–5 roles, lineup coordinates, and round-evidence tables.
- **Zero-CDN Performance, Adaptive 3D Homepage & Jieba Search**: Zero external Google Fonts or MathJax CDNs; adaptive light/dark hero with a separately bundled interactive Three.js 3D B-execute diorama (`diorama.js`, with non-WebGL poster fallback), boot splash, page curtain transitions, and a streamlined 5-link top navigation (Home / Playbooks / Workspace / Tags / API & Schema); code-split workbench with lazy-loaded Tiptap/Markdown/DemoWorker chunks & on-demand demo catalog fetching; automatic SHA256 `?v=` cache busting via `i18n_site.py`; built-in `jieba` Chinese + English search.
- **Dedicated `API & Schema` Top-Level Docs & Multi-Agent AI Skills (`cs2-tactics-analyst`)**:
  - Use `cs2-matchboards` and `cs2-tactics-analyst` for five-player demo reviews (`tools/create-round-board.mjs` + `validate-strat.mjs --teaching`), lineup evidence, Markdown tags and post-publish checks. [SKILL.md](./.agents/skills/cs2-matchboards/SKILL.md)
  - Dedicated top-level **`API & Schema`** tab ([`api/index.md`](./mkdocs-material/data/docs/api/index.md) · [`AI Skills Guide`](./mkdocs-material/data/docs/api/skills.md) | English [`en/api/`](./mkdocs-material/data/docs/en/api/index.md)) documenting `.cstec.json`, `.strat.json`, Notes Sync REST API, and MIT licensing cleanly separated from CS2 playbooks.
  - Cross-platform **`cs2-tactics-analyst` Skill** auto-synced via `npm run sync:skills` across every major AI coding agent:
    - **Antigravity / OpenAI Codex / Gemini CLI / OpenCode**: [`.agents/skills/cs2-tactics-analyst/SKILL.md`](./.agents/skills/cs2-tactics-analyst/SKILL.md) + [`AGENTS.md`](./AGENTS.md)
    - **AgentSkills.io (`npx skills`) / OpenClaw**: [`skills/cs2-tactics-analyst/SKILL.md`](./skills/cs2-tactics-analyst/SKILL.md) (`npx skills add Andycommander66/cs2-tactics-studio`)
    - **Claude Code**: [`.claude/skills/cs2-tactics-analyst/SKILL.md`](./.claude/skills/cs2-tactics-analyst/SKILL.md) + [`CLAUDE.md`](./CLAUDE.md)
    - **Cursor / Windsurf / GitHub Copilot / Roo Code / Cline**: [`.cursor/`](./.cursor/skills/cs2-tactics-analyst/SKILL.md), [`.windsurf/`](./.windsurf/skills/cs2-tactics-analyst/SKILL.md), [`.github/skills/`](./.github/skills/cs2-tactics-analyst/SKILL.md), [`.roo/skills/`](./.roo/skills/cs2-tactics-analyst/SKILL.md), and [`.clinerules/`](./.clinerules/cs2-tactics-analyst.md)

---

## Quick Start

### Option 1: Docker Compose (Recommended · Linux & Windows)

```bash
git clone https://github.com/Andycommander66/cs2-tactics-studio.git
cd cs2-tactics-studio

# Configure optional edit token (recommended for public servers)
cp .env.example .env

# Build & launch Nginx + MkDocs Material 9.6.8 + Markdown Sync API
docker compose up -d --build
```

Visit `http://localhost:8080` once the container is healthy.

### Option 2: Local Development (Node.js 20+ & Python 3.10+)

```bash
npm ci
npm run build
npm run sync:mkdocs

python -m venv .venv-mkdocs
# Linux/macOS: .venv-mkdocs/bin/pip install mkdocs==1.6.1 mkdocs-material==9.6.8 pymdown-extensions==10.21.3 jieba==0.42.1
# Windows:     .venv-mkdocs\Scripts\pip.exe install mkdocs==1.6.1 mkdocs-material==9.6.8 pymdown-extensions==10.21.3 jieba==0.42.1

cd mkdocs-material/data
../../.venv-mkdocs/bin/mkdocs serve -a 127.0.0.1:8000
```

See [DEPLOYMENT.md](./DEPLOYMENT.md) for Linux `systemd`, Windows native PowerShell hosting, Nginx reverse-proxy HTTPS setup, and static hosting details.

---

## Customization & Embedding

Update [`mkdocs-material/data/mkdocs.yml`](./mkdocs-material/data/mkdocs.yml) to customize `site_name`, `site_url`, `repo_url`, `copyright`, and `extra.icp`.

To embed an interactive tactical board or demo round inside any Markdown page:

```html
<div class="cs2-tactics-embed"
     data-mode="strat"
     data-map="de_mirage"
     data-strat="mirage-a-exec-default"
     data-present="1"
     data-style="official"
     data-t="7.5"
     data-height="580px"></div>
```

---

## Round comparison and community lineups

Open **2D Replay → Scout** (More on mobile) to compare rounds from the active demo. Select a player to isolate their tracks, toggle rounds and filter utility. Playback starts at freeze end. Nuke uses a single upper radar for both levels.

The browser integrates the [CS-Scout Canvas player](https://github.com/EytleBB/CS-Scout/tree/07fed50650a83154f0eb8c422974e2fbe62444ad) with Studio’s local demo parser under its [MIT license](public/licenses/CS-Scout.txt). Desktop client monitoring and automatic downloads for 5E and Perfect World remain upstream.

Open the book icon in **Strat Board → CS2Tricks** for 1,555 searchable entries across 11 maps from the [CS2Tricks × NadeKing directory](https://www.cs2tricks.com/nades). The snapshot includes 614 practice commands and links to the original tutorials. Images and videos stay on the source site.

On matching boards, 1,402 entries support approximate 2D routes. Coordinates use median scale and offsets from paired radar and practice positions per map. These previews use Studio’s default flight time and omit actual bounces and floor changes. Verify aim and timing in practice. Cache and Cobblestone lack Studio maps and Vertigo has insufficient calibration data.

## Verification

```bash
npm run typecheck   # TypeScript strict check
npm run test        # Vitest suites (math, physics, SteamID-free fixture guard, multi-agent skill sync)
npm run build       # Production Vite bundle
npm run sync:mkdocs # Sync bundle & notes manifest into MkDocs docs/
npm run sync:skills # Sync canonical skill across Claude Code / Cursor / Windsurf / Copilot / Roo / Cline / skills/
```

With the local MkDocs site running, use `node tools/verify-studio.mjs` for Scout/lineups/lazy embeds, `node tools/e2e-workspace.mjs` for the 3D homepage, quick tour, board library, and note sync flows, and `node tools/e2e-verify.mjs` for full browser coverage. Set `BASE_URL` to override `http://127.0.0.1:8000`.

Released under the [MIT License](./LICENSE).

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
- **Tactical Strat Animator**: 5-player corridor pathing, timing auto-calibration, drag-to-throw utility trajectories (smokes, HE smoke-break, spreading molotovs, smoke-extinguish, flashes), phase timelines, and PNG/WebM export.
- **Word-Style Markdown Notes Studio & Built-In Image Bed**: Powered by Tiptap v3 + Turndown for direct WYSIWYG editing alongside source/split views, live H1–H4 outline navigation, interactive task checklists, contextual table editing, **built-in image bed** (`Ctrl+V` screenshot paste + upload gallery saved to `docs/assets/uploads/` or browser storage), and one-click embedding of active tactical boards or replay rounds right inside Markdown articles.
- **Bilingual (ZH / EN) & Dual-Mode Sync**: Full-site **Chinese / English (`/en/`)** documentation plus an instant **`中 / EN` workbench toggle**. Automatically detects `ENABLE_NOTES_SYNC_API=1` inside Docker/server deployments to persist notes & uploaded images via `/api/notes`, or falls back seamlessly to `BroadcastChannel` + `localStorage` on static hosting.
- **Mobile & Touch-First Studio UX**: Responsive overlays for team HUDs, strat tools, inspector, and Notes Studio outline on phones & tablets; two-finger pinch-to-zoom & pan on the radar canvas; Pointer Events touch scrubbing timelines; compact overflow `⋯` menu; **9/9 built-in map strat templates**; and **6 featured bilingual playbooks** (Dust II, Mirage, Nuke, Inferno, Ancient, Anubis).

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
# Linux/macOS: .venv-mkdocs/bin/pip install mkdocs==1.6.1 mkdocs-material==9.6.8 pymdown-extensions==10.21.3
# Windows:     .venv-mkdocs\Scripts\pip.exe install mkdocs==1.6.1 mkdocs-material==9.6.8 pymdown-extensions==10.21.3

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

## Verification

```bash
npm run typecheck   # TypeScript strict check
npm run test        # 44 Vitest unit tests (math, physics, C4 state, Markdown codec, image bed, sync server)
npm run build       # Production Vite bundle
npm run sync:mkdocs # Sync bundle & notes manifest into MkDocs docs/
```

Released under the [MIT License](./LICENSE).

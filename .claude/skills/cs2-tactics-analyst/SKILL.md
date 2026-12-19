---
name: cs2-tactics-analyst
description: >-
  Analyze personal CS2 .dem or .cstec.json.gz replays to diagnose player performance
  with round-by-round evidence, research reference pro demos/lineups to author
  validated .strat.json playbooks, and publish interactive Markdown guides directly
  into CS2 Tactical Studio / Material for MkDocs. Use when the user asks to analyze
  a personal CS2 match demo, research or write a new CS2 map strat or lineup playbook,
  or publish tactical notes to this site.
license: MIT
compatibility: Requires Node.js 20+ (and CS2_STUDIO_ROOT pointing to cs2-tactics-studio if installed globally outside the repo)
allowed-tools: Bash(node:*) Read Write Edit Grep Glob WebFetch WebSearch
metadata:
  author: cs2-tactics-studio
  version: "1.1.0"
  homepage: "https://github.com/Andycommander66/cs2-tactics-studio"
argument-hint: "<demo-path-or-map-strat-request>"
---

# CS2 Tactics Analyst & Playbook Authoring Skill

This skill equips an AI agent to use **CS2 Tactical Studio** as both a **match analysis workbench** (Mode A) and a **pro research & tactical authoring pipeline** (Mode B).

---

For full five-player libraries, also load the sibling cs2-matchboards/SKILL.md. Verify one round, all utility evidence, tags and public rendering before scaling up.

## Mode A — Analyze a Personal CS2 Demo

Use when the user provides a `.dem`, `.cstec.json`, or `.cstec.json.gz` match file (or selects a match in `public/demos/`):

1. **Convert & Analyze with Round Evidence**
   Run [scripts/analyze-demo.mjs](./scripts/analyze-demo.mjs):
   ```bash
   node .claude/skills/cs2-tactics-analyst/scripts/analyze-demo.mjs \
     --input path/to/match.dem \
     --player "PlayerName" \
     --convert-out public/demos/my-review.cstec.json.gz \
     --out-json tmp-review-stats.json \
     --out-md tmp-review-draft.md
   ```
   - `.dem` inputs are automatically converted via `tools/convert-demo.mjs` with **17-digit Steam64 IDs stripped**.
   - Outputs structured JSON metrics (`kills`, `deaths`, `assists`, `adr`, `hsPct`, `openingKills`, `openingDeaths`, `flashAssists`, `utilityThrown`, `plantSite`, `buyTier`, highlight/mistake rounds) plus a Markdown review draft with pre-built `.cs2-tactics-embed` replay cards pointing to concrete rounds (`data-round="<N>"`).

2. **Synthesize Actionable Coaching Diagnostics**
   Inspect `tmp-review-stats.json` and enrich `tmp-review-draft.md` with concrete evidence:
   - **Opening Duels & Spacing**: Compare `openingKills` vs. `openingDeaths` on Rifle / Force / Pistol rounds; link exact rounds (`R4`, `R9`, etc.) where untraded early picks happened.
   - **Utility Impact**: Check `utilityThrown` per round and `flashAssists`; flag low-utility death rounds (`hp == 0` while carrying unused `utilMask`).
   - **Bombsite & Post-Plant Tendencies**: Contrast `A` vs. `B` plant share and `bomb_defused` / `bomb_exploded` outcomes.

3. **Publish & Verify**
   Publish into local MkDocs or a live server using [scripts/publish-to-studio.mjs](./scripts/publish-to-studio.mjs):
   ```bash
   node .claude/skills/cs2-tactics-analyst/scripts/publish-to-studio.mjs \
     --local --slug my-mirage-review --md tmp-review-draft.md
   ```
   Or remotely against a live server (`ENABLE_NOTES_SYNC_API=1`):
   ```bash
   node .claude/skills/cs2-tactics-analyst/scripts/publish-to-studio.mjs \
     --site https://docs.example.com --token "$NOTES_SYNC_TOKEN" \
     --slug my-mirage-review --md tmp-review-draft.md
   ```

---

## Mode B — Research Reference Demos/Lineups & Author a Tactical Playbook

Use when asked to create a new team execute, default setup, or anti-strat guide for any of the 9 supported maps (`de_mirage`, `de_dust2`, `de_inferno`, `de_nuke`, `de_ancient`, `de_anubis`, `de_train`, `de_overpass`, `de_vertigo`):

1. **Gather Grounded Evidence**
   - Inspect real pro/match demos via `analyze-demo.mjs` (or search external CS2 tactical guides/HLTV breakdowns when online) to gather concrete timings, role assignments (`1–5`), utility sequences, and real round evidence.
   - Read [references/map-coordinates.md](./references/map-coordinates.md) to get exact `(rx, ry)` radar coordinates, `(pos_x, pos_y, scale)`, `lowerMaxZ` floor thresholds, bombsite boxes, and conversion formulas so every waypoint, utility arc, and lineup pin lands on walkable geometry—never guess raw world coordinates.

2. **Author & Validate `.strat.json`**
   Follow the `v1` schema documented in [references/schema-and-api.md](./references/schema-and-api.md), then validate before publishing:
   ```bash
   node .claude/skills/cs2-tactics-analyst/scripts/validate-strat.mjs my-strat.strat.json
   ```
   Validation asserts schema version, valid `map`, `1–5` actors, monotonic keyframes/phases, supported `utilities`/`lineups` types (`smoke`, `flash`, `molotov`, `incendiary`, `he`), and radar coordinates strictly within `[0, 1024]`.

3. **Draft High-Density Markdown Playbook**
   Include:
   - Role & Timing table (`号位 / Slot | 初始站位 | 核心道具 | 时间窗`)
   - Concrete Lineup Reference table (`道具 | 站位点 Stand | 落点 Landing | 投掷方式 | 瞄点参照物 | 战术目的`)
   - Grounded Replay Evidence table referencing verified rounds & clickable `./tactics.md?mode=replay&demo=...&round=...` links
   - Embedded `<div class="cs2-tactics-embed" data-mode="strat" data-present="1" ...>` block referencing the validated `.strat.json`.

4. **Publish & Verify Live**
   Use [scripts/publish-to-studio.mjs](./scripts/publish-to-studio.mjs) with `--strat my-strat.strat.json` and check that the endpoint returns HTTP `200` and `/cs2/<slug>/` renders cleanly.

---

## References
- [Schema, Embed Tags & REST API](./references/schema-and-api.md)
- [CS2 9-Map Coordinates, Bombsites & Callouts](./references/map-coordinates.md)

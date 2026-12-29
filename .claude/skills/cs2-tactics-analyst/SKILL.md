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
  version: "1.2.0"
  homepage: "https://github.com/Andycommander66/cs2-tactics-studio"
argument-hint: "<demo-path-or-map-strat-request>"
---

# CS2 Tactics Analyst & Playbook Authoring Skill

This skill equips an AI agent to use **CS2 Tactical Studio** as both a **match analysis workbench** (Mode A) and a **pro research & tactical authoring pipeline** (Mode B).

---

For full five-player libraries, also load the sibling cs2-matchboards/SKILL.md. Verify one round, all utility evidence, tags and public rendering before scaling up.

## Required workflow for demo-based boards

Use the Studio **From demo** workspace or the shared command below whenever a recording supplies the plays. Never present a route-only extraction as a taught strategy. Work from the Studio repository root. For an installed copy, change into the repository pointed to by CS2_STUDIO_ROOT.

1. Pick one real round by its original number. Produce a local draft and an annotation outline. The CLI reads .dem, .cstec.json and gzip. It anonymizes names unless --keep-names is explicitly needed for published pro footage.
2. Inspect both teams at opening, contact, each allied death, the next support action and the objective. Check one-to-one trades within five seconds. Compare the killer, distance, obstruction and timing. A track ending or a missing frame does not prove a kill.
3. Edit only roles, reading and call in the outline. Give every allied slot a job, explain why the setup may work, then explain an allied loss or another decision if no ally died. Name the opposing move, clock, follow-up, fallback when isolated and trigger to disengage. Mark motives as hypotheses. Keep the original identity, event IDs, fact and opponent fields. Never attribute invented comms to players.
4. Rebuild with annotations. The publishing CLI checks teaching evidence on review documents. Verify both sides, death and rewind, utility timing and the independent practice copy on desktop and mobile. Use "Practice here" for an alternative decision. Copy only currently visible live positions at time zero. Give the practice board a new ID and keep the source untouched.
5. Use manual mode for an original plan. Pick CT or T and five spawn positions, both sides, a blank board or a preset formation. If the recording is missing, request it or deliver a clearly labelled manual plan.

```bash
node tools/create-round-board.mjs --input match.dem --round 3 --side CT --out lesson.strat.json --outline guide.json
# Review the draft, then author guide.json
node tools/create-round-board.mjs --input match.dem --round 3 --side CT --out lesson.strat.json --annotations guide.json
node .claude/skills/cs2-tactics-analyst/scripts/validate-strat.mjs lesson.strat.json --teaching
```

The worked example is public/lessons/dust2-lesson.strat.json. See [review fields](./references/schema-and-api.md). Keep raw recordings and outlines out of public output.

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
   For a recording, first follow the required demo workflow above and include --teaching in the validation command.
   Follow the `v1` schema documented in [references/schema-and-api.md](./references/schema-and-api.md), then validate before publishing:
   ```bash
   node .claude/skills/cs2-tactics-analyst/scripts/validate-strat.mjs my-strat.strat.json
   ```
   Validation asserts schema version, valid `map`, up to five actors per team, monotonic keyframes/phases, supported `utilities`/`lineups` types (`smoke`, `flash`, `molotov`, `incendiary`, `he`), and radar coordinates strictly within `[0, 1024]`.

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

---
title: AI Skills Integration
tags:
  - api
  - skills
  - cs2
comments: false
---

# AI Skills Integration

## Teach one round from a demo

[Open the demo builder](/en/cs2/tactics/?mode=replay&builder=demo). Choose a match, the original round number and CT or T. Import .dem or .cstec.json(.gz) locally. The Dust II example includes a double casualty and a two-player retake.

For an agent-authored board run the first command, then review both sides and fill the roles, reading and call fields in guide.json. Explain the opening, an allied death, how the opponent responded and when to fall back. Keep estimates separate from recorded events. Run the last two commands to generate and validate the lesson.

```bash
node tools/create-round-board.mjs --input match.dem --round 3 --side CT --out lesson.strat.json --outline guide.json
node tools/create-round-board.mjs --input match.dem --round 3 --side CT --out lesson.strat.json --annotations guide.json
node .agents/skills/cs2-tactics-analyst/scripts/validate-strat.mjs lesson.strat.json --teaching
```

Select **Practice here** for a separate board with only the visible live players at that instant. Future moves and deaths stay with the recording.

## Five-player playbooks

Use `cs2-matchboards` for five-player demo reviews, lineup evidence, Markdown tags and post-publish checks.

Copy the entire skill folder. Run the following from the repository root. Use --v3 only for a full four-map audit. The audit does not verify physical collisions or screenshot accuracy.

```sh
npm run sync:skills
python3 .agents/skills/cs2-matchboards/scripts/audit.py boards --v3
```

Generate the reviewable source note with `node tools/export-matchboards.mjs > cs2-matchboards.json`. Publishing is a separate authorized step.

## cs2-tactics-analyst

The bundled `cs2-tactics-analyst` skill follows the open [Agent Skills (`SKILL.md`)](https://agentskills.io) standard and is automatically synchronized across every major AI coding agent ecosystem from a single canonical source:

1. **Mode A — Personal Demo Analysis & Coaching Draft**: Converts `.dem` / `.cstec.json.gz` matches offline (stripping 17-digit Steam64 IDs), computes per-player & per-round stats (`ADR`, opening duels, unused utility deaths, bombsite split), and emits Markdown with `.cs2-tactics-embed` replay cards pointing to exact rounds.
2. **Mode B — Pro Strat Authoring, Geometry Validation & Publishing**: Validates `.strat.json` against exact 9-map `1024 × 1024` bounds & multi-floor `lowerMaxZ` cutoffs (`validate-strat.mjs`) and publishes strats + Markdown playbooks locally or remotely via `/api/notes`.

---

## 1. Mainstream Agent Compatibility Matrix

Generated cleanly via `npm run sync:skills` with path-adaptive examples and zero script drift:

| AI Agent / IDE | Repository Path(s) | Notes |
| --- | --- | --- |
| **Antigravity / OpenAI Codex / Gemini CLI / OpenCode** | `.agents/skills/cs2-tactics-analyst/SKILL.md` + `AGENTS.md` | Native `SKILL.md`, executable `scripts/`, and `references/` |
| **AgentSkills.io / `npx skills` / OpenClaw** | `skills/cs2-tactics-analyst/SKILL.md` | Standard root `skills/` layout ready for CLI installation |
| **Claude Code / Claude Agent SDK** | `.claude/skills/cs2-tactics-analyst/SKILL.md` + `CLAUDE.md` | Includes `allowed-tools`, `argument-hint`, and `/cs2-tactics-analyst` slash invocation |
| **Cursor** | `.cursor/skills/cs2-tactics-analyst/SKILL.md` + `.cursor/rules/cs2-tactics-analyst.mdc` | Both modular Cursor Skill and triggered `.mdc` rule |
| **Windsurf (Cascade)** | `.windsurf/skills/cs2-tactics-analyst/SKILL.md` + `.windsurf/workflows/cs2-tactics-analyst.md` | Both Windsurf Skill and `/cs2-tactics-analyst` workflow |
| **GitHub Copilot (Agent Mode)** | `.github/skills/cs2-tactics-analyst/SKILL.md` + `.github/copilot-instructions.md` | Native GitHub Copilot Workspace Skill & instructions |
| **Roo Code** | `.roo/skills/cs2-tactics-analyst/SKILL.md` | Native Roo Code procedural skill directory |
| **Cline** | `.clinerules/cs2-tactics-analyst.md` | Auto-loaded Cline workspace rule file |

---

## 2. Sync & Installation Commands

```bash
# Regenerate all platform skill targets from .agents/skills/cs2-tactics-analyst/
npm run sync:skills

# Or install directly via the cross-agent AgentSkills CLI
npx skills add Andycommander66/cs2-tactics-studio
```

If running a globally installed copy outside this repository, set `CS2_STUDIO_ROOT=/path/to/cs2-tactics-studio` (or pass `--site https://... --token ...` to `publish-to-studio.mjs`). Built-in `references/maps-meta.json` allows `validate-strat.mjs` to validate all 9 CS2 maps offline even standalone.

See [Data Schemas, Embed API & Open-Source License](./index.md) for `.cstec.json`, `.strat.json`, and REST endpoint specs.

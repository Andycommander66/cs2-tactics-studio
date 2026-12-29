# CS2 Tactical Studio — Agent Instructions

## Quick Architecture
- **Frontend Workbench (`src/`)**: Browser-native CS2 `.dem` 2D replay player, animated Strat Board, and Word-style Markdown Notes Studio (`Tiptap v3`).
- **MkDocs Documentation (`mkdocs-material/data/docs/`)**: Bilingual Chinese (`/`) & English (`/en/`) site with interactive `.cs2-tactics-embed` sandboxes, dedicated `/api/` schema & skill docs, and `jieba` full-text search.
- **Notes Sync Server (`server/notes-sync-server.mjs`)**: Zero-dependency Node REST API (`/api/notes`) for live playbook & image persistence.

## Tactical Analyst Skill (`cs2-tactics-analyst`)
When asked to analyze CS2 match demos (`.dem` / `.cstec.json.gz`), research pro strat lineups, validate `.strat.json`, or publish tactical Markdown playbooks:
1. Canonical skill: `.claude/skills/cs2-tactics-analyst/SKILL.md`
2. Mode A (Analyze Demo): `node .agents/skills/cs2-tactics-analyst/scripts/analyze-demo.mjs --input <file.dem|.cstec.json.gz>` (strips 17-digit Steam64 IDs automatically)
3. Mode B (Validate Strat): `node .agents/skills/cs2-tactics-analyst/scripts/validate-strat.mjs <file.strat.json>`
4. Publish Playbook: `node .agents/skills/cs2-tactics-analyst/scripts/publish-to-studio.mjs --slug <slug> --md <note.md> [--local | --site https://... --token ...]`

## Five-player playbooks
For a demo-based board use node tools/create-round-board.mjs --input match.dem --round 3 --side CT --out lesson.strat.json --outline guide.json. Review both teams and deaths. Fill roles, reading and call, rerun with --annotations guide.json, then validate with --teaching. Keep alternatives as independent practice boards.
Use .agents/skills/cs2-matchboards/SKILL.md for round evidence, utility checks, naming, tags and public verification. Run python3 .agents/skills/cs2-matchboards/scripts/audit.py <boards-directory> --v3 for the full four-map profile.

## Engineering Guardrails
- Keep `public/demos/*.cstec.json.gz` anonymized (0 `7656119\d{10}` Steam64 IDs).
- Never commit site-specific personal domains, ICP numbers, or credentials to Git.
- After editing either skill, including files under `.agents/skills/cs2-tactics-analyst/`, always run `npm run sync:skills`.
- Verify changes with `npx tsc --noEmit && npm test`.

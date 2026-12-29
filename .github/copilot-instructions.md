# CS2 Tactical Studio — Repository & Agent Skill Guide

- **Frontend / Workbench**: React 19 + TypeScript + Vite (`src/`), synced to MkDocs via `npm run sync:mkdocs`.
- **Docs & Playbooks**: Material for MkDocs 9.6.8 (`mkdocs-material/data/docs/`), with bilingual ZH/EN mirrors and dedicated `/api/` schema docs.
- **Tactical Analysis & Authoring Skill**: Use `.github/skills/cs2-tactics-analyst/SKILL.md` (or `.agents/skills/cs2-tactics-analyst/SKILL.md`) when analyzing personal `.dem`/`.cstec.json.gz` demos or authoring/validating `.strat.json` playbooks.
- Use tools/create-round-board.mjs for demo-based strategies. Author roles and calls, then validate with --teaching. Preserve both teams, deaths and support before branching into manual practice.
- For evidence-backed five-player boards, use .github/skills/cs2-matchboards/SKILL.md and run its Python audit before publishing.
- **Verify Before Pushing**: Run `npx tsc --noEmit && npm test && npm run build && npm run sync:mkdocs`, and keep `.agents/skills/cs2-tactics-analyst/` synchronized across all platforms via `npm run sync:skills`.

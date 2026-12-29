import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

export const CANONICAL_SKILL_DIR = path.join(ROOT, '.agents/skills/cs2-tactics-analyst');

export const SKILL_MIRROR_TARGETS = [
  {
    name: 'skills.io / OpenClaw',
    relDir: 'skills/cs2-tactics-analyst',
    scriptPrefix: 'skills/cs2-tactics-analyst',
    extraFrontmatter: null,
  },
  {
    name: 'Claude Code',
    relDir: '.claude/skills/cs2-tactics-analyst',
    scriptPrefix: '.claude/skills/cs2-tactics-analyst',
    extraFrontmatter: 'argument-hint: "<demo-path-or-map-strat-request>"',
  },
  {
    name: 'Cursor Skills',
    relDir: '.cursor/skills/cs2-tactics-analyst',
    scriptPrefix: '.cursor/skills/cs2-tactics-analyst',
    extraFrontmatter: null,
  },
  {
    name: 'Windsurf Skills',
    relDir: '.windsurf/skills/cs2-tactics-analyst',
    scriptPrefix: '.windsurf/skills/cs2-tactics-analyst',
    extraFrontmatter: null,
  },
  {
    name: 'GitHub Copilot Agent Skills',
    relDir: '.github/skills/cs2-tactics-analyst',
    scriptPrefix: '.github/skills/cs2-tactics-analyst',
    extraFrontmatter: null,
  },
  {
    name: 'Roo Code Skills',
    relDir: '.roo/skills/cs2-tactics-analyst',
    scriptPrefix: '.roo/skills/cs2-tactics-analyst',
    extraFrontmatter: null,
  },
];

async function copyTree(srcDir, destDir) {
  await fs.mkdir(destDir, { recursive: true });
  const entries = await fs.readdir(srcDir, { withFileTypes: true });
  for (const ent of entries) {
    if (ent.name === "__pycache__" || ent.name.endsWith(".pyc")) continue;
    const s = path.join(srcDir, ent.name);
    const d = path.join(destDir, ent.name);
    if (ent.isDirectory()) {
      await copyTree(s, d);
    } else {
      await fs.copyFile(s, d);
    }
  }
}

function adaptSkillMarkdown(rawMd, scriptPrefix, extraFrontmatter, linkRelPrefix = '.') {
  let out = rawMd.replace(/\r\n/g, '\n');
  if (extraFrontmatter) {
    const fmEnd = out.indexOf('\n---\n', 4);
    if (fmEnd !== -1 && !out.slice(0, fmEnd).includes(extraFrontmatter.split(':')[0])) {
      out = `${out.slice(0, fmEnd)}\n${extraFrontmatter}${out.slice(fmEnd)}`;
    }
  }
  out = out.replaceAll('.agents/skills/cs2-tactics-analyst', scriptPrefix);
  if (linkRelPrefix !== '.') {
    out = out
      .replaceAll('](./scripts/', `](${linkRelPrefix}/scripts/`)
      .replaceAll('](./references/', `](${linkRelPrefix}/references/`);
  }
  return out;
}

function extractBody(rawMd) {
  const clean = rawMd.replace(/\r\n/g, '\n');
  if (!clean.startsWith('---\n')) return clean;
  const end = clean.indexOf('\n---\n', 4);
  return end === -1 ? clean : clean.slice(end + 5).trimStart();
}

export async function syncAllSkills() {
  const canonicalSkillMd = await fs.readFile(path.join(CANONICAL_SKILL_DIR, 'SKILL.md'), 'utf8');
  const bodyOnly = extractBody(canonicalSkillMd);

  // 1. Mirror full SKILL.md + scripts/ + references/ to all AgentSkills.io-compatible tool directories
  for (const target of SKILL_MIRROR_TARGETS) {
    const destDir = path.join(ROOT, target.relDir);
    await fs.rm(destDir, { recursive: true, force: true });
    await copyTree(CANONICAL_SKILL_DIR, destDir);
    const companion = path.join(path.dirname(destDir), 'cs2-matchboards');
    await fs.rm(companion, { recursive: true, force: true });
    await copyTree(path.join(ROOT, '.agents/skills/cs2-matchboards'), companion);
    const adaptedMd = adaptSkillMarkdown(canonicalSkillMd, target.scriptPrefix, target.extraFrontmatter);
    await fs.writeFile(path.join(destDir, 'SKILL.md'), adaptedMd, 'utf8');
  }

  // 2. Cursor .mdc project rule (.cursor/rules/cs2-tactics-analyst.mdc)
  const cursorRulePath = path.join(ROOT, '.cursor/rules/cs2-tactics-analyst.mdc');
  await fs.mkdir(path.dirname(cursorRulePath), { recursive: true });
  const cursorRule = `---
description: CS2 demo match review (.dem / .cstec.json.gz), validated .strat.json playbook authoring, and MkDocs tactical note publishing.
globs:
  - "**/*.dem"
  - "**/*.cstec.json*"
  - "**/*.strat.json"
  - "mkdocs-material/data/docs/cs2/*.md"
alwaysApply: false
---

${adaptSkillMarkdown(bodyOnly, '.cursor/skills/cs2-tactics-analyst', null, '../skills/cs2-tactics-analyst')}`;
  await fs.writeFile(cursorRulePath, cursorRule, 'utf8');

  // 3. Windsurf workflow (.windsurf/workflows/cs2-tactics-analyst.md)
  const windsurfWfPath = path.join(ROOT, '.windsurf/workflows/cs2-tactics-analyst.md');
  await fs.mkdir(path.dirname(windsurfWfPath), { recursive: true });
  const windsurfWf = `---
description: Analyze CS2 .dem/.cstec.json.gz replays or author validated .strat.json tactical playbooks and publish to MkDocs
---

${adaptSkillMarkdown(bodyOnly, '.windsurf/skills/cs2-tactics-analyst', null, '../skills/cs2-tactics-analyst')}`;
  await fs.writeFile(windsurfWfPath, windsurfWf, 'utf8');

  // 4. Cline project rule (.clinerules/cs2-tactics-analyst.md)
  const clineRulePath = path.join(ROOT, '.clinerules/cs2-tactics-analyst.md');
  await fs.mkdir(path.dirname(clineRulePath), { recursive: true });
  await fs.writeFile(
    clineRulePath,
    adaptSkillMarkdown(bodyOnly, '.agents/skills/cs2-tactics-analyst', null, '../.agents/skills/cs2-tactics-analyst'),
    'utf8'
  );

  // 5. GitHub Copilot repo-level instructions (.github/copilot-instructions.md)
  const copilotPath = path.join(ROOT, '.github/copilot-instructions.md');
  await fs.mkdir(path.dirname(copilotPath), { recursive: true });
  const copilotMd = `# CS2 Tactical Studio — Repository & Agent Skill Guide

- **Frontend / Workbench**: React 19 + TypeScript + Vite (` + '`src/`' + `), synced to MkDocs via ` + '`npm run sync:mkdocs`' + `.
- **Docs & Playbooks**: Material for MkDocs 9.6.8 (` + '`mkdocs-material/data/docs/`' + `), with bilingual ZH/EN mirrors and dedicated ` + '`/api/`' + ` schema docs.
- **Tactical Analysis & Authoring Skill**: Use ` + '`.github/skills/cs2-tactics-analyst/SKILL.md`' + ` (or ` + '`.agents/skills/cs2-tactics-analyst/SKILL.md`' + `) when analyzing personal ` + '`.dem`/`.cstec.json.gz`' + ` demos or authoring/validating ` + '`.strat.json`' + ` playbooks.
- Use tools/create-round-board.mjs for demo-based strategies. Author roles and calls, then validate with --teaching. Preserve both teams, deaths and support before branching into manual practice.
- For evidence-backed five-player boards, use .github/skills/cs2-matchboards/SKILL.md and run its Python audit before publishing.
- **Verify Before Pushing**: Run ` + '`npx tsc --noEmit && npm test && npm run build && npm run sync:mkdocs`' + `, and keep ` + '`.agents/skills/cs2-tactics-analyst/`' + ` synchronized across all platforms via ` + '`npm run sync:skills`' + `.
`;
  await fs.writeFile(copilotPath, copilotMd, 'utf8');

  // 6. Universal AGENTS.md (Codex / OpenCode / Antigravity / Aider) & CLAUDE.md (Claude Code)
  const sharedGuide = `# CS2 Tactical Studio — Agent Instructions

## Quick Architecture
- **Frontend Workbench (` + '`src/`' + `)**: Browser-native CS2 ` + '`.dem`' + ` 2D replay player, animated Strat Board, and Word-style Markdown Notes Studio (` + '`Tiptap v3`' + `).
- **MkDocs Documentation (` + '`mkdocs-material/data/docs/`' + `)**: Bilingual Chinese (` + '`/`' + `) & English (` + '`/en/`' + `) site with interactive ` + '`.cs2-tactics-embed`' + ` sandboxes, dedicated ` + '`/api/`' + ` schema & skill docs, and ` + '`jieba`' + ` full-text search.
- **Notes Sync Server (` + '`server/notes-sync-server.mjs`' + `)**: Zero-dependency Node REST API (` + '`/api/notes`' + `) for live playbook & image persistence.

## Tactical Analyst Skill (` + '`cs2-tactics-analyst`' + `)
When asked to analyze CS2 match demos (` + '`.dem` / `.cstec.json.gz`' + `), research pro strat lineups, validate ` + '`.strat.json`' + `, or publish tactical Markdown playbooks:
1. Canonical skill: ` + '`.agents/skills/cs2-tactics-analyst/SKILL.md`' + `
2. Mode A (Analyze Demo): ` + '`node .agents/skills/cs2-tactics-analyst/scripts/analyze-demo.mjs --input <file.dem|.cstec.json.gz>`' + ` (strips 17-digit Steam64 IDs automatically)
3. Mode B (Validate Strat): ` + '`node .agents/skills/cs2-tactics-analyst/scripts/validate-strat.mjs <file.strat.json>`' + `
4. Publish Playbook: ` + '`node .agents/skills/cs2-tactics-analyst/scripts/publish-to-studio.mjs --slug <slug> --md <note.md> [--local | --site https://... --token ...]`' + `

## Five-player playbooks
For a demo-based board use node tools/create-round-board.mjs --input match.dem --round 3 --side CT --out lesson.strat.json --outline guide.json. Review both teams and deaths. Fill roles, reading and call, rerun with --annotations guide.json, then validate with --teaching. Keep alternatives as independent practice boards.
Use .agents/skills/cs2-matchboards/SKILL.md for round evidence, utility checks, naming, tags and public verification. Run python3 .agents/skills/cs2-matchboards/scripts/audit.py <boards-directory> --v3 for the full four-map profile.

## Engineering Guardrails
- Keep ` + '`public/demos/*.cstec.json.gz`' + ` anonymized (0 ` + '`7656119\\d{10}`' + ` Steam64 IDs).
- Never commit site-specific personal domains, ICP numbers, or credentials to Git.
- After editing either skill, including files under ` + '`.agents/skills/cs2-tactics-analyst/`' + `, always run ` + '`npm run sync:skills`' + `.
- Verify changes with ` + '`npx tsc --noEmit && npm test`' + `.
`;
  await fs.writeFile(path.join(ROOT, 'AGENTS.md'), sharedGuide, 'utf8');
  await fs.writeFile(
    path.join(ROOT, 'CLAUDE.md'),
    sharedGuide.replace('.agents/skills/cs2-tactics-analyst', '.claude/skills/cs2-tactics-analyst'),
    'utf8'
  );

  return {
    mirrors: SKILL_MIRROR_TARGETS.map((t) => t.relDir),
    extras: [
      '.cursor/rules/cs2-tactics-analyst.mdc',
      '.windsurf/workflows/cs2-tactics-analyst.md',
      '.clinerules/cs2-tactics-analyst.md',
      '.github/copilot-instructions.md',
      'AGENTS.md',
      'CLAUDE.md',
    ],
  };
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isCli) {
  syncAllSkills()
    .then((res) => {
      console.log(`Synced cs2-tactics-analyst and cs2-matchboards across ${res.mirrors.length} platforms + ${res.extras.length} rule/guide files.`);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

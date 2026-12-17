// @ts-ignore - Node built-in used in Vitest only
import fs from 'node:fs/promises';
// @ts-ignore - Node built-in used in Vitest only
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { BUILTIN_STRATS } from '../store/useStudioStore';
// @ts-ignore - JS helper scripts tested directly
import { analyzeReplayDemo, buildMarkdownReview } from '../../.agents/skills/cs2-tactics-analyst/scripts/analyze-demo.mjs';
// @ts-ignore - JS helper scripts tested directly
import { validateStratDocument } from '../../.agents/skills/cs2-tactics-analyst/scripts/validate-strat.mjs';
// @ts-ignore - JS helper scripts tested directly
import { publishRemote } from '../../.agents/skills/cs2-tactics-analyst/scripts/publish-to-studio.mjs';
// @ts-ignore - Node sync server tested directly
import { createNotesSyncServer } from '../../server/notes-sync-server.mjs';

describe('cs2-tactics-analyst Agent Skill Scripts', () => {
  it('analyzes a compressed .cstec.json.gz demo and produces a round-evidenced Markdown draft', async () => {
    const raw = await fs.readFile(path.resolve('public/demos/mirage-real.cstec.json.gz'));
    const demo = JSON.parse(zlib.gunzipSync(raw).toString('utf8'));
    const report = analyzeReplayDemo(demo);

    expect(report.map).toBe('de_mirage');
    expect(report.totalRounds).toBeGreaterThanOrEqual(8);
    expect(report.players.length).toBe(10);
    expect(report.focusPlayer).not.toBeNull();

    const { markdown, suggestedSlug } = buildMarkdownReview(report, './demos/mirage-real.cstec.json.gz');
    expect(suggestedSlug).toContain('mirage');
    expect(markdown).toContain('## 一、选手数据面板');
    expect(markdown).toContain('## 二、回合证据索引');
    expect(markdown).toContain('data-mode="replay"');
  });

  it('validates all 9 built-in strats and rejects out-of-bounds radar coordinates', async () => {
    const mapsMeta = JSON.parse(await fs.readFile(path.resolve('public/maps/metadata.json'), 'utf8'));
    for (const strat of BUILTIN_STRATS) {
      const errs = await validateStratDocument(strat, mapsMeta);
      expect(errs, `Built-in strat ${strat.id} failed validation`).toEqual([]);
    }

    const broken = {
      ...BUILTIN_STRATS[0],
      utilities: [
        {
          ...BUILTIN_STRATS[0].utilities[0],
          to: [99999, 99999, 0],
        },
      ],
    };
    const badErrs: string[] = await validateStratDocument(broken, mapsMeta);
    expect(badErrs.some((e: string) => e.includes('out of 1024x1024'))).toBe(true);
  });

  it('publishes a note and custom strat over HTTP to createNotesSyncServer cleanly', async () => {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'cs2-skill-pub-'));
    try {
      const docsDir = path.join(tmpRoot, 'docs');
      await fs.mkdir(path.join(docsDir, 'cs2'), { recursive: true });
      await fs.writeFile(
        path.join(tmpRoot, 'mkdocs.yml'),
        'site_name: test\nnav:\n  - CS2:\n    - cs2/index.md\n',
        'utf8'
      );

      const server = createNotesSyncServer({
        mkdocsRoot: tmpRoot,
        docsDir,
        mkdocsYml: path.join(tmpRoot, 'mkdocs.yml'),
        token: 'skill-test-token',
        skipBuild: true,
      });

      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const addr = server.address() as { port: number };
      const site = `http://127.0.0.1:${addr.port}`;

      try {
        const customStrat = { ...BUILTIN_STRATS[0], id: 'skill-test-strat' };
        const res = await publishRemote({
          site,
          token: 'skill-test-token',
          slug: 'skill-smoke-test',
          title: 'Skill Smoke Test',
          markdown: '# Skill Smoke Test\n\nValidated remote note publish.',
          stratId: customStrat.id,
          stratJson: JSON.stringify(customStrat),
        });
        expect(res.ok).toBe(true);
        const savedMd = await fs.readFile(path.join(docsDir, 'cs2', 'skill-smoke-test.md'), 'utf8');
        expect(savedMd).toContain('Validated remote note publish.');
        const savedStrat = await fs.readFile(path.join(docsDir, 'assets', 'strats', 'skill-test-strat.strat.json'), 'utf8');
        expect(savedStrat).toContain('skill-test-strat');
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    } finally {
      await fs.rm(tmpRoot, { recursive: true, force: true });
    }
  });

  it('keeps all mainstream AI skill targets in sync with .agents/skills/cs2-tactics-analyst', async () => {
    const mirrorDirs: Array<{ dir: string; prefix: string }> = [
      { dir: 'skills/cs2-tactics-analyst', prefix: 'skills/cs2-tactics-analyst' },
      { dir: '.claude/skills/cs2-tactics-analyst', prefix: '.claude/skills/cs2-tactics-analyst' },
      { dir: '.cursor/skills/cs2-tactics-analyst', prefix: '.cursor/skills/cs2-tactics-analyst' },
      { dir: '.windsurf/skills/cs2-tactics-analyst', prefix: '.windsurf/skills/cs2-tactics-analyst' },
      { dir: '.github/skills/cs2-tactics-analyst', prefix: '.github/skills/cs2-tactics-analyst' },
      { dir: '.roo/skills/cs2-tactics-analyst', prefix: '.roo/skills/cs2-tactics-analyst' },
    ];
    const scripts = ['analyze-demo.mjs', 'validate-strat.mjs', 'publish-to-studio.mjs'];

    for (const scriptName of scripts) {
      const canonicalBytes = await fs.readFile(
        path.resolve(`.agents/skills/cs2-tactics-analyst/scripts/${scriptName}`),
        'utf8'
      );
      for (const m of mirrorDirs) {
        const mirrorBytes = await fs.readFile(path.resolve(`${m.dir}/scripts/${scriptName}`), 'utf8');
        expect(mirrorBytes, `Script drift detected in ${m.dir}/scripts/${scriptName}`).toBe(canonicalBytes);
      }
    }

    for (const m of mirrorDirs) {
      const md = await fs.readFile(path.resolve(`${m.dir}/SKILL.md`), 'utf8');
      expect(md).toContain('name: cs2-tactics-analyst');
      expect(md).toContain('description:');
      expect(md).toContain(m.prefix);
    }

    for (const extraFile of [
      'AGENTS.md',
      'CLAUDE.md',
      '.github/copilot-instructions.md',
      '.cursor/rules/cs2-tactics-analyst.mdc',
      '.windsurf/workflows/cs2-tactics-analyst.md',
      '.clinerules/cs2-tactics-analyst.md',
    ]) {
      const st = await fs.stat(path.resolve(extraFile));
      expect(st.isFile(), `Missing skill companion file ${extraFile}`).toBe(true);
    }

    // Verify depth-3 mirror skill resolveMapsMetaPath() and validateStratDocument()
    // @ts-ignore - JS helper script imported dynamically for standalone test
    const rootSkillMod = await import('../../skills/cs2-tactics-analyst/scripts/validate-strat.mjs');
    const resolvedMeta = rootSkillMod.resolveMapsMetaPath();
    expect(resolvedMeta).toContain('metadata.json');
    const mapsMeta = JSON.parse(await fs.readFile(resolvedMeta, 'utf8'));
    const errs: string[] = await rootSkillMod.validateStratDocument(BUILTIN_STRATS[0], mapsMeta);
    expect(errs).toEqual([]);
  });
});

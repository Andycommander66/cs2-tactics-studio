import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function resolveRepoRoot() {
  const envRoot = process.env.CS2_STUDIO_ROOT;
  if (envRoot && fsSync.existsSync(path.join(envRoot, 'public/maps/metadata.json'))) {
    return path.resolve(envRoot);
  }
  for (const start of [process.cwd(), __dirname]) {
    let dir = path.resolve(start);
    while (true) {
      if (fsSync.existsSync(path.join(dir, 'public/maps/metadata.json'))) {
        return dir;
      }
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  return path.resolve(__dirname, '../../../..');
}

const REPO_ROOT = resolveRepoRoot();

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq > 0) {
      opts[a.slice(2, eq)] = a.slice(eq + 1);
    } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
      opts[a.slice(2)] = argv[++i];
    } else {
      opts[a.slice(2)] = 'true';
    }
  }
  return opts;
}

function classifyBuy(equip) {
  if (equip >= 18500) return 'Full Buy';
  if (equip >= 11500) return 'Half Buy';
  if (equip >= 5500) return 'Force Buy';
  if (equip <= 4200 && equip >= 2000) return 'Pistol / Eco';
  return 'ECO';
}

export function analyzeReplayDemo(demo, focusPlayerQuery = '') {
  const playersMap = new Map();
  for (const p of demo.meta?.players || []) {
    playersMap.set(p.id, {
      id: p.id,
      name: p.name,
      initialSide: p.initialSide || 'CT',
      kills: 0,
      deaths: 0,
      assists: 0,
      headshots: 0,
      damage: 0,
      openingKills: 0,
      openingDeaths: 0,
      flashAssists: 0,
      utilityThrown: 0,
      smokes: 0,
      flashes: 0,
      molotovs: 0,
      hes: 0,
      unusedUtilDeaths: 0,
    });
  }

  const rounds = [];
  for (const r of demo.rounds || []) {
    let firstKillSeen = false;
    let plantSite = null;
    let killsInRound = 0;
    let utilInRound = 0;
    const roundKills = [];
    const deathTickByPid = new Map();

    for (const ev of r.events || []) {
      if (ev.type === 'kill') {
        killsInRound++;
        roundKills.push(ev);
        const att = playersMap.get(ev.attackerId);
        const vic = playersMap.get(ev.victimId);
        const ast = ev.assisterId ? playersMap.get(ev.assisterId) : null;
        if (att && ev.attackerId !== ev.victimId) {
          att.kills++;
          if (ev.headshot) att.headshots++;
          if (!firstKillSeen) {
            att.openingKills++;
            if (vic) vic.openingDeaths++;
            firstKillSeen = true;
          }
        }
        if (vic) {
          vic.deaths++;
          deathTickByPid.set(vic.id, ev.tick);
        }
        if (ast) {
          ast.assists++;
          if (ev.flashAssist) ast.flashAssists++;
        }
      } else if (ev.type === 'hurt' && ev.attackerId && ev.attackerId !== ev.victimId) {
        const att = playersMap.get(ev.attackerId);
        if (att) att.damage += Math.min(100, Math.max(0, Number(ev.damage) || 0));
      } else if (ev.type === 'grenade') {
        utilInRound++;
        const th = playersMap.get(ev.throwerId);
        if (th) {
          th.utilityThrown++;
          if (ev.grenadeType === 'smoke') th.smokes++;
          else if (ev.grenadeType === 'flash') th.flashes++;
          else if (ev.grenadeType === 'molotov' || ev.grenadeType === 'incendiary') th.molotovs++;
          else if (ev.grenadeType === 'he') th.hes++;
        }
      } else if (ev.type === 'bomb_planted' && ev.site) {
        plantSite = ev.site;
      }
    }

    // Check players who died while still carrying unused utility in their last alive frame
    for (const [pid, dTick] of deathTickByPid.entries()) {
      const pStat = playersMap.get(pid);
      if (!pStat) continue;
      let prevAlive = null;
      for (const fr of r.frames || []) {
        const t = Array.isArray(fr) ? fr[0] : fr.t;
        if (t > dTick) break;
        const plist = Array.isArray(fr) ? fr[1] : fr.p;
        const row = plist?.find((tuple) => tuple[0] === pid);
        if (row && (row[11] & 1) !== 0) prevAlive = row;
      }
      if (prevAlive && (prevAlive[13] & 31) !== 0) {
        pStat.unusedUtilDeaths++;
      }
    }

    rounds.push({
      number: r.number,
      score: r.score,
      winner: r.winner,
      reason: r.reason,
      ctEquip: r.economy?.ctEquip || 0,
      tEquip: r.economy?.tEquip || 0,
      ctBuy: classifyBuy(r.economy?.ctEquip || 0),
      tBuy: classifyBuy(r.economy?.tEquip || 0),
      plantSite: plantSite || '-',
      kills: killsInRound,
      utility: utilInRound,
    });
  }

  const totalRounds = Math.max(1, rounds.length);
  const players = Array.from(playersMap.values())
    .map((p) => ({
      ...p,
      kd: +(p.kills / Math.max(1, p.deaths)).toFixed(2),
      adr: Math.round(p.damage / totalRounds),
      hsPct: p.kills ? Math.round((p.headshots / p.kills) * 100) : 0,
    }))
    .sort((a, b) => b.adr - a.adr || b.kills - a.kills);

  const q = (focusPlayerQuery || '').trim().toLowerCase();
  const focusPlayer = q
    ? players.find((p) => p.name.toLowerCase().includes(q)) || players[0] || null
    : players[0] || null;

  return {
    id: demo.id,
    map: demo.meta?.map || 'de_mirage',
    title: demo.title || demo.id,
    totalRounds: rounds.length,
    focusPlayer,
    players,
    rounds,
  };
}

export function buildMarkdownReview(report, demoRelSrc = './demos/my-review.cstec.json.gz') {
  const fp = report.focusPlayer;
  const focusSlug = fp ? `${report.map.replace(/^de_/, '')}-${fp.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : `${report.map.replace(/^de_/, '')}-review`;
  const bestRound = [...report.rounds].sort((a, b) => b.kills + b.utility - (a.kills + a.utility))[0] || report.rounds[0];
  const lines = [];
  lines.push('---');
  lines.push(`title: ${report.map.replace(/^de_/, '').toUpperCase()} 实战复盘报告`);
  lines.push(`map: ${report.map}`);
  lines.push('tags:');
  lines.push('  - cs2');
  lines.push(`  - ${report.map.replace(/^de_/, '')}`);
  lines.push('comments: false');
  lines.push('---\n');
  lines.push(`# ${report.title} · 复盘分析报告\n`);
  if (fp) {
    lines.push(`!!! tip "核心选手焦点：${fp.name}（${fp.initialSide} 起手 · ADR ${fp.adr} · K/D ${fp.kills}/${fp.deaths} · HS ${fp.hsPct}%）"`);
    lines.push(`    开局首杀/首死 **${fp.openingKills} / ${fp.openingDeaths}**，共投掷道具 **${fp.utilityThrown}** 颗（闪光助攻 **${fp.flashAssists}** 次），带雷阵亡 **${fp.unusedUtilDeaths}** 回合。\n`);
  }
  lines.push('## 一、选手数据面板\n');
  lines.push('| 选手 | 初始阵营 | K | D | A | ADR | HS% | 首杀/首死 | 道具 | 带雷阵亡 |');
  lines.push('| --- | --- | ---: | ---: | ---: | ---: | ---: | :---: | ---: | ---: |');
  for (const p of report.players) {
    lines.push(`| ${p.name} | ${p.initialSide} | ${p.kills} | ${p.deaths} | ${p.assists} | ${p.adr} | ${p.hsPct}% | ${p.openingKills}/${p.openingDeaths} | ${p.utilityThrown} | ${p.unusedUtilDeaths} |`);
  }
  lines.push('\n## 二、回合证据索引\n');
  lines.push('| 回合 | 比分 | 胜方 / 结束方式 | 包点 | CT/T 经济分级 | 击杀 / 道具 | 直达工作台 |');
  lines.push('| :---: | :---: | --- | :---: | --- | :---: | --- |');
  for (const r of report.rounds) {
    lines.push(`| R${r.number} | ${r.score[0]}:${r.score[1]} | ${r.winner} (${r.reason}) | ${r.plantSite} | ${r.ctBuy} / ${r.tBuy} | ${r.kills}K · ${r.utility}U | [回看 R${r.number}](./tactics.md?mode=replay&src=${encodeURIComponent(demoRelSrc)}&round=${r.number}) |`);
  }
  if (bestRound) {
    lines.push('\n## 三、关键回合 2D 复盘沙盘\n');
    lines.push(`<div class="cs2-tactics-embed"`);
    lines.push(`     data-mode="replay"`);
    lines.push(`     data-src="${demoRelSrc}"`);
    lines.push(`     data-round="${bestRound.number}"`);
    lines.push(`     data-style="official"`);
    lines.push(`     data-height="600px"></div>\n`);
  }
  return { markdown: lines.join('\n'), suggestedSlug: focusSlug };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const input = opts.input;
  if (!input) {
    console.error('Usage: node analyze-demo.mjs --input <file.dem|file.cstec.json(.gz)> [--player <name>] [--convert-out <out.cstec.json.gz>] [--out-json <stats.json>] [--out-md <draft.md>]');
    process.exit(1);
  }

  let demoObj;
  const absIn = path.resolve(input);
  if (absIn.toLowerCase().endsWith('.dem')) {
    const tmpOut = path.resolve(opts['convert-out'] || `${absIn}.cstec.json`);
    const baseJson = tmpOut.endsWith('.gz') ? tmpOut.slice(0, -3) : tmpOut;
    const convertScript = path.join(REPO_ROOT, 'tools', 'convert-demo.mjs');
    const args = [convertScript, absIn, `--out=${baseJson}`, `--max-rounds=${opts['max-rounds'] || 12}`, '--sample=12', '--gzip'];
    execFileSync(process.execPath, args, { stdio: 'inherit' });
    const gzPath = `${baseJson}.gz`;
    demoObj = JSON.parse(zlib.gunzipSync(await fs.readFile(gzPath)).toString('utf8'));
    if (!opts['convert-out']) {
      await fs.unlink(baseJson).catch(() => {});
      await fs.unlink(gzPath).catch(() => {});
    } else if (baseJson !== gzPath) {
      await fs.unlink(baseJson).catch(() => {});
    }
  } else if (absIn.toLowerCase().endsWith('.gz')) {
    demoObj = JSON.parse(zlib.gunzipSync(await fs.readFile(absIn)).toString('utf8'));
  } else {
    demoObj = JSON.parse(await fs.readFile(absIn, 'utf8'));
  }

  const report = analyzeReplayDemo(demoObj, opts.player || '');
  const relSrc = opts['embed-src'] || `./demos/${path.basename(opts['convert-out'] || absIn)}`;
  const { markdown } = buildMarkdownReview(report, relSrc);

  if (opts['out-json']) {
    await fs.writeFile(path.resolve(opts['out-json']), JSON.stringify(report, null, 2), 'utf8');
  } else {
    console.log(JSON.stringify(report, null, 2));
  }
  if (opts['out-md']) {
    await fs.writeFile(path.resolve(opts['out-md']), markdown, 'utf8');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

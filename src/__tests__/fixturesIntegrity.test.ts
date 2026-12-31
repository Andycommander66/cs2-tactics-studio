import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { MAP_FORMATIONS } from '../data/formations';
import { CS_MAPS, MAP_LIST } from '../data/maps';
import { PRO_LINEUPS } from '../data/proLineups';
import { BUILTIN_STRATS } from '../store/useStudioStore';
import { worldToRadar } from '../engine/CoordMapper';
import { formatCalloutText, layoutCalloutLabels } from '../engine/ReplayRenderer';
import type { ReplayDemo } from '../types/replay';

describe('Static Fixtures, 9 Maps, PNG Assets, 9 Strats & 36+ Pro Lineups Integrity', () => {
  it('verifies every PNG radar, vector map, and icon in public/maps/ decodes intact without truncation', () => {
    const mapsDir = path.resolve('public/maps');
    const walkPngs = (dir: string): string[] => {
      const out: string[] = [];
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, ent.name);
        if (ent.isDirectory()) out.push(...walkPngs(p));
        else if (ent.name.endsWith('.png')) out.push(p);
      }
      return out;
    };

    const pngFiles = walkPngs(mapsDir);
    expect(pngFiles.length).toBeGreaterThanOrEqual(33); // 12 radars + 12 vectors + 9 icons

    const hasIend = (bytes: Uint8Array): boolean => {
      for (let i = Math.max(0, bytes.length - 64); i <= bytes.length - 4; i++) {
        if (bytes[i] === 0x49 && bytes[i + 1] === 0x45 && bytes[i + 2] === 0x4e && bytes[i + 3] === 0x44) {
          return true;
        }
      }
      return false;
    };

    for (const file of pngFiles) {
      const buf = fs.readFileSync(file);
      expect(hasIend(buf), `${file} missing IEND trailer`).toBe(true);
      const png = PNG.sync.read(buf);
      if (file.includes(`${path.sep}icons${path.sep}`)) {
        expect(png.width).toBe(512);
        expect(png.height).toBe(512);
      } else {
        expect(png.width).toBe(1024);
        expect(png.height).toBe(1024);
      }
    }
  });

  it('verifies all compressed .cstec.json.gz demo fixtures in public/demos/ cover 9 maps with zero SteamID leaks', () => {
    const demosDir = path.resolve('public/demos');
    const files = fs.readdirSync(demosDir);
    const gzFiles = files.filter((f) => f.endsWith('.cstec.json.gz'));
    const rawJsonFiles = files.filter((f) => f.endsWith('.cstec.json'));

    expect(rawJsonFiles).toHaveLength(0);
    expect(gzFiles.length).toBeGreaterThanOrEqual(9);

    const demoMapSet = new Set<string>();
    for (const file of gzFiles) {
      const buf = fs.readFileSync(path.join(demosDir, file));
      const rawJson = zlib.gunzipSync(buf).toString('utf8');
      expect(/7656119\d{10}/.test(rawJson), `Steam64 ID leaked in ${file}`).toBe(false);
      const demo = JSON.parse(rawJson) as ReplayDemo;
      expect(demo.version).toBe(1);
      expect(CS_MAPS[demo.meta.map]).toBeDefined();
      demoMapSet.add(demo.meta.map);
      expect(demo.rounds.length).toBeGreaterThanOrEqual(8);
      for (const r of demo.rounds) {
        expect(r.frames.length).toBeGreaterThan(0);
        for (const ev of r.events) {
          if (ev.type === 'bomb_planted') {
            expect(['A', 'B']).toContain(ev.site);
          }
        }
      }
    }
    for (const m of MAP_LIST) {
      expect(demoMapSet.has(m.id), `missing real .cstec.json.gz fixture for ${m.id}`).toBe(true);
    }
  });

  it('verifies all 9 built-in strats, 18 map formations, bombsite boxes, and 36+ pro lineups', () => {
    expect(BUILTIN_STRATS).toHaveLength(9);
    const stratMapSet = new Set(BUILTIN_STRATS.map((s) => s.map));
    for (const m of MAP_LIST) {
      expect(stratMapSet.has(m.id), `missing built-in strat for ${m.id}`).toBe(true);
    }
    for (const st of BUILTIN_STRATS) {
      const m = CS_MAPS[st.map];
      expect(m).toBeDefined();
      expect(st.actors).toHaveLength(5);
      expect(st.phases.length).toBeGreaterThanOrEqual(2);
      for (const l of st.lineups) {
        const [rx, ry] = worldToRadar(l.to[0], l.to[1], m);
        expect(rx).toBeGreaterThan(20);
        expect(rx).toBeLessThan(1004);
        expect(ry).toBeGreaterThan(20);
        expect(ry).toBeLessThan(1004);
        expect(l.imageUrl).toMatch(/^data:image\/svg\+xml/);
      }
    }

    let totalProLineups = 0;
    for (const m of MAP_LIST) {
      expect(m.sites).toHaveLength(2);
      for (const site of m.sites) {
        expect(site.rx).toBeGreaterThan(50);
        expect(site.rx).toBeLessThan(980);
        expect(site.ry).toBeGreaterThan(50);
        expect(site.ry).toBeLessThan(980);
        expect(site.box).toBeDefined();
      }
      expect(MAP_FORMATIONS[m.id]).toHaveLength(2);
      const lineups = PRO_LINEUPS[m.id];
      expect(lineups.length).toBeGreaterThanOrEqual(4);
      totalProLineups += lineups.length;
      for (const l of lineups) {
        const [rx1, ry1] = worldToRadar(l.from[0], l.from[1], m);
        const [rx2, ry2] = worldToRadar(l.to[0], l.to[1], m);
        expect(rx1).toBeGreaterThan(20);
        expect(ry1).toBeGreaterThan(20);
        expect(rx2).toBeLessThan(1004);
        expect(ry2).toBeLessThan(1004);
        expect(l.imageUrl).toMatch(/^data:image\/svg\+xml/);
      }
    }
    expect(totalProLineups).toBeGreaterThanOrEqual(36);
  });

  it('verifies all 58 official CS2 SVGs exist and real demos include grenade flight paths', async () => {
    const { CS2_ICON_KEYS } = await import('../data/cs2IconMeta');
    expect(CS2_ICON_KEYS.length).toBeGreaterThanOrEqual(55);
    const iconsDir = path.resolve('public/icons/cs2');
    for (const key of CS2_ICON_KEYS) {
      const p = path.join(iconsDir, `${key}.svg`);
      expect(fs.existsSync(p), `Missing CS2 SVG icon: ${key}.svg`).toBe(true);
      const raw = fs.readFileSync(p, 'utf8');
      expect(raw.includes('<svg')).toBe(true);
    }

    const demosDir = path.resolve('public/demos');
    for (const gzName of ['real-match.cstec.json.gz', 'mirage-real.cstec.json.gz', 'nuke-real.cstec.json.gz', 'train-real.cstec.json.gz']) {
      const gzBuf = fs.readFileSync(path.join(demosDir, gzName));
      const demo = JSON.parse(zlib.gunzipSync(gzBuf).toString('utf8')) as ReplayDemo;
      let withPath = 0;
      for (const r of demo.rounds) {
        for (const ev of r.events) {
          if (ev.type === 'grenade' && ev.path && ev.path.length >= 2) withPath++;
        }
      }
      expect(withPath, `Expected real projectile paths in ${gzName}`).toBeGreaterThan(10);
    }
  });

  it('verifies vector radar contrast clarity and prevents false-positive color flood', () => {
    const mapsDir = path.resolve('public/maps');
    const vecDir = path.join(mapsDir, 'vector');
    const vecFiles = fs.readdirSync(vecDir).filter((f) => f.endsWith('_vector.png'));
    expect(vecFiles).toHaveLength(12);

    for (const file of vecFiles) {
      const baseName = file.replace(/_vector\.png$/, '_radar.png');
      const official = PNG.sync.read(fs.readFileSync(path.join(mapsDir, baseName)));
      const vector = PNG.sync.read(fs.readFileSync(path.join(vecDir, file)));

      let playCount = 0;
      let playLumSum = 0;
      let voidCount = 0;
      let voidLumSum = 0;
      let brightRedOrangeCount = 0;

      for (let i = 0; i < official.width * official.height; i++) {
        const idx = i * 4;
        const a = official.data[idx + 3];
        const vr = vector.data[idx];
        const vg = vector.data[idx + 1];
        const vb = vector.data[idx + 2];
        const vLum = 0.2126 * vr + 0.7152 * vg + 0.0722 * vb;

        if (a >= 40) {
          playCount++;
          playLumSum += vLum;
          if (vr > 190 && vg < 130 && vb < 100) brightRedOrangeCount++;
        } else {
          voidCount++;
          voidLumSum += vLum;
        }
      }

      const meanPlayLum = playLumSum / Math.max(1, playCount);
      const meanVoidLum = voidLumSum / Math.max(1, voidCount);
      const orangeShare = brightRedOrangeCount / Math.max(1, playCount);

      expect(meanPlayLum, `${file} playable luminance`).toBeGreaterThanOrEqual(28);
      expect(meanPlayLum, `${file} playable luminance`).toBeLessThanOrEqual(115);
      expect(meanPlayLum - meanVoidLum, `${file} floor-vs-void contrast`).toBeGreaterThanOrEqual(16);
      expect(orangeShare, `${file} red-orange flood check`).toBeLessThan(0.04);

      if (file === 'de_dust2_vector.png') {
        let boxTotal = 0;
        let yellowBorderCount = 0;
        for (let y = 860; y <= 970; y++) {
          for (let x = 280; x <= 500; x++) {
            const idx = (y * vector.width + x) * 4;
            boxTotal++;
            const vr = vector.data[idx];
            const vg = vector.data[idx + 1];
            const vb = vector.data[idx + 2];
            if (vr > 180 && vg > 130 && vb < 90) yellowBorderCount++;
          }
        }
        expect(yellowBorderCount / Math.max(1, boxTotal), 'Dust2 T spawn crisp 2px outline check').toBeLessThan(0.12);
      }
    }
  });

  it('verifies every callout across all 9 maps lands directly on official playable radar geometry', () => {
    const mapsDir = path.resolve('public/maps');
    const radarCache = new Map<string, ReturnType<typeof PNG.sync.read>>();
    const loadRadar = (rel: string) => {
      if (!radarCache.has(rel)) {
        const fileName = rel.replace(/^\.\/maps\//, '');
        radarCache.set(rel, PNG.sync.read(fs.readFileSync(path.join(mapsDir, fileName))));
      }
      return radarCache.get(rel)!;
    };

    const validKinds = new Set(['spawn', 'site', 'major', 'minor']);
    for (const m of MAP_LIST) {
      const upper = loadRadar(m.officialRadar);
      const lower = m.hasLower && m.officialLowerRadar ? loadRadar(m.officialLowerRadar) : upper;
      const seenIds = new Set<string>();

      for (const c of m.callouts) {
        expect(seenIds.has(c.id), `${m.id} duplicate callout id: ${c.id}`).toBe(false);
        seenIds.add(c.id);
        expect(c.zh.trim().length, `${m.id}:${c.id} empty zh`).toBeGreaterThan(0);
        expect(c.en.trim().length, `${m.id}:${c.id} empty en`).toBeGreaterThan(0);
        expect(validKinds.has(c.kind || 'major'), `${m.id}:${c.id} invalid kind`).toBe(true);

        const img = c.floor === 'lower' ? lower : upper;
        const cx = Math.round(c.rx);
        const cy = Math.round(c.ry);
        expect(cx >= 0 && cx < img.width && cy >= 0 && cy < img.height, `${m.id}:${c.id} out of bounds`).toBe(true);
        const alpha = img.data[(cy * img.width + cx) * 4 + 3];
        expect(alpha, `${m.id}:${c.id} (${c.rx}, ${c.ry}) direct pixel off playable floor`).toBeGreaterThanOrEqual(40);
      }
      expect(seenIds.has('t_spawn'), `${m.id} missing t_spawn`).toBe(true);
      expect(seenIds.has('ct_spawn'), `${m.id} missing ct_spawn`).toBe(true);
    }
  });

  it('includes iconic 说书人NANDE callouts and renders zero overlapping labels across zoom levels', () => {
    const required: Record<string, string[]> = {
      de_mirage: ['沙发贴墙/玩机器', '三明治', 'Ropz', '匪跳', '警亭', '黑屋', '狗洞'],
      de_dust2: ['L位/右八十', 'Goose/狙位', '狗洞', '后花园', '脚手架', '黄车'],
      de_inferno: ['讲台/神父位', '石板', '草车', '马棚', '黄墙', '棺材'],
      de_anubis: ['一柱/Yekindar', '凹槽/Jame', '爆头位/Niko', '断桥/缺口', '加勒比'],
      de_ancient: ['甜甜圈', '猎豹房', '阳光房', '底线', '一道凹槽'],
      de_train: ['奥拉夫', '红楼梯', '绿通', '老三楼下', '一道/油罐车'],
      de_nuke: ['控制室/玻璃房', '水箱/山上', '组合箱/glaive', '单门/死门', '双门/活门'],
    };

    for (const [mapId, names] of Object.entries(required)) {
      const m = CS_MAPS[mapId as keyof typeof CS_MAPS];
      const zhSet = new Set(m.callouts.map((c) => c.zh));
      for (const name of names) {
        expect(zhSet.has(name), `${mapId} missing callout ${name}`).toBe(true);
      }
    }

    expect(formatCalloutText({ id: 'goose', en: 'Goose', zh: 'Goose/狙位', rx: 0, ry: 0, kind: 'minor' }, 'bilingual')).toBe('Goose · 狙位');
    expect(formatCalloutText({ id: 'vip', en: 'VIP', zh: 'VIP', rx: 0, ry: 0, kind: 'major' }, 'bilingual')).toBe('VIP');
    expect(formatCalloutText({ id: 't_spawn', en: 'T Spawn', zh: 'T/匪家', rx: 0, ry: 0, kind: 'spawn' }, 'bilingual')).toBe('T Spawn · 匪家');

    for (const m of MAP_LIST) {
      const floors = m.hasLower ? (['upper', 'lower'] as const) : (['upper'] as const);
      for (const floor of floors) {
        for (const lang of ['zh', 'bilingual'] as const) {
          for (const zoom of [1.0, 1.6, 2.8]) {
            const labels = layoutCalloutLabels(m.callouts, {
              hasLower: m.hasLower,
              floorMode: m.hasLower ? 'split' : 'upper',
              panelFloor: floor,
              calloutLang: lang,
              zoom,
            });
            for (let i = 0; i < labels.length; i++) {
              for (let j = i + 1; j < labels.length; j++) {
                const a = labels[i];
                const b = labels[j];
                const overlaps =
                  a.boxX < b.boxX + b.boxW &&
                  a.boxX + a.boxW > b.boxX &&
                  a.boxY < b.boxY + b.boxH &&
                  a.boxY + a.boxH > b.boxY;
                expect(
                  overlaps,
                  `${m.id}[${floor}] ${lang} z=${zoom}: overlap between "${a.text}" and "${b.text}"`
                ).toBe(false);
              }
            }
          }
        }
      }
    }
  });
});

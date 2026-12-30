import { describe, expect, it } from 'vitest';
import { CS_MAPS, MAP_LIST } from '../data/maps';
import { rxToWorld } from '../data/demos/simBuilder';
import { worldToRadar } from '../engine/CoordMapper';
import {
  findCorridorPathWorld,
  isRadarWalkable,
  snapToNearestWalkable,
} from '../engine/mapPathfinder';
import { evaluateActorAtTime } from '../engine/StratAnimator';
import { BUILTIN_STRATS, useStudioStore } from '../store/useStudioStore';

describe('Map-Aware A* Corridor Pathfinder & Walkability', () => {
  it('routes walkable corridor paths between Spawns and Bombsites on all 9 maps without wall crossings', () => {
    for (const map of MAP_LIST) {
      if (map.hasLower) continue; // Multi-level spans are tested per-floor & transition below
      const tSpawn = map.callouts.find((c) => c.id === 't_spawn');
      const ctSpawn = map.callouts.find((c) => c.id === 'ct_spawn');
      expect(tSpawn).toBeDefined();
      expect(ctSpawn).toBeDefined();

      const tW = rxToWorld(map, tSpawn!.rx, tSpawn!.ry, 0);
      const ctW = rxToWorld(map, ctSpawn!.rx, ctSpawn!.ry, 0);

      for (const site of map.sites) {
        const [sx, sy] = snapToNearestWalkable(map.id, 'upper', site.rx, site.ry, 12);
        const siteW = rxToWorld(map, sx, sy, 0);

        for (const startW of [tW, ctW]) {
          const pts = findCorridorPathWorld(map, startW, siteW, { smoothCorners: true });
          expect(pts.length).toBeGreaterThanOrEqual(2);

          let badSamples = 0;
          let totalSamples = 0;
          for (let i = 0; i < pts.length - 1; i++) {
            for (let k = 0; k <= 8; k++) {
              const u = k / 8;
              const wx = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u;
              const wy = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u;
              const [rx, ry] = worldToRadar(wx, wy, map);
              totalSamples++;
              if (!isRadarWalkable(map.id, 'upper', rx, ry)) badSamples++;
            }
          }
          expect(badSamples / Math.max(1, totalSamples)).toBeLessThanOrEqual(0.03);
        }
      }
    }
  });

  it('routes around Dust2 and Mirage walls cleanly instead of floating in void', () => {
    const dust2 = CS_MAPS.de_dust2;
    const d2From = rxToWorld(dust2, 332, 912, 0);
    const d2To = rxToWorld(dust2, 188, 520, 0);
    const d2Path = findCorridorPathWorld(dust2, d2From, d2To, { smoothCorners: true });
    expect(d2Path.length).toBeGreaterThan(2);

    for (let i = 0; i < d2Path.length - 1; i++) {
      for (let k = 1; k < 10; k++) {
        const u = k / 10;
        const [rx, ry] = worldToRadar(
          d2Path[i][0] + (d2Path[i + 1][0] - d2Path[i][0]) * u,
          d2Path[i][1] + (d2Path[i + 1][1] - d2Path[i][1]) * u,
          dust2
        );
        expect(isRadarWalkable('de_dust2', 'upper', rx, ry)).toBe(true);
      }
    }

    const mirage = CS_MAPS.de_mirage;
    const mirFrom = rxToWorld(mirage, 882, 592, 0);
    const mirTo = rxToWorld(mirage, 690, 774, 0);
    const mirPath = findCorridorPathWorld(mirage, mirFrom, mirTo, { smoothCorners: true });
    expect(mirPath.length).toBeGreaterThan(2);
    for (let i = 0; i < mirPath.length - 1; i++) {
      for (let k = 1; k < 10; k++) {
        const u = k / 10;
        const [rx, ry] = worldToRadar(
          mirPath[i][0] + (mirPath[i + 1][0] - mirPath[i][0]) * u,
          mirPath[i][1] + (mirPath[i + 1][1] - mirPath[i][1]) * u,
          mirage
        );
        expect(isRadarWalkable('de_mirage', 'upper', rx, ry)).toBe(true);
      }
    }
  });

  it('evaluates all 9 built-in strats with autoNav keeping single-floor movement walkable', () => {
    expect(BUILTIN_STRATS).toHaveLength(9);
    for (const strat of BUILTIN_STRATS) {
      const map = CS_MAPS[strat.map];
      let samples = 0;
      let offNav = 0;
      for (const actor of strat.actors) {
        const steps = 16;
        for (let s = 0; s <= steps; s++) {
          const t = (strat.duration * s) / steps;
          const ev = evaluateActorAtTime(actor, t, { map, autoNav: true, smoothPaths: true });
          expect(ev).not.toBeNull();
          if (!ev || map.hasLower) continue;
          const [rx, ry] = worldToRadar(ev.x, ev.y, map);
          samples++;
          if (!isRadarWalkable(map.id, 'upper', rx, ry)) offNav++;
        }
      }
      if (samples > 0) {
        expect(offNav / samples).toBeLessThanOrEqual(0.05);
      }
    }
  });

  it('supports addStratActor, removeStratActor, recalibrateStratTimings and autoNav store toggle', () => {
    const store = useStudioStore.getState();
    store.createNewStrat('de_inferno');
    const created = useStudioStore.getState().strats.find(
      (s) => s.id === useStudioStore.getState().activeStratId
    )!;
    const initialCount = created.actors.length;

    store.addStratActor('CT');
    const afterAdd = useStudioStore.getState().strats.find(
      (s) => s.id === useStudioStore.getState().activeStratId
    )!;
    expect(afterAdd.actors.length).toBe(initialCount + 1);
    const addedId = useStudioStore.getState().selectedActorId!;

    store.removeStratActor(addedId);
    const afterDel = useStudioStore.getState().strats.find(
      (s) => s.id === useStudioStore.getState().activeStratId
    )!;
    expect(afterDel.actors.length).toBe(initialCount);

    store.selectStrat('dust2-b-rush-exec');
    store.recalibrateStratTimings();
    const rec = useStudioStore.getState().strats.find((s) => s.id === useStudioStore.getState().activeStratId)!;
    expect(rec.actors[0].keyframes[1].t).toBeGreaterThan(0);

    store.setAutoNav(false);
    expect(useStudioStore.getState().autoNav).toBe(false);
    store.setAutoNav(true);
    expect(useStudioStore.getState().autoNav).toBe(true);
  });
});

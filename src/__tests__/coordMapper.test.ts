import { describe, expect, it } from 'vitest';
import { CS_MAPS, MAP_LIST } from '../data/maps';
import {
  getEntityFloor,
  radarToWorld,
  stageToWorld,
  worldToRadar,
  worldToStage,
} from '../engine/CoordMapper';
import { layoutCalloutLabels } from '../engine/ReplayRenderer';

describe('CoordMapper', () => {
  it('round-trips world <-> radar coordinates across all 7 active maps', () => {
    expect(MAP_LIST).toHaveLength(9);
    for (const map of MAP_LIST) {
      for (const site of map.sites) {
        const [wx, wy] = radarToWorld(site.rx, site.ry, map);
        const [rx2, ry2] = worldToRadar(wx, wy, map);
        expect(rx2).toBeCloseTo(site.rx, 4);
        expect(ry2).toBeCloseTo(site.ry, 4);
      }
    }
  });

  it('splits multi-level Z altitude accurately for de_nuke and de_train', () => {
    const nuke = CS_MAPS.de_nuke;
    expect(getEntityFloor(-380, nuke)).toBe('upper');
    expect(getEntityFloor(-760, nuke)).toBe('lower');

    const train = CS_MAPS.de_train;
    expect(getEntityFloor(120, train)).toBe('upper');
    expect(getEntityFloor(-240, train)).toBe('lower');

    const vertigo = CS_MAPS.de_vertigo;
    expect(getEntityFloor(11800, vertigo)).toBe('upper');
    expect(getEntityFloor(11500, vertigo)).toBe('lower');

    const mirage = CS_MAPS.de_mirage;
    expect(getEntityFloor(-999, mirage)).toBe('upper');
  });

  it('handles world <-> stage transforms in split, overlay, upper, and lower floor modes', () => {
    const nuke = CS_MAPS.de_nuke;
    const [bx, by] = radarToWorld(590, 528, nuke);
    const lowerZ = -760;

    // In split mode, lower level shifts by map.size + 36 = 1060px on X
    const splitSt = worldToStage(bx, by, lowerZ, nuke, 'split');
    expect(splitSt.floor).toBe('lower');
    expect(splitSt.sx).toBeCloseTo(590 + 1024 + 36, 3);
    expect(splitSt.sy).toBeCloseTo(528, 3);
    const splitBack = stageToWorld(splitSt.sx, splitSt.sy, nuke, 'split');
    expect(splitBack.floor).toBe('lower');
    expect(splitBack.x).toBeCloseTo(bx, 2);
    expect(splitBack.y).toBeCloseTo(by, 2);

    // In overlay mode, lower sits on same panel but dimmed
    const overlaySt = worldToStage(bx, by, lowerZ, nuke, 'overlay');
    expect(overlaySt.sx).toBeCloseTo(590, 3);
    expect(overlaySt.dimmed).toBe(true);

    // Upper-only dims lower, lower-only dims upper
    expect(worldToStage(bx, by, lowerZ, nuke, 'upper').dimmed).toBe(true);
    expect(worldToStage(bx, by, -350, nuke, 'lower').dimmed).toBe(true);
  });

  it('keeps callout labels readable under extreme short-viewport screenScale and applies LOD', () => {
    const dust2 = CS_MAPS.de_dust2;
    const zoomedShort = layoutCalloutLabels(dust2.callouts, {
      hasLower: Boolean(dust2.hasLower),
      floorMode: 'upper',
      panelFloor: 'upper',
      calloutLang: 'zh',
      screenScale: 0.81,
    });
    expect(zoomedShort.length).toBeGreaterThan(0);
    const siteLabel = zoomedShort.find((l) => l.isSite);
    expect(siteLabel).toBeDefined();
    expect(siteLabel!.fontSize * 0.81).toBeGreaterThanOrEqual(9.5);

    const tinyOverview = layoutCalloutLabels(dust2.callouts, {
      hasLower: Boolean(dust2.hasLower),
      floorMode: 'upper',
      panelFloor: 'upper',
      calloutLang: 'zh',
      screenScale: 0.24,
    });
    expect(tinyOverview.every((l) => l.isSite || l.isTSpawn || l.isCTSpawn)).toBe(true);
    expect(tinyOverview.some((l) => l.isSite)).toBe(true);
  });
});

import type { MapId } from '../types/map';

export interface StaticDemoCatalogItem {
  id: string;
  url: string;
  title: string;
  map: MapId;
}

export const STATIC_DEMO_CATALOG: StaticDemoCatalogItem[] = [
  {
    id: 'dust2-real-match',
    url: './demos/real-match.cstec.json.gz',
    title: 'Dust2 实战复盘 (天梯 10 Rounds)',
    map: 'de_dust2',
  },
  {
    id: 'mirage-real-match',
    url: './demos/mirage-real.cstec.json.gz',
    title: 'Mirage 实战复盘 (赛事 10 Rounds)',
    map: 'de_mirage',
  },
  {
    id: 'nuke-real-match',
    url: './demos/nuke-real.cstec.json.gz',
    title: 'Nuke 实战复盘 (上下层 10 Rounds)',
    map: 'de_nuke',
  },
  {
    id: 'inferno-real-match',
    url: './demos/inferno-real.cstec.json.gz',
    title: 'Inferno 实战复盘 (10 Rounds)',
    map: 'de_inferno',
  },
  {
    id: 'ancient-real-match',
    url: './demos/ancient-real.cstec.json.gz',
    title: 'Ancient 实战复盘 (10 Rounds)',
    map: 'de_ancient',
  },
  {
    id: 'anubis-pro-match',
    url: './demos/anubis-pro.cstec.json.gz',
    title: 'Anubis 实战复盘 (10 Rounds)',
    map: 'de_anubis',
  },
  {
    id: 'train-real-match',
    url: './demos/train-real.cstec.json.gz',
    title: 'Train 实战复盘 (8 Rounds)',
    map: 'de_train',
  },
  {
    id: 'vertigo-real-match',
    url: './demos/vertigo-real.cstec.json.gz',
    title: 'Vertigo 实战复盘 (上下层 Wingman 10 Rounds)',
    map: 'de_vertigo',
  },
  {
    id: 'overpass-real-match',
    url: './demos/overpass-real.cstec.json.gz',
    title: 'Overpass 实战复盘 (Wingman 10 Rounds)',
    map: 'de_overpass',
  },
];

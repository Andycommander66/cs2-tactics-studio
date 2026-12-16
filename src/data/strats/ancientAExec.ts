import type { StratDocument } from '../../types/strat';
import { generateAimDiagramDataUrl } from '../../utils/aimCardSvg';
import { rxToWorld } from '../demos/simBuilder';
import { CS_MAPS } from '../maps';

const M = CS_MAPS.de_ancient;
const W = (rx: number, ry: number, z = 0) => rxToWorld(M, rx, ry, z);

/**
 * Ancient A-Main + Donut Split Execute
 */
export const ANCIENT_A_EXEC_STRAT: StratDocument = {
  version: 1,
  id: 'ancient-a-exec',
  title: 'Ancient A 大厅 + 甜甜圈夹击爆弹',
  map: 'de_ancient',
  side: 'T',
  duration: 28,
  description:
    '2/3号抢控中路并顺势清黑屋进甜甜圈；1/4/5号集结 A 大厅投掷 CT、神庙与甜甜圈烟雾后两路同步夹击 A 包点。',
  phases: [
    {
      id: 'anc-p1',
      title: '1. 中路控图与 A 大厅落位 (0–9s)',
      start: 0,
      end: 9,
      note: '2/3号投中路道具抢占黑屋门口控制权；1/4/5号前往 A 大厅集结准备 A 区爆弹道具。',
    },
    {
      id: 'anc-p2',
      title: '2. 神庙+警家烟与红房火 (9–16s)',
      start: 9,
      end: 16,
      note: '封死神庙门与 CT 高架回防路线，同时烧掉甜甜圈口及包点大箱后防位。',
    },
    {
      id: 'anc-p3',
      title: '3. 甜甜圈/A 大双线夹击下包 (16–28s)',
      start: 16,
      end: 28,
      note: '中路队友突破甜甜圈，配合 A 大过点闪全面占领 A 包点并下包守神庙回防。',
    },
  ],
  actors: [
    {
      id: 'anc-t1',
      side: 'T',
      slot: 1,
      label: '1号 · A 大厅主突破',
      keyframes: [
        { t: 0, x: W(512, 856)[0], y: W(512, 856)[1], z: 0 },
        { t: 8, x: W(254, 492)[0], y: W(254, 492)[1], z: 0 },
        { t: 16, x: W(260, 384)[0], y: W(260, 384)[1], z: 0 },
        { t: 23, x: W(310, 267)[0], y: W(310, 267)[1], z: 0, yaw: 45 },
      ],
    },
    {
      id: 'anc-t2',
      side: 'T',
      slot: 2,
      label: '2号 · 中路转甜甜圈',
      keyframes: [
        { t: 0, x: W(534, 864)[0], y: W(534, 864)[1], z: 0 },
        { t: 8, x: W(510, 466)[0], y: W(510, 466)[1], z: 0 },
        { t: 16, x: W(442, 412)[0], y: W(442, 412)[1], z: 0 },
        { t: 23, x: W(336, 368)[0], y: W(336, 368)[1], z: 0, yaw: 140 },
      ],
    },
    {
      id: 'anc-t3',
      side: 'T',
      slot: 3,
      label: '3号 · 黑屋牵制 / 补枪',
      keyframes: [
        { t: 0, x: W(548, 846)[0], y: W(548, 846)[1], z: 0 },
        { t: 9, x: W(516, 488)[0], y: W(516, 488)[1], z: 0 },
        { t: 17, x: W(490, 398)[0], y: W(490, 398)[1], z: 0 },
        { t: 24, x: W(336, 387)[0], y: W(336, 387)[1], z: 0, yaw: 110 },
      ],
    },
    {
      id: 'anc-t4',
      side: 'T',
      slot: 4,
      label: '4号 · 神庙烟 / 下包',
      keyframes: [
        { t: 0, x: W(524, 878)[0], y: W(524, 878)[1], z: 0 },
        { t: 8, x: W(236, 520)[0], y: W(236, 520)[1], z: 0 },
        { t: 16, x: W(244, 424)[0], y: W(244, 424)[1], z: 0 },
        { t: 24, x: W(296, 286)[0], y: W(296, 286)[1], z: 0, yaw: 90 },
      ],
    },
    {
      id: 'anc-t5',
      side: 'T',
      slot: 5,
      label: '5号 · A 大反清闪断后',
      keyframes: [
        { t: 0, x: W(502, 876)[0], y: W(502, 876)[1], z: 0 },
        { t: 9, x: W(268, 560)[0], y: W(268, 560)[1], z: 0 },
        { t: 18, x: W(246, 477)[0], y: W(246, 477)[1], z: 0, yaw: 85 },
      ],
    },
  ],
  utilities: [
    {
      id: 'anc-u-temple',
      type: 'smoke',
      actorId: 'anc-t4',
      tThrow: 9.5,
      flightSec: 2.2,
      durationSec: 18,
      from: W(236, 520),
      to: W(306, 224),
      label: '神庙口烟 (Temple)',
    },
    {
      id: 'anc-u-ct',
      type: 'smoke',
      actorId: 'anc-t5',
      tThrow: 10.0,
      flightSec: 2.3,
      durationSec: 18,
      from: W(268, 560),
      to: W(352, 238),
      label: 'CT 回防高台烟',
    },
    {
      id: 'anc-u-box-molo',
      type: 'molotov',
      actorId: 'anc-t1',
      tThrow: 12.0,
      flightSec: 1.5,
      durationSec: 7,
      from: W(254, 492),
      to: W(258, 302),
      label: 'A 包点大箱清点伙',
    },
    {
      id: 'anc-u-flash',
      type: 'flash',
      actorId: 'anc-t5',
      tThrow: 14.5,
      flightSec: 1.1,
      durationSec: 0.6,
      from: W(252, 474),
      to: W(266, 360),
      label: 'A 大树顶过点高闪',
    },
  ],
  lineups: [
    {
      id: 'anc-l-temple',
      type: 'smoke',
      title: 'T 家 / A 外神庙入口烟',
      throwType: 'jumpthrow',
      from: W(236, 520),
      to: W(306, 224),
      note: '贴住 A 外右侧石阶墙角，瞄准遗迹石柱顶端树枝缺口跳投，彻底封死神庙直架。',
      imageUrl: generateAimDiagramDataUrl({
        mapName: 'Ancient',
        title: 'A 外神庙入口烟',
        type: 'smoke',
        throwType: 'jumpthrow',
        standSpot: 'A 外右侧石阶砖缝卡角',
        landmarkHint: '高大石柱左侧树叶顶梢跳投',
        aimX: 0.44,
        aimY: 0.3,
      }),
    },
    {
      id: 'anc-l-ct',
      type: 'smoke',
      title: 'A 区 CT 回防烟',
      throwType: 'jumpthrow',
      from: W(268, 560),
      to: W(352, 238),
      note: 'A 外木箱旁对齐门框砖角跳投，配合神庙烟隔断 A 包点所有警家直视角度。',
      imageUrl: generateAimDiagramDataUrl({
        mapName: 'Ancient',
        title: 'A 区 CT 回防烟',
        type: 'smoke',
        throwType: 'jumpthrow',
        standSpot: 'A 外木箱右下角卡位',
        landmarkHint: '石墙顶部凸起角右上约半身位跳投',
        aimX: 0.56,
        aimY: 0.32,
      }),
    },
  ],
  drawings: [],
};

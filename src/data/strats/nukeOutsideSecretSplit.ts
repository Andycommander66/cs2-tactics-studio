import type { StratDocument } from '../../types/strat';
import { generateAimDiagramDataUrl } from '../../utils/aimCardSvg';
import { rxToWorld } from '../demos/simBuilder';
import { CS_MAPS } from '../maps';

const M = CS_MAPS.de_nuke;
const W = (rx: number, ry: number, z = -100) => rxToWorld(M, rx, ry, z);

/**
 * Multi-level Nuke strat: Outside Smoke Wall -> Secret Dive -> Lower B Split Execute
 */
export const NUKE_OUTSIDE_SECRET_STRAT: StratDocument = {
  version: 1,
  id: 'nuke-outside-secret-b',
  title: 'Nuke 外场烟墙下 K1 夹击 B 区 (上下层)',
  map: 'de_nuke',
  side: 'T',
  duration: 30,
  description:
    '经典三颗一线烟铺开外场红箱烟墙，4人下 K1 抢占下层控制权，1号位红箱牵制三楼/车库后经管道下 B 协同包抄。',
  phases: [
    {
      id: 'nk-p1',
      title: '1. 外场烟墙铺设 (0–9s)',
      start: 0,
      end: 9,
      note: '1/2/3号在匪家红箱前依次出手红箱烟、正门烟与近车库烟，彻底掩护外场推进路线。',
    },
    {
      id: 'nk-p2',
      title: '2. K1 潜入与管道切入下层 (9–19s)',
      start: 9,
      end: 19,
      note: '2/3/4号顺外场边缘下 K1 楼梯进入 B 下层；5号控铁板，1号利用红箱掩护转大厅下管道夹 B。',
    },
    {
      id: 'nk-p3',
      title: '3. B 包点双门/管道协同爆弹 (19–30s)',
      start: 19,
      end: 30,
      note: '封单门烟+黑屋闪，下层三路同拉占领 B 包点并架好铁板与管道回防路线。',
    },
  ],
  actors: [
    {
      id: 'nk-t1',
      side: 'T',
      slot: 1,
      label: '1号 · 外场牵制转管道',
      keyframes: [
        { t: 0, x: W(244, 560, -100)[0], y: W(244, 560, -100)[1], z: -100 },
        { t: 8, x: W(442, 668, -100)[0], y: W(442, 668, -100)[1], z: -100 },
        { t: 15, x: W(556, 616, -100)[0], y: W(556, 616, -100)[1], z: -100 },
        { t: 22, x: W(562, 572, -660)[0], y: W(562, 572, -660)[1], z: -660, yaw: 110 },
      ],
    },
    {
      id: 'nk-t2',
      side: 'T',
      slot: 2,
      label: '2号 · K1 主攻手',
      keyframes: [
        { t: 0, x: W(236, 580, -100)[0], y: W(236, 580, -100)[1], z: -100 },
        { t: 8, x: W(524, 686, -100)[0], y: W(524, 686, -100)[1], z: -100 },
        { t: 14, x: W(686, 676, -340)[0], y: W(686, 676, -340)[1], z: -340 },
        { t: 20, x: W(660, 622, -660)[0], y: W(660, 622, -660)[1], z: -660 },
        { t: 26, x: W(600, 540, -660)[0], y: W(600, 540, -660)[1], z: -660, yaw: 165 },
      ],
    },
    {
      id: 'nk-t3',
      side: 'T',
      slot: 3,
      label: '3号 · K1 补枪下包位',
      keyframes: [
        { t: 0, x: W(220, 566, -100)[0], y: W(220, 566, -100)[1], z: -100 },
        { t: 9, x: W(536, 692, -100)[0], y: W(536, 692, -100)[1], z: -100 },
        { t: 16, x: W(678, 656, -660)[0], y: W(678, 656, -660)[1], z: -660 },
        { t: 25, x: W(590, 528, -660)[0], y: W(590, 528, -660)[1], z: -660, yaw: 90 },
      ],
    },
    {
      id: 'nk-t4',
      side: 'T',
      slot: 4,
      label: '4号 · K1 单门道具位',
      keyframes: [
        { t: 0, x: W(254, 594, -100)[0], y: W(254, 594, -100)[1], z: -100 },
        { t: 10, x: W(568, 696, -100)[0], y: W(568, 696, -100)[1], z: -100 },
        { t: 17, x: W(674, 624, -660)[0], y: W(674, 624, -660)[1], z: -660 },
        { t: 25, x: W(648, 562, -660)[0], y: W(648, 562, -660)[1], z: -660, yaw: 120 },
      ],
    },
    {
      id: 'nk-t5',
      side: 'T',
      slot: 5,
      label: '5号 · 铁板夹击断后',
      keyframes: [
        { t: 0, x: W(230, 540, -100)[0], y: W(230, 540, -100)[1], z: -100 },
        { t: 9, x: W(524, 386, -100)[0], y: W(524, 386, -100)[1], z: -100 },
        { t: 18, x: W(582, 376, -660)[0], y: W(582, 376, -660)[1], z: -660 },
        { t: 26, x: W(582, 434, -660)[0], y: W(582, 434, -660)[1], z: -660, yaw: -90 },
      ],
    },
  ],
  utilities: [
    {
      id: 'nk-u-out1',
      type: 'smoke',
      actorId: 'nk-t1',
      tThrow: 3.5,
      flightSec: 2.0,
      durationSec: 18,
      from: W(330, 620, -100),
      to: W(542, 650, -100),
      label: '外场近红箱烟 1',
    },
    {
      id: 'nk-u-out2',
      type: 'smoke',
      actorId: 'nk-t2',
      tThrow: 4.0,
      flightSec: 2.1,
      durationSec: 18,
      from: W(340, 635, -100),
      to: W(602, 646, -100),
      label: '外场中段烟墙 2',
    },
    {
      id: 'nk-u-out3',
      type: 'smoke',
      actorId: 'nk-t3',
      tThrow: 4.5,
      flightSec: 2.2,
      durationSec: 18,
      from: W(350, 645, -100),
      to: W(660, 642, -100),
      label: '正门 / 车库隔断烟 3',
    },
    {
      id: 'nk-u-decon',
      type: 'smoke',
      actorId: 'nk-t4',
      tThrow: 19.5,
      flightSec: 1.2,
      durationSec: 16,
      from: W(660, 608, -660),
      to: W(648, 520, -660),
      label: '下层单门烟 (Decon)',
    },
    {
      id: 'nk-u-bflash',
      type: 'flash',
      actorId: 'nk-t4',
      tThrow: 21.0,
      flightSec: 0.9,
      durationSec: 0.65,
      from: W(652, 594, -660),
      to: W(594, 540, -660),
      label: 'K1 进 B 双门闪',
    },
  ],
  lineups: [
    {
      id: 'nk-l-out1',
      type: 'smoke',
      title: '外场一线烟 · 近红箱/大仓烟',
      throwType: 'run_jumpthrow',
      from: W(330, 620, -100),
      to: W(542, 650, -100),
      note: 'T 家铁门外侧贴墙起步，对准红箱右上方栏杆点前冲一步跳投，精准铺出 K1 第一块遮蔽。',
      imageUrl: generateAimDiagramDataUrl({
        mapName: 'Nuke',
        title: '外场一线烟 · 近红箱烟',
        type: 'smoke',
        throwType: 'run_jumpthrow',
        standSpot: 'T 家铁门外侧墙沿',
        landmarkHint: '大仓屋檐钢架右上交点前冲跳投',
        aimX: 0.45,
        aimY: 0.34,
      }),
    },
    {
      id: 'nk-l-decon',
      type: 'smoke',
      title: '下层单门烟 (Decon)',
      throwType: 'stand',
      from: W(660, 608, -660),
      to: W(648, 520, -660),
      note: 'K1 走廊斜坡底部直投反弹进单门，彻底遮断三楼下回防枪线。',
      imageUrl: generateAimDiagramDataUrl({
        mapName: 'Nuke',
        title: '下层单门烟 (Decon)',
        type: 'smoke',
        throwType: 'stand',
        standSpot: 'B 下层走廊转角侧身',
        landmarkHint: '单门门框左上内侧左键反弹直投',
        aimX: 0.56,
        aimY: 0.44,
      }),
    },
  ],
  drawings: [
    {
      id: 'nk-b-zone',
      kind: 'zone',
      color: '#F0B232',
      label: '下层 B 包点核心区',
      floor: 'lower',
      points: [
        [W(552, 488, -660)[0], W(552, 488, -660)[1]],
        [W(624, 488, -660)[0], W(624, 488, -660)[1]],
        [W(624, 566, -660)[0], W(624, 566, -660)[1]],
        [W(552, 566, -660)[0], W(552, 566, -660)[1]],
      ],
    },
  ],
};

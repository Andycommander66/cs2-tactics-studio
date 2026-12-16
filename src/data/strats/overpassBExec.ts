import type { StratDocument } from '../../types/strat';
import { generateAimDiagramDataUrl } from '../../utils/aimCardSvg';
import { rxToWorld } from '../demos/simBuilder';
import { CS_MAPS } from '../maps';

const M = CS_MAPS.de_overpass;
const W = (rx: number, ry: number, z = 0) => rxToWorld(M, rx, ry, z);

/**
 * Overpass B Short (Water) + Monster Split Execute
 */
export const OVERPASS_B_EXEC_STRAT: StratDocument = {
  version: 1,
  id: 'overpass-b-short-monster',
  title: 'Overpass 工地 + 长管双路爆弹攻 B',
  map: 'de_overpass',
  side: 'T',
  duration: 28,
  description:
    '2/3号控制水下并夺取工地控制权；4/5号下长管配烟火清近点；1号游乐场/厕所牵制后转连接协同夹击 B 包点。',
  phases: [
    {
      id: 'ovp-p1',
      title: '1. 工地抢控与连接牵制 (0–9s)',
      start: 0,
      end: 9,
      note: '2/3号下水道直冲工地；1号在厕所外丢气球闪牵制 A 大信息，随后转连接接应工地。',
    },
    {
      id: 'ovp-p2',
      title: '2. 桥下/三楼烟与油桶燃烧瓶 (9–16s)',
      start: 9,
      end: 16,
      note: '水路出手 B 三楼烟与桥下隔断烟；随后补油桶火逼退包点木箱与油桶后防守 CT。',
    },
    {
      id: 'ovp-p3',
      title: '3. 长管/工地高闪同步拉出下包 (16–28s)',
      start: 16,
      end: 28,
      note: '长管队友配合高闪同步提速出管，工地压上木桥清包点死角并下安全包守回防。',
    },
  ],
  actors: [
    {
      id: 'ovp-t1',
      side: 'T',
      slot: 1,
      label: '1号 · 厕所牵制转连接',
      keyframes: [
        { t: 0, x: W(648, 898)[0], y: W(648, 898)[1], z: 0 },
        { t: 7, x: W(424, 670)[0], y: W(424, 670)[1], z: 0 },
        { t: 15, x: W(523, 473)[0], y: W(523, 473)[1], z: 0 },
        { t: 23, x: W(596, 404)[0], y: W(596, 404)[1], z: 0, yaw: 35 },
      ],
    },
    {
      id: 'ovp-t2',
      side: 'T',
      slot: 2,
      label: '2号 · 工地主突破',
      keyframes: [
        { t: 0, x: W(656, 906)[0], y: W(656, 906)[1], z: 0 },
        { t: 8, x: W(632, 540)[0], y: W(632, 540)[1], z: 0 },
        { t: 15, x: W(590, 456)[0], y: W(590, 456)[1], z: 0 },
        { t: 22, x: W(668, 356)[0], y: W(668, 356)[1], z: 0, yaw: 20 },
      ],
    },
    {
      id: 'ovp-t3',
      side: 'T',
      slot: 3,
      label: '3号 · 水下三楼烟 / 补枪',
      keyframes: [
        { t: 0, x: W(672, 916)[0], y: W(672, 916)[1], z: 0 },
        { t: 9, x: W(768, 642)[0], y: W(768, 642)[1], z: 0 },
        { t: 16, x: W(648, 492)[0], y: W(648, 492)[1], z: 0 },
        { t: 23, x: W(696, 336)[0], y: W(696, 336)[1], z: 0, yaw: 30 },
      ],
    },
    {
      id: 'ovp-t4',
      side: 'T',
      slot: 4,
      label: '4号 · 长管突破手',
      keyframes: [
        { t: 0, x: W(682, 926)[0], y: W(682, 926)[1], z: 0 },
        { t: 8, x: W(858, 560)[0], y: W(858, 560)[1], z: 0 },
        { t: 16, x: W(842, 438)[0], y: W(842, 438)[1], z: 0 },
        { t: 22, x: W(733, 330)[0], y: W(733, 330)[1], z: 0, yaw: 145 },
      ],
    },
    {
      id: 'ovp-t5',
      side: 'T',
      slot: 5,
      label: '5号 · 长管道具下包',
      keyframes: [
        { t: 0, x: W(646, 932)[0], y: W(646, 932)[1], z: 0 },
        { t: 9, x: W(836, 588)[0], y: W(836, 588)[1], z: 0 },
        { t: 17, x: W(844, 488)[0], y: W(844, 488)[1], z: 0 },
        { t: 24, x: W(702, 316)[0], y: W(702, 316)[1], z: 0, yaw: 125 },
      ],
    },
  ],
  utilities: [
    {
      id: 'ovp-u-heaven',
      type: 'smoke',
      actorId: 'ovp-t3',
      tThrow: 9.5,
      flightSec: 2.1,
      durationSec: 18,
      from: W(768, 642),
      to: W(742, 252),
      label: 'B 三楼烟 (Heaven)',
    },
    {
      id: 'ovp-u-bridge',
      type: 'smoke',
      actorId: 'ovp-t3',
      tThrow: 11.2,
      flightSec: 1.9,
      durationSec: 18,
      from: W(744, 616),
      to: W(660, 292),
      label: 'CT 桥下过点烟',
    },
    {
      id: 'ovp-u-barrel',
      type: 'molotov',
      actorId: 'ovp-t4',
      tThrow: 13.0,
      flightSec: 1.5,
      durationSec: 7,
      from: W(852, 468),
      to: W(662, 342),
      label: '油桶燃烧瓶 (Barrels)',
    },
    {
      id: 'ovp-u-flash',
      type: 'flash',
      actorId: 'ovp-t5',
      tThrow: 15.6,
      flightSec: 1.1,
      durationSec: 0.65,
      from: W(844, 488),
      to: W(776, 368),
      label: '长管顶棚同步闪',
    },
  ],
  lineups: [
    {
      id: 'ovp-l-heaven',
      type: 'smoke',
      title: '水路 B 三楼封视野烟',
      throwType: 'jumpthrow',
      from: W(768, 642),
      to: W(742, 252),
      note: '站水路墙壁木牌标记点，瞄准三楼铁皮顶左上角跳投，彻底隔绝三楼狙击手。',
      imageUrl: generateAimDiagramDataUrl({
        mapName: 'Overpass',
        title: '水路 B 三楼烟 (Heaven)',
        type: 'smoke',
        throwType: 'jumpthrow',
        standSpot: '水路斜坡铁轨角落卡位',
        landmarkHint: '三楼高台铁皮外角上方跳投',
        aimX: 0.49,
        aimY: 0.28,
      }),
    },
    {
      id: 'ovp-l-barrel',
      type: 'molotov',
      title: '长管口清油桶燃烧瓶',
      throwType: 'run_jumpthrow',
      from: W(852, 468),
      to: W(662, 342),
      note: '长管外沿对齐墙面电箱边缘前冲跳投，准确覆盖油桶与工地死角。',
      imageUrl: generateAimDiagramDataUrl({
        mapName: 'Overpass',
        title: '长管清油桶燃烧瓶',
        type: 'molotov',
        throwType: 'run_jumpthrow',
        standSpot: '怪物长管入口左侧墙角',
        landmarkHint: '通道上方水泥梁中点跑动跳投',
        aimX: 0.42,
        aimY: 0.36,
      }),
    },
  ],
  drawings: [],
};

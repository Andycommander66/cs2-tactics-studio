import type { StratDocument } from '../../types/strat';
import { generateAimDiagramDataUrl } from '../../utils/aimCardSvg';
import { rxToWorld } from '../demos/simBuilder';
import { CS_MAPS } from '../maps';

const M = CS_MAPS.de_vertigo;
const W = (rx: number, ry: number, z = 11750) => rxToWorld(M, rx, ry, z);

/**
 * Multi-level Vertigo A Ramp + Mid Split Execute (lower T Spawn -> upper A Site)
 */
export const VERTIGO_A_EXEC_STRAT: StratDocument = {
  version: 1,
  id: 'vertigo-a-ramp-exec',
  title: 'Vertigo A 坡道强攻 + 三楼夹击 (上下层)',
  map: 'de_vertigo',
  side: 'T',
  duration: 28,
  description:
    'T 阵营从下层家口双线切上坡道与电梯走廊，沙袋烟 + 三楼过点烟掩护 1/2/3 号夺占 A 坡，大箱火逼退防守 CT，安全下包架警中与电梯。',
  phases: [
    {
      id: 'vtg-p1',
      title: '1. 下层家口抢控 A 坡梯段 (0–8s)',
      start: 0,
      end: 8,
      note: '1/2/3号抢控 A 坡下方斜坡听前压脚步；4号在中路下层架防中前；5号跟进备好黄布与沙袋烟。',
    },
    {
      id: 'vtg-p2',
      title: '2. 双烟封警中/三楼 + 清点燃烧瓶 (8–16s)',
      start: 8,
      end: 16,
      note: '依次封死三楼与电梯右侧回防烟，补大箱后/沙袋火逼退死点 CT，高闪出手准备提速。',
    },
    {
      id: 'vtg-p3',
      title: '3. 双闪同步进点下安全包 (16–28s)',
      start: 16,
      end: 28,
      note: '突破手吃过点闪拉上 A 坡清空 A 包点近点，4号中路夹击电梯口干扰回防，下包后防三楼与短道。',
    },
  ],
  actors: [
    {
      id: 'vtg-t1',
      side: 'T',
      slot: 1,
      label: '1号 · A 坡主突破',
      keyframes: [
        { t: 0, x: W(418, 738, 11420)[0], y: W(418, 738, 11420)[1], z: 11420 },
        { t: 7, x: W(606, 734, 11640)[0], y: W(606, 734, 11640)[1], z: 11640 },
        { t: 15, x: W(664, 668, 11770)[0], y: W(664, 668, 11770)[1], z: 11770 },
        { t: 23, x: W(716, 588, 11775)[0], y: W(716, 588, 11775)[1], z: 11775, yaw: 110 },
      ],
    },
    {
      id: 'vtg-t2',
      side: 'T',
      slot: 2,
      label: '2号 · A 坡补枪下包',
      keyframes: [
        { t: 0, x: W(432, 756, 11420)[0], y: W(432, 756, 11420)[1], z: 11420 },
        { t: 8, x: W(622, 744, 11640)[0], y: W(622, 744, 11640)[1], z: 11640 },
        { t: 16, x: W(672, 650, 11770)[0], y: W(672, 650, 11770)[1], z: 11770 },
        { t: 24, x: W(728, 606, 11775)[0], y: W(728, 606, 11775)[1], z: 11775, yaw: 145 },
      ],
    },
    {
      id: 'vtg-t3',
      side: 'T',
      slot: 3,
      label: '3号 · A 坡道具/架侧身',
      keyframes: [
        { t: 0, x: W(402, 752, 11420)[0], y: W(402, 752, 11420)[1], z: 11420 },
        { t: 8, x: W(594, 752, 11640)[0], y: W(594, 752, 11640)[1], z: 11640 },
        { t: 17, x: W(632, 676, 11770)[0], y: W(632, 676, 11770)[1], z: 11770 },
        { t: 25, x: W(656, 614, 11775)[0], y: W(656, 614, 11775)[1], z: 11775, yaw: 90 },
      ],
    },
    {
      id: 'vtg-t4',
      side: 'T',
      slot: 4,
      label: '4号 · 中路转电梯夹击',
      keyframes: [
        { t: 0, x: W(388, 728, 11420)[0], y: W(388, 728, 11420)[1], z: 11420 },
        { t: 8, x: W(418, 412, 11620)[0], y: W(418, 412, 11620)[1], z: 11620 },
        { t: 16, x: W(454, 344, 11770)[0], y: W(454, 344, 11770)[1], z: 11770 },
        { t: 24, x: W(522, 434, 11775)[0], y: W(522, 434, 11775)[1], z: 11775, yaw: -20 },
      ],
    },
    {
      id: 'vtg-t5',
      side: 'T',
      slot: 5,
      label: '5号 · 坡下高闪断后',
      keyframes: [
        { t: 0, x: W(446, 766, 11420)[0], y: W(446, 766, 11420)[1], z: 11420 },
        { t: 9, x: W(566, 760, 11580)[0], y: W(566, 760, 11580)[1], z: 11580 },
        { t: 18, x: W(606, 706, 11770)[0], y: W(606, 706, 11770)[1], z: 11770, yaw: 85 },
      ],
    },
  ],
  utilities: [
    {
      id: 'vtg-u-heaven',
      type: 'smoke',
      actorId: 'vtg-t3',
      tThrow: 9.0,
      flightSec: 1.9,
      durationSec: 18,
      from: W(594, 752, 11770),
      to: W(582, 496, 11775),
      label: '三楼 / 警中隔断烟',
    },
    {
      id: 'vtg-u-sidewalk',
      type: 'smoke',
      actorId: 'vtg-t5',
      tThrow: 9.5,
      flightSec: 1.8,
      durationSec: 18,
      from: W(566, 760, 11770),
      to: W(688, 532, 11775),
      label: '包点右侧木板过点烟',
    },
    {
      id: 'vtg-u-box-molo',
      type: 'molotov',
      actorId: 'vtg-t2',
      tThrow: 12.2,
      flightSec: 1.4,
      durationSec: 7,
      from: W(622, 744, 11770),
      to: W(742, 578, 11775),
      label: '包点大箱后清点燃烧瓶',
    },
    {
      id: 'vtg-u-flash',
      type: 'flash',
      actorId: 'vtg-t5',
      tThrow: 14.8,
      flightSec: 1.0,
      durationSec: 0.65,
      from: W(590, 730, 11770),
      to: W(678, 634, 11775),
      label: 'A 坡高顶突破闪',
    },
  ],
  lineups: [
    {
      id: 'vtg-l-heaven',
      type: 'smoke',
      title: 'A 坡右侧封三楼 / 警中烟',
      throwType: 'stand',
      from: W(594, 752, 11770),
      to: W(582, 496, 11775),
      note: '蹲靠 A 坡木栈道扶手，准星瞄准钢架天花板横梁缝隙左键直投，稳定隔离电梯与三楼狙击线。',
      imageUrl: generateAimDiagramDataUrl({
        mapName: 'Vertigo',
        title: 'A 坡封三楼隔断烟',
        type: 'smoke',
        throwType: 'stand',
        standSpot: 'A 坡下沿木栈道铁柱旁',
        landmarkHint: '头顶蓝色钢梁右侧螺钉上方左键直投',
        aimX: 0.52,
        aimY: 0.34,
      }),
    },
    {
      id: 'vtg-l-molo',
      type: 'molotov',
      title: 'A 坡反弹双箱清点燃烧瓶',
      throwType: 'run_jumpthrow',
      from: W(622, 744, 11770),
      to: W(742, 578, 11775),
      note: '贴黄布左侧墙角前冲一步跳投，火焰均匀铺开在包点大箱与沙袋后方。',
      imageUrl: generateAimDiagramDataUrl({
        mapName: 'Vertigo',
        title: 'A 包点双箱清点燃烧瓶',
        type: 'molotov',
        throwType: 'run_jumpthrow',
        standSpot: 'A 坡黄布外侧铁架角落',
        landmarkHint: '顶棚照明灯框左边缘前冲跳投',
        aimX: 0.46,
        aimY: 0.32,
      }),
    },
  ],
  drawings: [
    {
      id: 'vtg-d-zone',
      kind: 'zone',
      color: '#F0B232',
      label: 'A 包点核心区',
      floor: 'upper',
      points: [
        [W(666, 574, 11775)[0], W(666, 574, 11775)[1]],
        [W(776, 574, 11775)[0], W(776, 574, 11775)[1]],
        [W(776, 622, 11775)[0], W(776, 622, 11775)[1]],
        [W(666, 622, 11775)[0], W(666, 622, 11775)[1]],
      ],
    },
  ],
};

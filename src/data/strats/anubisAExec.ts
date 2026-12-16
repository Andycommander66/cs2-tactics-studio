import type { StratDocument } from '../../types/strat';
import { generateAimDiagramDataUrl } from '../../utils/aimCardSvg';
import { rxToWorld } from '../demos/simBuilder';
import { CS_MAPS } from '../maps';

const M = CS_MAPS.de_anubis;
const W = (rx: number, ry: number, z = 0) => rxToWorld(M, rx, ry, z);

/**
 * Anubis Mid-Water + A-Main Split A Execute
 */
export const ANUBIS_A_EXEC_STRAT: StratDocument = {
  version: 1,
  id: 'anubis-a-exec',
  title: 'Anubis 水下控制 + A 大爆弹夹击',
  map: 'de_anubis',
  side: 'T',
  duration: 28,
  description:
    '2/3号前压水下控制小桥与中路视野吸引 A 门外防线；1/4/5号集结 A 大厅投掷天台烟、中路连廊隔断烟与高闪同步突入 A 包点。',
  phases: [
    {
      id: 'anu-p1',
      title: '1. 水下争夺与 A 厅集结 (0–8s)',
      start: 0,
      end: 8,
      note: '2/3号抢占水下与中路桥下控制权，1/4/5号贴 A 厅准备天台与包点隔离道具。',
    },
    {
      id: 'anu-p2',
      title: '2. A 天台烟与死角清点火 (8–16s)',
      start: 8,
      end: 16,
      note: '天台烟与连廊口烟同时成型封死狙击点，辅以包点二箱火和高空过点闪光开启突击。',
    },
    {
      id: 'anu-p3',
      title: '3. A 门同步强攻与下包架枪 (16–28s)',
      start: 16,
      end: 28,
      note: '双突击抢下喷泉及柱后防区，4号安放 A 包点安全包后全员转守天台与小门回防。',
    },
  ],
  actors: [
    {
      id: 'anu-t1',
      side: 'T',
      slot: 1,
      label: '1号 · A 厅一突',
      keyframes: [
        { t: 0, x: W(492, 916)[0], y: W(492, 916)[1], z: 0 },
        { t: 8, x: W(796, 510)[0], y: W(796, 510)[1], z: 0 },
        { t: 16, x: W(828, 344)[0], y: W(828, 344)[1], z: 0 },
        { t: 23, x: W(792, 232)[0], y: W(792, 232)[1], z: 0, yaw: 145 },
      ],
    },
    {
      id: 'anu-t2',
      side: 'T',
      slot: 2,
      label: '2号 · 水下突破 / 侧应',
      keyframes: [
        { t: 0, x: W(512, 922)[0], y: W(512, 922)[1], z: 0 },
        { t: 8, x: W(542, 602)[0], y: W(542, 602)[1], z: 0 },
        { t: 16, x: W(662, 514)[0], y: W(662, 514)[1], z: 0 },
        { t: 23, x: W(748, 310)[0], y: W(748, 310)[1], z: 0, yaw: 110 },
      ],
    },
    {
      id: 'anu-t3',
      side: 'T',
      slot: 3,
      label: '3号 · 中路牵制断后',
      keyframes: [
        { t: 0, x: W(474, 922)[0], y: W(474, 922)[1], z: 0 },
        { t: 8, x: W(544, 492)[0], y: W(544, 492)[1], z: 0 },
        { t: 17, x: W(568, 412)[0], y: W(568, 412)[1], z: 0, yaw: 90 },
      ],
    },
    {
      id: 'anu-t4',
      side: 'T',
      slot: 4,
      label: '4号 · 天台烟 / 携包手',
      keyframes: [
        { t: 0, x: W(526, 932)[0], y: W(526, 932)[1], z: 0 },
        { t: 8, x: W(774, 526)[0], y: W(774, 526)[1], z: 0 },
        { t: 16, x: W(816, 386)[0], y: W(816, 386)[1], z: 0 },
        { t: 24, x: W(773, 255)[0], y: W(773, 255)[1], z: 0, yaw: 170 },
      ],
    },
    {
      id: 'anu-t5',
      side: 'T',
      slot: 5,
      label: '5号 · 道具支援 / 补枪',
      keyframes: [
        { t: 0, x: W(466, 938)[0], y: W(466, 938)[1], z: 0 },
        { t: 8, x: W(752, 542)[0], y: W(752, 542)[1], z: 0 },
        { t: 17, x: W(838, 418)[0], y: W(838, 418)[1], z: 0 },
        { t: 24, x: W(748, 290)[0], y: W(748, 290)[1], z: 0, yaw: 120 },
      ],
    },
  ],
  utilities: [
    {
      id: 'anu-u-heaven',
      type: 'smoke',
      actorId: 'anu-t4',
      tThrow: 9.0,
      flightSec: 2.1,
      durationSec: 18,
      from: W(774, 526),
      to: W(701, 252),
      label: 'A 天台防狙烟 (Heaven)',
    },
    {
      id: 'anu-u-cam',
      type: 'smoke',
      actorId: 'anu-t5',
      tThrow: 9.4,
      flightSec: 2.2,
      durationSec: 18,
      from: W(752, 542),
      to: W(712, 206),
      label: 'A 二楼 / 镜头过点烟',
    },
    {
      id: 'anu-u-plat-molo',
      type: 'molotov',
      actorId: 'anu-t1',
      tThrow: 11.8,
      flightSec: 1.5,
      durationSec: 7,
      from: W(796, 510),
      to: W(804, 224),
      label: 'A 包点二箱清点伙',
    },
    {
      id: 'anu-u-flash',
      type: 'flash',
      actorId: 'anu-t5',
      tThrow: 14.4,
      flightSec: 1.0,
      durationSec: 0.6,
      from: W(802, 464),
      to: W(812, 338),
      label: 'A 门顶高空突破闪',
    },
  ],
  lineups: [
    {
      id: 'anu-l-heaven',
      type: 'smoke',
      title: 'A 大厅天台单向隔断烟',
      throwType: 'jumpthrow',
      from: W(774, 526),
      to: W(701, 252),
      note: '顶住 A 厅右侧砂岩柱角，瞄准前方神殿门楣顶端饰带跳投，精确覆盖天台与楼梯边缘。',
      imageUrl: generateAimDiagramDataUrl({
        mapName: 'Anubis',
        title: 'A 天台隔断烟',
        type: 'smoke',
        throwType: 'jumpthrow',
        standSpot: 'A 厅右侧砂岩角卡位',
        landmarkHint: '神殿门楣正上方浅色雕花跳投',
        aimX: 0.48,
        aimY: 0.34,
      }),
    },
    {
      id: 'anu-l-cam',
      type: 'smoke',
      title: '镜头位 / 斜坡防架烟',
      throwType: 'jumpthrow',
      from: W(752, 542),
      to: W(712, 206),
      note: 'A 厅后木箱缝对齐檐角窗框跳投，封锁 CT 镜头与斜坡交叉位。',
      imageUrl: generateAimDiagramDataUrl({
        mapName: 'Anubis',
        title: 'A 镜头防架烟',
        type: 'smoke',
        throwType: 'jumpthrow',
        standSpot: 'A 厅木箱左侧砖缝',
        landmarkHint: '壁檐凹槽右上窗格沿线跳投',
        aimX: 0.54,
        aimY: 0.28,
      }),
    },
  ],
  drawings: [],
};

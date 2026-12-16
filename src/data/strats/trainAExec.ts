import type { StratDocument } from '../../types/strat';
import { generateAimDiagramDataUrl } from '../../utils/aimCardSvg';
import { rxToWorld } from '../demos/simBuilder';
import { CS_MAPS } from '../maps';

const M = CS_MAPS.de_train;
const W = (rx: number, ry: number, z = 0) => rxToWorld(M, rx, ry, z);

/**
 * Train T-Main + Ivy Split A Execute
 */
export const TRAIN_A_EXEC_STRAT: StratDocument = {
  version: 1,
  id: 'train-a-exec',
  title: 'Train 匪口 + 绿通夹击 A 区',
  map: 'de_train',
  side: 'T',
  duration: 28,
  description:
    '3号单兵控绿通断警家前顶；1/2/4/5号集结匪口投掷绿通连接烟、蓝车/六道隔离烟与电箱燃烧瓶后双翼夹击 A 区下包。',
  phases: [
    {
      id: 'trn-p1',
      title: '1. 绿通控边与匪口爆弹准备 (0–9s)',
      start: 0,
      end: 9,
      note: '3号经外场前压绿通近点，其余四人迅速入匪口卡好红车/绿车对位道具点。',
    },
    {
      id: 'trn-p2',
      title: '2. 双隔离烟 + 电箱火齐飞 (9–17s)',
      start: 9,
      end: 17,
      note: '绿通口烟与 Z 字通道/CT 烟落地隔断回防狙击，燃烧瓶清掉电箱与高台近防位后顺势出门。',
    },
    {
      id: 'trn-p3',
      title: '3. 匪口/绿通同步夹 A 安包 (17–28s)',
      start: 17,
      end: 28,
      note: '1/2号沿红车与白车压入清空包点，3号从绿通拉出合围，4号在 A 包点安全区下包。',
    },
  ],
  actors: [
    {
      id: 'trn-t1',
      side: 'T',
      slot: 1,
      label: '1号 · 匪口主突破',
      keyframes: [
        { t: 0, x: W(137, 173)[0], y: W(137, 173)[1], z: 0 },
        { t: 9, x: W(392, 384)[0], y: W(392, 384)[1], z: 0 },
        { t: 17, x: W(498, 434)[0], y: W(498, 434)[1], z: 0 },
        { t: 24, x: W(576, 488)[0], y: W(576, 488)[1], z: 0, yaw: -25 },
      ],
    },
    {
      id: 'trn-t2',
      side: 'T',
      slot: 2,
      label: '2号 · 梯子 / 二突补枪',
      keyframes: [
        { t: 0, x: W(154, 186)[0], y: W(154, 186)[1], z: 0 },
        { t: 9, x: W(374, 412)[0], y: W(374, 412)[1], z: 0 },
        { t: 17, x: W(476, 496)[0], y: W(476, 496)[1], z: 0 },
        { t: 24, x: W(556, 542)[0], y: W(556, 542)[1], z: 0, yaw: 15 },
      ],
    },
    {
      id: 'trn-t3',
      side: 'T',
      slot: 3,
      label: '3号 · 绿通单人包抄',
      keyframes: [
        { t: 0, x: W(164, 152)[0], y: W(164, 152)[1], z: 0 },
        { t: 9, x: W(686, 218)[0], y: W(686, 218)[1], z: 0 },
        { t: 17, x: W(812, 232)[0], y: W(812, 232)[1], z: 0 },
        { t: 24, x: W(716, 368)[0], y: W(716, 368)[1], z: 0, yaw: -135 },
      ],
    },
    {
      id: 'trn-t4',
      side: 'T',
      slot: 4,
      label: '4号 · 通道烟 / 携包',
      keyframes: [
        { t: 0, x: W(124, 192)[0], y: W(124, 192)[1], z: 0 },
        { t: 9, x: W(362, 356)[0], y: W(362, 356)[1], z: 0 },
        { t: 17, x: W(458, 424)[0], y: W(458, 424)[1], z: 0 },
        { t: 24, x: W(605, 515)[0], y: W(605, 515)[1], z: 0, yaw: -90 },
      ],
    },
    {
      id: 'trn-t5',
      side: 'T',
      slot: 5,
      label: '5号 · 绿通烟 / 后点架枪',
      keyframes: [
        { t: 0, x: W(146, 206)[0], y: W(146, 206)[1], z: 0 },
        { t: 9, x: W(348, 376)[0], y: W(348, 376)[1], z: 0 },
        { t: 18, x: W(418, 408)[0], y: W(418, 408)[1], z: 0, yaw: -15 },
      ],
    },
  ],
  utilities: [
    {
      id: 'trn-u-ivy-smoke',
      type: 'smoke',
      actorId: 'trn-t5',
      tThrow: 9.2,
      flightSec: 2.3,
      durationSec: 18,
      from: W(348, 376),
      to: W(786, 336),
      label: '绿通底线 CT 隔断烟',
    },
    {
      id: 'trn-u-z-smoke',
      type: 'smoke',
      actorId: 'trn-t4',
      tThrow: 9.6,
      flightSec: 2.2,
      durationSec: 18,
      from: W(362, 356),
      to: W(674, 598),
      label: 'Z 字通道封口烟',
    },
    {
      id: 'trn-u-ebox-molo',
      type: 'molotov',
      actorId: 'trn-t1',
      tThrow: 12.2,
      flightSec: 1.5,
      durationSec: 7,
      from: W(392, 384),
      to: W(594, 446),
      label: '电箱 / 一车清点燃烧瓶',
    },
    {
      id: 'trn-u-flash',
      type: 'flash',
      actorId: 'trn-t5',
      tThrow: 14.8,
      flightSec: 1.0,
      durationSec: 0.6,
      from: W(374, 382),
      to: W(508, 434),
      label: '匪口天顶反清瞬爆闪',
    },
  ],
  lineups: [
    {
      id: 'trn-l-z-smoke',
      type: 'smoke',
      title: '匪口顶门 Z 字通道隔断烟',
      throwType: 'jumpthrow',
      from: W(362, 356),
      to: W(674, 598),
      note: '贴住匪口右侧铁梯门框，准心瞄准前方吊机横梁外端铆钉跳投，稳稳封锁 Z 口大狙视线。',
      imageUrl: generateAimDiagramDataUrl({
        mapName: 'Train',
        title: 'Z 字通道封口烟',
        type: 'smoke',
        throwType: 'jumpthrow',
        standSpot: '匪口右侧钢梯立柱角',
        landmarkHint: '航吊黄色横梁右端外沿跳投',
        aimX: 0.56,
        aimY: 0.31,
      }),
    },
    {
      id: 'trn-l-ivy-smoke',
      type: 'smoke',
      title: '匪口深投绿通 CT 隔断烟',
      throwType: 'jumpthrow',
      from: W(348, 376),
      to: W(786, 336),
      note: '站位对齐管道拐角，仰视屋檐天线支架上方半格跳投，助绿通队友安全拉出合围。',
      imageUrl: generateAimDiagramDataUrl({
        mapName: 'Train',
        title: '绿通底线 CT 烟',
        type: 'smoke',
        throwType: 'jumpthrow',
        standSpot: '匪口管道转角标线处',
        landmarkHint: '厂房高窗天线顶部上方跳投',
        aimX: 0.44,
        aimY: 0.27,
      }),
    },
  ],
  drawings: [],
};

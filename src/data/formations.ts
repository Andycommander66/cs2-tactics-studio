import type { MapId } from '../types/map';
import type { TeamSide } from '../types/replay';
import type { StratActor } from '../types/strat';
import { CS_MAPS } from './maps';
import { rxToWorld } from './demos/simBuilder';

export interface MapFormationPreset {
  id: string;
  label: string;
  side: TeamSide;
  actors: StratActor[];
}

function makeActors(
  mapId: MapId,
  side: TeamSide,
  points: { label: string; rx: number; ry: number; z?: number; yaw: number }[]
): StratActor[] {
  const m = CS_MAPS[mapId];
  return points.map((pt, i) => {
    const w = rxToWorld(m, pt.rx, pt.ry, pt.z ?? 0);
    return {
      id: `${side.toLowerCase()}${i + 1}`,
      side,
      slot: i + 1,
      label: pt.label,
      keyframes: [{ t: 0, x: w[0], y: w[1], z: w[2], yaw: pt.yaw }],
    };
  });
}

export const MAP_FORMATIONS: Record<MapId, MapFormationPreset[]> = {
  de_mirage: [
    {
      id: 'mirage-t-default',
      label: 'T 开局控图站位 (1-3-1)',
      side: 'T',
      actors: makeActors('de_mirage', 'T', [
        { label: 'A1 突破', rx: 696, ry: 660, yaw: 175 },
        { label: 'A2 摸点', rx: 660, ry: 774, yaw: 178 },
        { label: '中路架枪', rx: 666, ry: 412, yaw: 170 },
        { label: '下水道', rx: 576, ry: 432, yaw: 165 },
        { label: 'B2 自由人', rx: 454, ry: 214, yaw: 175 },
      ]),
    },
    {
      id: 'mirage-ct-default',
      label: 'CT 标准 2-1-2 防守',
      side: 'CT',
      actors: makeActors('de_mirage', 'CT', [
        { label: 'A 警亭', rx: 356, ry: 718, yaw: -5 },
        { label: '跳台/二楼下', rx: 518, ry: 594, yaw: -20 },
        { label: 'VIP 主狙', rx: 422, ry: 462, yaw: 10 },
        { label: 'B 小协防', rx: 402, ry: 368, yaw: 0 },
        { label: 'B 包点主防', rx: 224, ry: 308, yaw: 45 },
      ]),
    },
  ],
  de_inferno: [
    {
      id: 'inferno-t-default',
      label: 'T 香蕉道+中路控图',
      side: 'T',
      actors: makeActors('de_inferno', 'T', [
        { label: '香蕉道 1号', rx: 462, ry: 480, yaw: 85 },
        { label: '香蕉道 2号', rx: 472, ry: 452, yaw: 85 },
        { label: '中路架狙', rx: 450, ry: 652, yaw: 0 },
        { label: '侧道摸点', rx: 476, ry: 780, yaw: 10 },
        { label: 'A2 断后', rx: 696, ry: 845, yaw: 0 },
      ]),
    },
    {
      id: 'inferno-ct-default',
      label: 'CT 标准 3A-2B 防守',
      side: 'CT',
      actors: makeActors('de_inferno', 'CT', [
        { label: 'B 汽车/包点', rx: 582, ry: 356, yaw: -90 },
        { label: 'B 棺材协防', rx: 536, ry: 178, yaw: -115 },
        { label: 'A 连接主防', rx: 750, ry: 552, yaw: 180 },
        { label: 'A1 锅炉房', rx: 715, ry: 652, yaw: 180 },
        { label: '大坑/A2', rx: 902, ry: 766, yaw: 170 },
      ]),
    },
  ],
  de_dust2: [
    {
      id: 'dust2-t-default',
      label: 'T 开局 2A大-1中-2B洞',
      side: 'T',
      actors: makeActors('de_dust2', 'T', [
        { label: 'A门突破', rx: 778, ry: 632, yaw: 75 },
        { label: 'A门补枪', rx: 720, ry: 696, yaw: 65 },
        { label: '中路架点', rx: 500, ry: 540, yaw: 90 },
        { label: 'B洞主攻', rx: 214, ry: 486, yaw: 90 },
        { label: '暗道侦察', rx: 322, ry: 484, yaw: 80 },
      ]),
    },
    {
      id: 'dust2-ct-default',
      label: 'CT 标准 2A-1中-2B 防守',
      side: 'CT',
      actors: makeActors('de_dust2', 'CT', [
        { label: 'A大前顶', rx: 874, ry: 420, yaw: -95 },
        { label: 'A小/斜坡', rx: 676, ry: 312, yaw: -135 },
        { label: '中门主狙', rx: 504, ry: 274, yaw: -90 },
        { label: 'B狗洞协防', rx: 318, ry: 188, yaw: -165 },
        { label: 'B包点主防', rx: 204, ry: 218, yaw: -90 },
      ]),
    },
  ],
  de_ancient: [
    {
      id: 'ancient-t-default',
      label: 'T 中路争夺站位',
      side: 'T',
      actors: makeActors('de_ancient', 'T', [
        { label: 'A大厅摸点', rx: 244, ry: 492, yaw: 90 },
        { label: '中路突破', rx: 510, ry: 472, yaw: 90 },
        { label: '中路道具', rx: 526, ry: 548, yaw: 90 },
        { label: 'B坡抢点', rx: 688, ry: 614, yaw: 60 },
        { label: 'B外辅攻', rx: 760, ry: 600, yaw: 75 },
      ]),
    },
    {
      id: 'ancient-ct-default',
      label: 'CT 标准 2A-2中-1B',
      side: 'CT',
      actors: makeActors('de_ancient', 'CT', [
        { label: 'A包点', rx: 266, ry: 312, yaw: -90 },
        { label: '甜甜圈', rx: 338, ry: 386, yaw: -45 },
        { label: '黑屋主防', rx: 544, ry: 308, yaw: -95 },
        { label: 'B小黑屋', rx: 682, ry: 422, yaw: -120 },
        { label: 'B走廊', rx: 786, ry: 486, yaw: -115 },
      ]),
    },
  ],
  de_nuke: [
    {
      id: 'nuke-t-default',
      label: 'T 大厅+外场控图',
      side: 'T',
      actors: makeActors('de_nuke', 'T', [
        { label: '大厅吱嘎门', rx: 510, ry: 516, z: -100, yaw: 0 },
        { label: '铁屋突破', rx: 490, ry: 486, z: -100, yaw: 0 },
        { label: '铁板抢点', rx: 510, ry: 392, z: -100, yaw: 15 },
        { label: '外场烟墙', rx: 432, ry: 668, z: -100, yaw: -10 },
        { label: '外场架狙', rx: 428, ry: 662, z: -100, yaw: -5 },
      ]),
    },
    {
      id: 'nuke-ct-default',
      label: 'CT 标准 1外-2A-1铁-1B',
      side: 'CT',
      actors: makeActors('de_nuke', 'CT', [
        { label: '三楼协防', rx: 660, ry: 470, z: 40, yaw: 180 },
        { label: 'A包点主防', rx: 590, ry: 508, z: -100, yaw: 180 },
        { label: '铁板防快', rx: 582, ry: 368, z: -100, yaw: 180 },
        { label: '外场车库', rx: 680, ry: 676, z: -100, yaw: 190 },
        { label: 'B包点下层', rx: 590, ry: 528, z: -660, yaw: -90 },
      ]),
    },
  ],
  de_anubis: [
    {
      id: 'anubis-t-default',
      label: 'T 水下中路双控',
      side: 'T',
      actors: makeActors('de_anubis', 'T', [
        { label: 'A大厅', rx: 774, ry: 526, yaw: 90 },
        { label: '中路桥', rx: 544, ry: 492, yaw: 90 },
        { label: '水下抢点', rx: 526, ry: 604, yaw: 120 },
        { label: '小黑屋', rx: 454, ry: 578, yaw: 155 },
        { label: 'B门外', rx: 280, ry: 642, yaw: 75 },
      ]),
    },
    {
      id: 'anubis-ct-default',
      label: 'CT 标准 2A-1中-2B',
      side: 'CT',
      actors: makeActors('de_anubis', 'CT', [
        { label: 'A天台', rx: 682, ry: 236, yaw: -65 },
        { label: 'A包点', rx: 758, ry: 312, yaw: -90 },
        { label: '中路门', rx: 536, ry: 354, yaw: -90 },
        { label: 'B柱后', rx: 330, ry: 288, yaw: -90 },
        { label: 'B包点', rx: 320, ry: 486, yaw: -95 },
      ]),
    },
  ],
  de_train: [
    {
      id: 'train-t-default',
      label: 'T 匪口+绿通默认',
      side: 'T',
      actors: makeActors('de_train', 'T', [
        { label: '匪口 1号', rx: 416, ry: 440, yaw: 0 },
        { label: '匪口 2号', rx: 376, ry: 440, yaw: 0 },
        { label: '绿通架点', rx: 628, ry: 216, yaw: -10 },
        { label: '梯子房', rx: 432, ry: 556, yaw: 0 },
        { label: 'B走廊', rx: 332, ry: 760, yaw: -25 },
      ]),
    },
    {
      id: 'train-ct-default',
      label: 'CT 标准 3A-2B 防守',
      side: 'CT',
      actors: makeActors('de_train', 'CT', [
        { label: '绿通防前压', rx: 718, ry: 324, yaw: 170 },
        { label: 'A包点', rx: 632, ry: 446, yaw: 180 },
        { label: 'Z字通道', rx: 652, ry: 608, yaw: 155 },
        { label: 'B高台', rx: 580, ry: 730, yaw: 180 },
        { label: 'B二道下', rx: 560, ry: 816, z: -120, yaw: 180 },
      ]),
    },
  ],
  de_overpass: [
    {
      id: 'overpass-t-default',
      label: 'T 游乐场+工地默认控图',
      side: 'T',
      actors: makeActors('de_overpass', 'T', [
        { label: 'A大长道', rx: 206, ry: 520, yaw: 85 },
        { label: '气球控厕所', rx: 356, ry: 560, yaw: 75 },
        { label: '连接架点', rx: 523, ry: 473, yaw: 90 },
        { label: '工地前压', rx: 590, ry: 486, yaw: 60 },
        { label: '长管断后', rx: 786, ry: 596, yaw: 110 },
      ]),
    },
    {
      id: 'overpass-ct-default',
      label: 'CT 标准 2A-1连接-2B',
      side: 'CT',
      actors: makeActors('de_overpass', 'CT', [
        { label: 'A大厕所前顶', rx: 412, ry: 356, yaw: -115 },
        { label: 'A包点银行', rx: 488, ry: 204, yaw: -95 },
        { label: '工地/连接', rx: 582, ry: 406, yaw: -90 },
        { label: 'B短油桶', rx: 676, ry: 336, yaw: -80 },
        { label: 'B包点三楼', rx: 742, ry: 252, yaw: -130 },
      ]),
    },
  ],
  de_vertigo: [
    {
      id: 'vertigo-t-default',
      label: 'T A坡+中路+B楼梯默认',
      side: 'T',
      actors: makeActors('de_vertigo', 'T', [
        { label: 'A坡黄布主攻', rx: 608, ry: 710, z: 11800, yaw: 55 },
        { label: 'A坡补枪', rx: 632, ry: 760, z: 11800, yaw: 70 },
        { label: '中路架点', rx: 432, ry: 448, z: 11800, yaw: 85 },
        { label: 'B楼梯控图', rx: 192, ry: 436, z: 11800, yaw: 90 },
        { label: 'B梯断后', rx: 204, ry: 500, z: 11520, yaw: 90 },
      ]),
    },
    {
      id: 'vertigo-ct-default',
      label: 'CT 标准 2A-1中-2B 防守',
      side: 'CT',
      actors: makeActors('de_vertigo', 'CT', [
        { label: 'A斜坡近点', rx: 682, ry: 616, z: 11800, yaw: -115 },
        { label: 'A包点沙袋', rx: 718, ry: 572, z: 11800, yaw: -135 },
        { label: '中路电梯', rx: 520, ry: 432, z: 11800, yaw: -180 },
        { label: 'B电箱架梯', rx: 320, ry: 256, z: 11800, yaw: -170 },
        { label: 'B白箱包点', rx: 222, ry: 232, z: 11800, yaw: -95 },
      ]),
    },
  ],
};

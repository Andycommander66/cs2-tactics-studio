import type { ReplayDemo } from '../../types/replay';
import { CS_MAPS } from '../maps';
import { buildSimulatedRound, rxToWorld } from './simBuilder';

const N = CS_MAPS.de_nuke;
const WU = (rx: number, ry: number, z = -100) => rxToWorld(N, rx, ry, z);
const WL = (rx: number, ry: number, z = -660) => rxToWorld(N, rx, ry, z);

const r1 = buildSimulatedRound(N, {
  number: 1,
  score: [0, 1],
  winner: 'T',
  reason: 'bomb_exploded',
  durationSec: 44,
  ctEquip: 23100,
  tEquip: 24400,
  actors: [
    // CT Players
    {
      id: 1,
      side: 'CT',
      waypoints: [
        { t: 0, rx: 834, ry: 502, z: -100, yaw: 180, weapon: 'm4a1_silencer' },
        { t: 7, rx: 660, ry: 470, z: 40, yaw: 180, weapon: 'm4a1_silencer' }, // Heaven
        { t: 19, rx: 590, ry: 508, z: -100, yaw: -90, weapon: 'm4a1_silencer' }, // Drop A
        { t: 27, rx: 562, ry: 572, z: -660, yaw: -90, weapon: 'm4a1_silencer' }, // Drop Vents to Lower!
      ],
    },
    {
      id: 2,
      side: 'CT',
      waypoints: [
        { t: 0, rx: 810, ry: 540, z: -100, yaw: 180, weapon: 'awp' },
        { t: 7, rx: 676, ry: 670, z: -100, yaw: 195, weapon: 'awp', scoped: true }, // Outside Garage/Secret
        { t: 16, rx: 696, ry: 680, z: -400, yaw: 180, weapon: 'awp' },
      ],
    },
    {
      id: 3,
      side: 'CT',
      waypoints: [
        { t: 0, rx: 800, ry: 480, z: -100, yaw: 180, weapon: 'm4a1' },
        { t: 7, rx: 582, ry: 368, z: -100, yaw: 180, weapon: 'm4a1' }, // Ramp upper
        { t: 18, rx: 582, ry: 430, z: -660, yaw: -90, weapon: 'm4a1' }, // Ramp lower rotate!
        { t: 28, rx: 584, ry: 506, z: -660, yaw: -90, weapon: 'm4a1' },
      ],
    },
    {
      id: 4,
      side: 'CT',
      waypoints: [
        { t: 0, rx: 780, ry: 510, z: -100, yaw: 180, weapon: 'mp9' },
        { t: 8, rx: 590, ry: 528, z: -660, yaw: -90, weapon: 'mp9' }, // B anchor lower
        { t: 20, rx: 642, ry: 566, z: -660, yaw: -45, weapon: 'mp9' }, // Watch Secret lower
      ],
    },
    {
      id: 5,
      side: 'CT',
      waypoints: [
        { t: 0, rx: 790, ry: 520, z: -100, yaw: 180, weapon: 'm4a1_silencer' },
        { t: 8, rx: 532, ry: 486, z: -100, yaw: 180, weapon: 'm4a1_silencer' }, // Hut
        { t: 21, rx: 562, ry: 572, z: -660, yaw: -80, weapon: 'm4a1_silencer' }, // Vents drop
        { t: 33, rx: 592, ry: 532, z: -660, yaw: 0, weapon: 'm4a1_silencer', defusing: true },
      ],
    },
    // T Players (Outside Smoke Wall -> Secret -> Lower B)
    {
      id: 6,
      side: 'T',
      waypoints: [
        { t: 0, rx: 220, ry: 564, z: -100, yaw: 0, weapon: 'ak47' },
        { t: 8, rx: 510, ry: 676, z: -100, yaw: -10, weapon: 'ak47' }, // Outside
        { t: 14, rx: 696, ry: 680, z: -300, yaw: -30, weapon: 'ak47' }, // Secret
        { t: 20, rx: 678, ry: 632, z: -660, yaw: 135, weapon: 'ak47' }, // Secret Lower!
        { t: 26, rx: 604, ry: 538, z: -660, yaw: 135, weapon: 'ak47' }, // B site
      ],
    },
    {
      id: 7,
      side: 'T',
      waypoints: [
        { t: 0, rx: 230, ry: 576, z: -100, yaw: 0, weapon: 'ak47', hasC4: true },
        { t: 9, rx: 530, ry: 688, z: -100, yaw: 0, weapon: 'ak47', hasC4: true },
        { t: 15, rx: 696, ry: 680, z: -350, yaw: 0, weapon: 'ak47', hasC4: true },
        { t: 21, rx: 674, ry: 610, z: -660, yaw: 145, weapon: 'ak47', hasC4: true },
        { t: 26, rx: 590, ry: 528, z: -660, yaw: 160, weapon: 'c4', hasC4: true, planting: true },
        { t: 30, rx: 648, ry: 522, z: -660, yaw: 175, weapon: 'ak47' }, // Decon hold
      ],
    },
    {
      id: 8,
      side: 'T',
      waypoints: [
        { t: 0, rx: 245, ry: 550, z: -100, yaw: 0, weapon: 'ak47' },
        { t: 8, rx: 468, ry: 508, z: -100, yaw: 0, weapon: 'ak47' }, // Lobby lurk
        { t: 17, rx: 540, ry: 410, z: -100, yaw: 45, weapon: 'ak47' }, // Ramp pressure
        { t: 25, rx: 574, ry: 400, z: -660, yaw: -90, weapon: 'ak47' }, // Ramp lower pinch
      ],
    },
    {
      id: 9,
      side: 'T',
      waypoints: [
        { t: 0, rx: 235, ry: 590, z: -100, yaw: -15, weapon: 'ak47' },
        { t: 7, rx: 410, ry: 668, z: -100, yaw: -10, weapon: 'smokegrenade' }, // Outside smoke thrower
        { t: 16, rx: 688, ry: 680, z: -350, yaw: 10, weapon: 'ak47' },
        { t: 23, rx: 660, ry: 560, z: -660, yaw: 150, weapon: 'ak47' },
      ],
    },
    {
      id: 10,
      side: 'T',
      waypoints: [
        { t: 0, rx: 215, ry: 545, z: -100, yaw: 0, weapon: 'awp' },
        { t: 10, rx: 486, ry: 690, z: -100, yaw: 0, weapon: 'awp', scoped: true },
        { t: 22, rx: 696, ry: 680, z: -200, yaw: 10, weapon: 'awp' },
      ],
    },
  ],
  events: [
    {
      type: 'grenade',
      id: 'n_r1_s1',
      grenadeType: 'smoke',
      throwerId: 9,
      throwerSide: 'T',
      sec: 6.5,
      detSec: 8.8,
      endSec: 26.8,
      from: WU(410, 668),
      to: WU(574, 668), // Outside smoke wall 1
    },
    {
      type: 'grenade',
      id: 'n_r1_s2',
      grenadeType: 'smoke',
      throwerId: 9,
      throwerSide: 'T',
      sec: 7.4,
      detSec: 9.8,
      endSec: 27.8,
      from: WU(418, 672),
      to: WU(642, 668), // Outside smoke wall 2
    },
    {
      type: 'kill',
      sec: 15.6,
      attackerId: 6,
      victimId: 2,
      attackerSide: 'T',
      victimSide: 'CT',
      weapon: 'ak47',
      headshot: true,
      ax: WU(690, 680)[0],
      ay: WU(690, 680)[1],
      az: -260,
      vx: WU(696, 680)[0],
      vy: WU(696, 680)[1],
      vz: -400,
    },
    {
      type: 'kill',
      sec: 22.8,
      attackerId: 6,
      victimId: 4,
      attackerSide: 'T',
      victimSide: 'CT',
      weapon: 'ak47',
      ax: WL(660, 588)[0],
      ay: WL(660, 588)[1],
      az: -660,
      vx: WL(642, 566)[0],
      vy: WL(642, 566)[1],
      vz: -660,
    },
    {
      type: 'bomb_planted',
      sec: 29.4,
      playerId: 7,
      site: 'B',
      x: WL(590, 528)[0],
      y: WL(590, 528)[1],
      z: -660,
    },
    {
      type: 'kill',
      sec: 30.2,
      attackerId: 3,
      victimId: 8,
      attackerSide: 'CT',
      victimSide: 'T',
      weapon: 'm4a1',
      ax: WL(582, 430)[0],
      ay: WL(582, 430)[1],
      az: -660,
      vx: WL(574, 400)[0],
      vy: WL(574, 400)[1],
      vz: -660,
    },
    {
      type: 'kill',
      sec: 31.8,
      attackerId: 7,
      victimId: 1,
      attackerSide: 'T',
      victimSide: 'CT',
      weapon: 'ak47',
      headshot: true,
      ax: WL(648, 522)[0],
      ay: WL(648, 522)[1],
      az: -660,
      vx: WL(562, 572)[0],
      vy: WL(562, 572)[1],
      vz: -660,
    },
    {
      type: 'kill',
      sec: 35.4,
      attackerId: 9,
      victimId: 5,
      attackerSide: 'T',
      victimSide: 'CT',
      weapon: 'ak47',
      ax: WL(648, 556)[0],
      ay: WL(648, 556)[1],
      az: -660,
      vx: WL(592, 532)[0],
      vy: WL(592, 532)[1],
      vz: -660,
    },
  ],
});

export const NUKE_SHOWCASE_DEMO: ReplayDemo = {
  version: 1,
  id: 'nuke-multilevel-showcase',
  title: 'Nuke 双层立体转点精选 (Split / Overlay)',
  source: 'Built-in Multi-Level Showcase',
  meta: {
    map: 'de_nuke',
    tickRate: 64,
    sampleRate: 16,
    teams: { ct: 'Vitality', t: 'MOUZ' },
    players: [
      { id: 1, name: 'ZywOo', slot: 1, initialSide: 'CT' },
      { id: 2, name: 'ropz', slot: 2, initialSide: 'CT' },
      { id: 3, name: 'apEX', slot: 3, initialSide: 'CT' },
      { id: 4, name: 'flameZ', slot: 4, initialSide: 'CT' },
      { id: 5, name: 'mezii', slot: 5, initialSide: 'CT' },
      { id: 6, name: 'xertioN', slot: 1, initialSide: 'T' },
      { id: 7, name: 'siuhy', slot: 2, initialSide: 'T' },
      { id: 8, name: 'Jimpphat', slot: 3, initialSide: 'T' },
      { id: 9, name: 'torzsi', slot: 4, initialSide: 'T' },
      { id: 10, name: 'Brollan', slot: 5, initialSide: 'T' },
    ],
  },
  rounds: [r1],
};

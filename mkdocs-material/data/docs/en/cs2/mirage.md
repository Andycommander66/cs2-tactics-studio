---
title: Mirage Playbook
tags:
  - cs2
  - mirage
comments: false
---

# CS2 — Mirage Playbook

!!! tip "2D Animated Execute (Mirage A-Site Smoke Wall)"
    Press Play to watch 5 synchronized players throw Stairs / Jungle / CT smokes and entry flashes; toggle fullscreen or vector radar in the top bar, or [Launch Full Workbench](./tactics.md).

<div class="cs2-tactics-embed"
     data-mode="strat"
     data-strat="mirage-a-exec-default"
     data-present="1"
     data-style="official"
     data-lang="en"
     data-t="7.5"
     data-height="620px"></div>

### **I. T-Side Executes**

#### **1. Full-Buy Setups**
##### **▶ Connector &amp; A Split**
- **Utility Order**: Mid Window Smoke → Connector Smoke → Jungle Smoke
- **Execution**:
  1. 3 players take mid control and pressure Connector defenders.
  2. Ramp &amp; Palace commit simultaneously while tossing the CT Ticket smoke.
  3. Connector entry listens for site rotations before pinching onto Default.

##### **▶ Short / Catwalk Split**
- **Utility Order**: Window Smoke → Short Smoke → Deep Connector Smoke
- **Execution**:
  1. Mid trio clears Connector while 2 lurk in B Apartments.
  2. Once Short smoke fades, Catwalk duo trades into Ladder/B-Short.
  3. Apartments pair commits once Short presence pulls A defenders.

#### **2. Eco &amp; Mid-Round Principles**
- Keep bank gaps under $1000 and drop upgraded pistols to your sharpest aimer.
- Prioritize Smokes > Molotovs > HE > Flashes in late-round clutches.

### **II. CT-Side Defense**

| Slot | Primary Zone | Core Utility |
|------|--------------|--------------|
| #1   | A Anchor (Ramp/Palace) | Molotov, Smoke, HE, Flash |
| #2   | Connector / Short | Smoke, HE, Flash |
| #3   | Support / Flex | Molotov, Smoke |
| #4   | B Short / Mid | Molotov, Smoke, HE, Flash |
| #5   | Sniper (Window / A) | Molotov, Smoke, Flash |

<!-- cs2-playbook-sections -->

## 1–5 Role & Timing Breakdown (A-Site Execute)

| Slot | Primary Role | Route & Responsibility | Key Utility & Timing Window |
| --- | --- | --- | --- |
| **#1** | A-Ramp Lead Entry | Takes close Ramp space and explodes behind site flashes | Crosses on `t=7.5s` A-wall bloom; clears `Tetris / Sandwich` |
| **#2** | A-Palace Dual Entry | Creeps Palace balcony to pinch site opposite Ramp | Swings on entry flash timing to clear `Default / Firebox` |
| **#3** | Stairs Smoke Anchor | Throws `Stairs Smoke` from T-Ramp step then trades Ramp | `t=6.0s` Stairs smoke -> `t=8.5s` molotov `Under-Palace / Shadow` |
| **#4** | Mid / CT Smoke Flex | Controls Mid with `Window W-Jumpthrow` or covers `Ticket` | `t=1.5s` Mid Window smoke -> rotate `Connector` or `A-Ramp` |
| **#5** | Bombsite Support / Lurker | Carries C4 up A-Ramp or holds `Underpass / Short` flank | Plants `Default / Triple` safe -> post-plant vs `CT / Jungle` |

## Standard Utility Lineup Reference

| Type | Lineup (`proLineups.ts`) | Throw | Stand Anchor | Landmark Cue | Radar Coords (From -> To) |
| --- | --- | --- | --- | --- | --- |
| Smoke | **T 家垃圾桶 VIP 单向烟 (Window)** (`pro-mir-vip`) | `W + Jumpthrow` | T 家垃圾桶右侧死角贴紧 | 按住 W + 跳投对齐中路门框右上凸起 | `(856, 560) -> (422, 462)` |
| Smoke | **A 区跳台一线烟 (Stairs)** (`pro-mir-stairs`) | `Stand Jumpthrow` | T 家阶梯石墩边缘对齐 | 上方木梁右侧端头处跳投 | `(760, 632) -> (522, 594)` |
| Smoke | **B 外超市窗口烟 (Market Window)** (`pro-mir-bmarket`) | `Stand Jumpthrow` | B 二楼外走廊阳台栏杆角 | 远处高楼尖塔右上缺口跳投 | `(412, 232) -> (262, 434)` |
| Flash | **中路高箱进拱门反清闪** (`pro-mir-shortflash`) | `Stand Left-Click` | 中路高箱后方掩体 | 贴天线上方墙沿左键直投 | `(576, 424) -> (498, 492)` |

## Real 10-Round Match Replay & Round Evidence (R3 / R11 / R19)

<div class="cs2-tactics-embed"
     data-mode="replay"
     data-src="./demos/mirage-real.cstec.json.gz"
     data-round="3"
     data-style="official"
     data-lang="en"
     data-height="580px"></div>

> Source: `./demos/mirage-real.cstec.json.gz` (Steam64-anonymized, **10 sampled rounds**)

| Round | Score (CT:T) | Winner | Outcome | CT / T Buy Tier | Plant Site | Kills | Utility Events |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **R1** | 0 : 1 | **T** | Elimination | `Pistol / Eco` vs `ECO` | B | 8 | 4 |
| **R3** | 1 : 2 | **CT** | Bomb Defused | `Full Buy` vs `Full Buy` | A | 8 | 18 |
| **R5** | 1 : 4 | **T** | Elimination | `ECO` vs `Full Buy` | A | 7 | 8 |
| **R7** | 2 : 5 | **T** | Elimination | `Full Buy` vs `Full Buy` | - | 8 | 18 |
| **R9** | 4 : 5 | **CT** | Elimination | `Full Buy` vs `Full Buy` | - | 8 | 11 |
| **R11** | 5 : 6 | **T** | Elimination | `Full Buy` vs `Full Buy` | B | 8 | 18 |
| **R13** | 6 : 7 | **CT** | Elimination | `Pistol / Eco` vs `Pistol / Eco` | - | 6 | 4 |
| **R15** | 8 : 7 | **CT** | Elimination | `Full Buy` vs `Full Buy` | - | 7 | 17 |
| **R17** | 8 : 9 | **T** | Elimination | `Full Buy` vs `Full Buy` | B | 7 | 13 |
| **R19** | 10 : 9 | **CT** | Bomb Defused | `Full Buy` vs `Half Buy` | B | 7 | 18 |

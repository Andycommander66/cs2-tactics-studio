---
title: Vertigo Playbook
tags:
  - cs2
  - vertigo
comments: false
---

# CS2 — Vertigo Dual-Layer Playbook

!!! tip "2D Dual-Floor Replay (Vertigo R1–R13 · Z-Axis Layer Switching)"
    Toggle `Split Dual`, `Overlay`, `Upper Only`, or `Lower Only` layers (`L` shortcut) to inspect lower-spawn climbs and upper A-Site plants/defuses (includes 10 authentic 4-player Wingman rounds); [Launch Full Workbench](./tactics.md).

<div class="cs2-tactics-embed"
     data-mode="replay"
     data-src="./demos/vertigo-real.cstec.json.gz"
     data-round="2"
     data-style="official"
     data-lang="en"
     data-height="620px"></div>

## Multi-Level A-Ramp + Mid/Elevator Split Execute

* **Double Ramp Smoke Wall**: #3 covers **Left Side A / Elevator** while #4 seals **Right Scaffolding**, carving out a safe default plant zone.
* **Ramp Entry Clear**: #1 bounces a **Site Box Molotov** off Yellow scaffolding to flush close anchors before #1/#2 take Sandbags and Default.
* **Z-Axis Mid Pinch**: #5 creeps Lower Mid upward toward **Elevator / Heaven** to punish rotating defenders.

<div class="cs2-tactics-embed"
     data-mode="strat"
     data-strat="vertigo-a-ramp-exec"
     data-present="1"
     data-style="official"
     data-lang="en"
     data-t="8.5"
     data-height="580px"></div>

<!-- cs2-playbook-sections -->

## 1–5 Role & Timing Breakdown

| Slot | Primary Role | Route & Responsibility | Key Utility & Timing Window |
| --- | --- | --- | --- |
| **#1** | A-Ramp Lead Entry | Throws `A-Box Molotov` from Ramp scaffold and breaks Yellow | `t=8.0s` forces Default CTs out behind Sandbags/Boxes |
| **#2** | Side-Ramp Trade | Swings closely behind #1 past the `Double Ramp Smoke Wall` | Clears close `Short / Sidewalk` pockets first |
| **#3** | Left Side A Smoke | Lines up `Elevator / Left Ramp Smoke` from Yellow scaffold | `t=6.0s` shields Ramp climbers from `Mid / Elevator` crosses |
| **#4** | Right Side A Smoke | Throws `Right Scaffolding Smoke` from Steel plates | `t=6.2s` pairs with Left smoke for classic double-smoke plant |
| **#5** | Lower Mid Lurker (Z-Split) | Controls lower Mid (Z-layer) and pinches `Elevator` on execute | Exploits multi-floor audio cues to catch CT B-Heaven rotates |

## Standard Utility Lineup Reference

| Type | Lineup (`proLineups.ts`) | Throw | Stand Anchor | Landmark Cue | Radar Coords (From -> To) |
| --- | --- | --- | --- | --- | --- |
| Smoke | **A 坡封电梯 / 大斜坡左侧烟 (Left Side A)** (`pro-vrt-heaven`) | `Stand Left-Click` | A 坡黄布脚手架右下角 | 对面水泥柱左下铁环直投 | `(604, 744, z=11800) -> (596, 566, z=11800)` |
| Smoke | **A 坡包点后方脚手架烟 (Right Side A)** (`pro-vrt-right`) | `Stand Left-Click` | A 坡钢板堆后卡位 | 铁架顶框右转角反弹左键直投 | `(648, 728, z=11800) -> (744, 594, z=11800)` |
| Smoke | **B 楼梯封电箱/警中连接烟 (CT / Electric)** (`pro-vrt-belec`) | `Stand Left-Click` | B 楼梯下栏杆缺口蹲起 | 走廊白铁皮边缘右上点左键直投 | `(192, 436, z=11800) -> (348, 250, z=11800)` |
| Molotov | **A 坡黄布反弹包点大箱清点燃烧瓶** (`pro-vrt-molo`) | `Run Jumpthrow` | A 坡黄布左侧铁架角落 | 顶棚照明灯框左边缘前冲跳投 | `(622, 744, z=11800) -> (742, 578, z=11800)` |

## Embedded Real Demo Round Evidence

!!! note "Sample Scope: The embedded replay above is an authentic 4-player dual-layer Wingman recording validating the `lowerMaxZ = 11700` cutoff and A-Site plant/defuse timelines; the 1–5 role breakdown and animated Strat Board cover full 5v5 competitive execution."

> Source: `./demos/vertigo-real.cstec.json.gz` (Steam64-anonymized, **10 sampled rounds**)

| Round | Score (CT:T) | Winner | Outcome | CT / T Buy Tier | Plant Site | Kills | Utility Events |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **R1** | 1 : 0 | **CT** | Elimination | `ECO` vs `ECO` | - | 2 | 0 |
| **R2** | 2 : 0 | **CT** | Bomb Defused | `Force Buy` vs `ECO` | A | 3 | 1 |
| **R3** | 2 : 1 | **T** | Elimination | `Force Buy` vs `Force Buy` | - | 3 | 4 |
| **R5** | 3 : 2 | **T** | Elimination | `Force Buy` vs `Force Buy` | - | 2 | 5 |
| **R6** | 3 : 3 | **T** | Elimination | `Pistol / Eco` vs `Force Buy` | A | 2 | 3 |
| **R8** | 4 : 4 | **CT** | Bomb Defused | `Force Buy` vs `Force Buy` | A | 2 | 6 |
| **R9** | 5 : 4 | **CT** | Elimination | `ECO` vs `ECO` | - | 2 | 0 |
| **R10** | 6 : 4 | **CT** | Elimination | `Force Buy` vs `ECO` | - | 2 | 7 |
| **R12** | 7 : 5 | **CT** | Elimination | `Force Buy` vs `Force Buy` | - | 2 | 6 |
| **R13** | 8 : 5 | **CT** | Bomb Defused | `Force Buy` vs `ECO` | A | 3 | 4 |

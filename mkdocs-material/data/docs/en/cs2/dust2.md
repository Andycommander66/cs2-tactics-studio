---
title: Dust II Playbook
tags:
  - cs2
  - dust2
comments: false
---

# CS2 — Dust II Playbook

!!! tip "2D Competitive Replay (Dust II Match R1 / R3 / R11 / R15 · 10 Sampled Rounds)"
    Supports auto-advancing rounds, 0.25x–4x speed, POV camera follow, 3-mode heatmaps, and economy HUD, or drop your own `.dem` file; [Launch Full Workbench](./tactics.md).

<div class="cs2-tactics-embed"
     data-mode="replay"
     data-src="./demos/real-match.cstec.json.gz"
     data-round="3"
     data-style="official"
     data-lang="en"
     data-height="620px"></div>

## T-Side Executes

### 1. **Fast B Rush Execute**
* 3 Smokes, 1 Molotov, 3 Flashes
* Entry #1: Xbox / Mid isolation smoke, lead entry flash
* Entry #2: Fast B-Doors smoke, fake-door flash, anti-rush B-tunnel molotov
* Entry #3: Fast Window smoke, site full-blind flash
* Support #4: Deep site flash, hold close B1 angle
* Lurker #5: Lower Tunnel jump-spot and mid lurk

<div class="cs2-tactics-embed"
     data-mode="strat"
     data-strat="dust2-b-rush-exec"
     data-present="1"
     data-style="official"
     data-lang="en"
     data-height="580px"></div>

### 2. **B1 Noise to Mid-Doors Split**

<!-- cs2-playbook-sections -->

## 1–5 Role & Timing Breakdown

| Slot | Primary Role | Route & Responsibility | Key Utility & Timing Window |
| --- | --- | --- | --- |
| **#1** | Lead B-Tunnels Entry | Fastest spawn drives out of Tunnels into Back Plat / Car | Toss `Xbox Smoke` or flash lead corner (`0–4s`) and force site trades |
| **#2** | B-Doors Smoke & Trade | Follows #1 tightly to isolate CT Doors before swing | `t=4.5s` `Fast B-Doors Smoke`, pre-molly close B1 |
| **#3** | Window Smoke & Site Control | Throws `Fast Window Smoke` and flashes deep back-site | `t=5.5s` Window smoke -> high flash -> anchor `Doors / Window` |
| **#4** | Site Flash Support | Drops double over-tunnel pop flashes cleanly behind entries | Delay pop flashes until #1 crosses tunnel threshold; hold `Back Plat` |
| **#5** | Lower Tunnel / Mid Lurker | Spot-jumps Lower Tunnel to deny CT Mid pushes | `t=12s+` catch Mid-to-B rotators or pinch through B Doors |

## Standard Utility Lineup Reference

| Type | Lineup (`proLineups.ts`) | Throw | Stand Anchor | Landmark Cue | Radar Coords (From -> To) |
| --- | --- | --- | --- | --- | --- |
| Smoke | **T 家中路 XBox 经典跳投烟** (`pro-d2-xbox`) | `Stand Jumpthrow` | T 家高台右侧红墙角顶死 | 天线杆最左横线交点跳投 | `(386, 868) -> (516, 408)` |
| Smoke | **A 大抢点过警家深烟 (CT Cross)** (`pro-d2-ctcross`) | `Stand Left-Click` | A 大蓝车旁墙角贴死 | A 平台砖墙缺口斜线左键直投 | `(856, 384) -> (692, 224)` |
| Smoke | **B 洞快 B 门过点烟** (`pro-d2-bdoor`) | `Run Jumpthrow` | B 洞深处右侧墙边 | 洞顶横梁右上角垫步前冲跳投 | `(222, 540) -> (290, 244)` |
| Molotov | **A 门外弹墙 A 大坑/蓝车火** (`pro-d2-car-molo`) | `Stand Left-Click` | A 门门框外缘贴墙 | 斜对蓝箱右角墙壁反弹投掷 | `(792, 594) -> (882, 494)` |

## Embedded Real Demo Round Evidence

> Source: `./demos/real-match.cstec.json.gz` (Steam64-anonymized, **10 sampled rounds**)

| Round | Score (CT:T) | Winner | Outcome | CT / T Buy Tier | Plant Site | Kills | Utility Events |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **R1** | 1 : 0 | **CT** | Bomb Defused | `Pistol / Eco` vs `Pistol / Eco` | B | 8 | 4 |
| **R3** | 1 : 2 | **T** | Bomb Exploded | `ECO` vs `Full Buy` | B | 5 | 18 |
| **R5** | 2 : 3 | **T** | Bomb Exploded | `Full Buy` vs `Full Buy` | B | 5 | 28 |
| **R7** | 2 : 5 | **T** | Elimination | `Half Buy` vs `Full Buy` | B | 8 | 29 |
| **R9** | 3 : 6 | **T** | Bomb Exploded | `Full Buy` vs `Full Buy` | B | 7 | 20 |
| **R11** | 3 : 8 | **T** | Bomb Exploded | `Half Buy` vs `Full Buy` | A | 8 | 17 |
| **R13** | 3 : 10 | **T** | Elimination | `Pistol / Eco` vs `Pistol / Eco` | - | 6 | 4 |
| **R15** | 3 : 12 | **T** | Elimination | `Half Buy` vs `Full Buy` | A | 8 | 17 |
| **R17** | 4 : 13 | **CT** | Elimination | `Full Buy` vs `Full Buy` | - | 6 | 11 |
| **R19** | 5 : 14 | **CT** | Elimination | `Full Buy` vs `Full Buy` | - | 6 | 28 |

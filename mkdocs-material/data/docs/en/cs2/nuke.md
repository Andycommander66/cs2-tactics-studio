---
title: Nuke Playbook
tags:
  - cs2
  - nuke
comments: false
---

# CS2 — Nuke Dual-Layer Playbook

!!! tip "2D Multi-Floor Replay (Nuke Upper &amp; Lower R1 / R7 / R14 / R16 · 10 Sampled Rounds)"
    Switch between `Split Dual`, `Overlay`, `Upper Only`, and `Lower Only` layers (`L` shortcut) to follow outside crosses, Secret drops, and Ramp/B executes; [Launch Full Workbench](./tactics.md).

<div class="cs2-tactics-embed"
     data-mode="replay"
     data-src="./demos/nuke-real.cstec.json.gz"
     data-round="7"
     data-style="official"
     data-lang="en"
     data-height="620px"></div>

## Outside Smoke Wall to Secret B Pinch

* **Slots #1–#3**: Throw synchronized Red-box close, middle, and Main crossing smokes from T Spawn, then push Secret to B.
* **Slot #5**: Lurks outside Yard / Ramp to hold Garage and Heaven rotations.
* **Slot #1**: Draws attention outside before dropping Vents to sandwich B Site with Decon smoke planted for Safe.

<div class="cs2-tactics-embed"
     data-mode="strat"
     data-strat="nuke-outside-secret-b"
     data-present="1"
     data-style="official"
     data-lang="en"
     data-t="8.0"
     data-height="580px"></div>

<!-- cs2-playbook-sections -->

## 1–5 Role & Timing Breakdown

| Slot | Primary Role | Route & Responsibility | Key Utility & Timing Window |
| --- | --- | --- | --- |
| **#1** | Close Red / Vents Split | Throws first Outside Red smoke, pressures Main, then drops Vents | `t=3.5s` `Red-Box Close Smoke` -> `t=10.5s` drop `Vents` to B |
| **#2** | Mid Yard / Secret Lead | Covers Yard middle cross smoke then leads pack down `Secret` | `t=4.0s` Mid smoke -> `t=8.0s` clear lower `Secret / Ramp` stairs |
| **#3** | Garage Smoke / B-Utility | Runs from T-Door with `Main/Garage Smoke` -> `Decon Smoke` | `t=4.5s` complete Outside wall -> seal `Decon` once in B |
| **#4** | Lobby / Ramp Pressure | Works `Trophy / Ramp` solo to pin B-Heaven AWP attention | Holds late Lobby control before regrouping on `Secret / Ramp` |
| **#5** | Hut / Skylight Support | Breaks Lobby skylights with `Hut Top Molotov` -> Secret flank | `t=5.0s` `Hut Molotov` forces Upper rotators to hesitate |

## Standard Utility Lineup Reference

| Type | Lineup (`proLineups.ts`) | Throw | Stand Anchor | Landmark Cue | Radar Coords (From -> To) |
| --- | --- | --- | --- | --- | --- |
| Smoke | **外场红箱近点一线烟** (`pro-nk-out1`) | `Run Jumpthrow` | T 家铁门外侧墙沿 | 大仓屋檐钢架右上角跑投 | `(330, 620, z=-100) -> (542, 650, z=-100)` |
| Molotov | **破门震楼清铁屋顶/包点三楼火** (`pro-nk-hut`) | `Run Jumpthrow` | 大厅破门外侧通道 | 对天窗高玻璃边角跑动投掷 | `(452, 504, z=-100) -> (556, 486, z=-100)` |
| Smoke | **下层 B 区单门烟 (Decon)** (`pro-nk-decon`) | `Stand Left-Click` | K1 下层入口墙壁侧身 | 单门门框内沿反弹直投 | `(660, 608, z=-660) -> (648, 520, z=-660)` |
| Smoke | **外场大仓 / 正门二段烟墙 (Garage)** (`pro-nk-garage`) | `Run Jumpthrow` | 红箱前一线烟第 3 身位起步线 | 铁门右上角电线交叉点垫步跑投 | `(348, 642, z=-100) -> (652, 644, z=-100)` |

## Embedded Real Demo Round Evidence

> Source: `./demos/nuke-real.cstec.json.gz` (Steam64-anonymized, **10 sampled rounds**)

| Round | Score (CT:T) | Winner | Outcome | CT / T Buy Tier | Plant Site | Kills | Utility Events |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **R1** | 1 : 0 | **CT** | Elimination | `Pistol / Eco` vs `ECO` | - | 6 | 0 |
| **R2** | 2 : 0 | **CT** | Elimination | `Half Buy` vs `ECO` | - | 5 | 7 |
| **R4** | 4 : 0 | **CT** | Elimination | `Full Buy` vs `Pistol / Eco` | - | 7 | 12 |
| **R6** | 5 : 1 | **CT** | Elimination | `Full Buy` vs `Full Buy` | - | 7 | 23 |
| **R7** | 6 : 1 | **CT** | Bomb Defused | `Full Buy` vs `Full Buy` | A | 7 | 15 |
| **R9** | 8 : 1 | **CT** | Elimination | `Full Buy` vs `Half Buy` | - | 6 | 16 |
| **R11** | 9 : 2 | **CT** | Elimination | `Full Buy` vs `Full Buy` | - | 6 | 11 |
| **R12** | 10 : 2 | **CT** | Elimination | `Full Buy` vs `Full Buy` | - | 7 | 11 |
| **R14** | 10 : 4 | **T** | Elimination | `Force Buy` vs `Half Buy` | A | 7 | 3 |
| **R16** | 12 : 4 | **CT** | Bomb Defused | `Full Buy` vs `ECO` | B | 7 | 12 |

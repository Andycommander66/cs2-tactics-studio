---
title: Overpass Playbook
tags:
  - cs2
  - overpass
comments: false
---

# CS2 — Overpass Playbook

!!! tip "2D Real Match Replay &amp; B-Site Water/Monster Execute (R1–R15)"
    Upper player loads 10 real recorded rounds (2v2 Wingman match sample verifying radar mapping &amp; duels); below is the complete **5v5 B-Short + Monster Split** animated playbook. [Launch Full Workbench](./tactics.md)

<div class="cs2-tactics-embed"
     data-mode="replay"
     data-src="./demos/overpass-real.cstec.json.gz"
     data-round="4"
     data-style="official"
     data-lang="en"
     data-height="620px"></div>

## T-Side B-Short (Water) + Monster Split Execute

* **Water Control**: #2, #3, and #4 secure Canal / Construction early to clear close CT aggression.
* **Isolation Smokes**: #3 throws **Heaven Smoke** while #4 seals **CT Bridge** simultaneously to shield the site cross.
* **Monster Pinch**: #1 molotovs **Barrels** before swinging Monster behind high site flashes for a safe Pillar plant.

<div class="cs2-tactics-embed"
     data-mode="strat"
     data-strat="overpass-b-short-monster"
     data-present="1"
     data-style="official"
     data-lang="en"
     data-t="8.5"
     data-height="580px"></div>

<!-- cs2-playbook-sections -->

## 1–5 Role & Timing Breakdown

| Slot | Primary Role | Route & Responsibility | Key Utility & Timing Window |
| --- | --- | --- | --- |
| **#1** | Monster Pipe Entry | Throws `Barrels Molotov` and explodes fast out of Monster | `t=8.5s` pushes past flushing molotov to claim close Pillar |
| **#2** | B-Short / Water Entry | Claims Water pillars with #3/#4 and swings `Toxic / Default` | Crosses once `Heaven + Bridge` smokes shield Construction |
| **#3** | Heaven Smoke | Throws `Heaven Smoke` from Water wooden board anchor | `t=6.5s` removes vertical sniper vision from B-Heaven |
| **#4** | Bridge Smoke & Planter | Isolates `CT Bridge` from Water half-wall and carries C4 | `t=7.0s` Bridge smoke -> plants safe `Pillar / Default` |
| **#5** | Playground / Toilets Lurk | Pressures Long/Toilets to stall CT rotations onto B | Cuts off late `Bank / Connector` retakes post-plant |

## Standard Utility Lineup Reference

| Type | Lineup (`proLineups.ts`) | Throw | Stand Anchor | Landmark Cue | Radar Coords (From -> To) |
| --- | --- | --- | --- | --- | --- |
| Smoke | **水路 B 三楼封狙击烟 (Heaven)** (`pro-ovp-heaven`) | `Stand Jumpthrow` | 水路石墙木牌中心贴紧 | 三楼铁皮房顶左上角跳投 | `(768, 642) -> (742, 252)` |
| Smoke | **厕所外 A 包点银行/垃圾桶烟 (Bank)** (`pro-ovp-bank`) | `Stand Jumpthrow` | 气球旁厕所外墙角 | 大树冠右上蓝天亮缝跳投 | `(412, 412) -> (528, 134)` |
| Molotov | **怪物长管清油桶火 (Barrels)** (`pro-ovp-barrel`) | `Run Jumpthrow` | 长管入口右侧掩体边缘 | 水泥门梁上沿中点跑投 1 步 | `(852, 468) -> (662, 342)` |
| Smoke | **水路 B 包点 CT 桥下过点烟 (Bridge)** (`pro-ovp-bridge`) | `Stand Left-Click` | 水路石柱右侧半墙卡位 | 木桥外角铁栏杆顶左键站投 | `(744, 616) -> (660, 292)` |

## Embedded Real Demo Round Evidence

!!! note "Sample Scope: The embedded replay above is an authentic 4-player Wingman match recording used to verify Overpass coordinate accuracy; the 1–5 role breakdown and animated Strat Board cover full 5v5 competitive execution."

> Source: `./demos/overpass-real.cstec.json.gz` (Steam64-anonymized, **10 sampled rounds**)

| Round | Score (CT:T) | Winner | Outcome | CT / T Buy Tier | Plant Site | Kills | Utility Events |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **R1** | 1 : 0 | **CT** | Elimination | `ECO` vs `ECO` | - | 2 | 0 |
| **R2** | 1 : 1 | **T** | Elimination | `Force Buy` vs `Pistol / Eco` | - | 2 | 0 |
| **R4** | 3 : 1 | **CT** | Elimination | `Force Buy` vs `Force Buy` | - | 3 | 0 |
| **R5** | 4 : 1 | **CT** | Elimination | `Half Buy` vs `Pistol / Eco` | - | 2 | 0 |
| **R7** | 6 : 1 | **CT** | Elimination | `Force Buy` vs `Force Buy` | - | 3 | 0 |
| **R9** | 6 : 3 | **T** | Elimination | `ECO` vs `ECO` | - | 2 | 0 |
| **R10** | 7 : 3 | **CT** | Elimination | `Pistol / Eco` vs `Force Buy` | - | 3 | 0 |
| **R12** | 9 : 3 | **CT** | Elimination | `Force Buy` vs `Force Buy` | - | 3 | 0 |
| **R13** | 10 : 3 | **CT** | Elimination | `Half Buy` vs `ECO` | - | 2 | 0 |
| **R15** | 11 : 4 | **T** | Elimination | `Half Buy` vs `Force Buy` | - | 3 | 0 |

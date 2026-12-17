---
title: Anubis Playbook
tags:
  - cs2
  - anubis
comments: false
---

# CS2 — Anubis Playbook

!!! tip "2D Canal Control &amp; A-Site Execute Replay (R1 / R5 / R8 / R13 · 10 Sampled Rounds)"
    Press Play to review Canal/Water timings, Mid Bridge trades, and A-Main execute utility; [Launch Full Workbench](./tactics.md).

<div class="cs2-tactics-embed"
     data-mode="replay"
     data-src="./demos/anubis-pro.cstec.json.gz"
     data-round="5"
     data-style="official"
     data-lang="en"
     data-height="620px"></div>

## Classic T-Side Canal + A-Main Execute

* **Water Control**: #2 and #3 take Canal/Bridge early to deny mid info and threaten Connector splits.
* **A-Site Smokes**: #4 and #5 throw **Heaven** and **Plateau/Camera** smokes together while #1 molotovs Default Plat.
* **Synchronized Swing**: Entry pairs push behind the high A-Main flash, plant safe, and hold Heaven/Water retakes.

<div class="cs2-tactics-embed"
     data-mode="strat"
     data-strat="anubis-a-exec"
     data-present="1"
     data-style="official"
     data-lang="en"
     data-t="9.0"
     data-height="580px"></div>

<!-- cs2-playbook-sections -->

## 1–5 Role & Timing Breakdown

| Slot | Primary Role | Route & Responsibility | Key Utility & Timing Window |
| --- | --- | --- | --- |
| **#1** | A-Main Lead Entry | Throws `A-Main anti-push molotov` and entries toward Pillars | `t=7.5s` exits A-Main behind high site flash |
| **#2** | Canal / Water Anchor | Takes early Canal control below `Mid Bridge` | Cuts off `Connector` info while pressuring Water rotators |
| **#3** | Connector Smoke & Lurk | Seals `Connector` from Mid steps and pinches A or B | `t=6.0s` Connector smoke -> syncs noise during A-Main hit |
| **#4** | Heaven Smoke | Throws `Heaven Smoke` from A-steps railing corner | `t=7.2s` blocks Heaven sniper and CT retake ledge |
| **#5** | Camera Smoke & Planter | Isolates `Camera / Plat` and carries C4 onto site | Anchors post-plant vs `Heaven` smoke gaps & Canal |

## Standard Utility Lineup Reference

| Type | Lineup (`proLineups.ts`) | Throw | Stand Anchor | Landmark Cue | Radar Coords (From -> To) |
| --- | --- | --- | --- | --- | --- |
| Smoke | **A 厅天台封视野烟 (Heaven)** (`pro-anb-heaven`) | `Stand Jumpthrow` | A 外楼梯石栏右侧角落 | 棕榈树梢右侧墙面装饰缺口跳投 | `(774, 578) -> (670, 224)` |
| Smoke | **中路大桥小黑屋烟 (Connector)** (`pro-anb-midcon`) | `Stand Left-Click` | 中路阶梯左侧石壁贴紧 | 门拱上方阳光线交角左键直投 | `(558, 560) -> (454, 488)` |
| Smoke | **B 门外后柱 / 警家夹角烟** (`pro-anb-bpalace`) | `Stand Jumpthrow` | B 外残垣墙体左侧卡位 | 石柱顶端天空正中点跳投 | `(272, 692) -> (348, 342)` |
| Molotov | **A 大厅防前压楼梯燃烧瓶** (`pro-anb-amain-molo`) | `Stand Left-Click` | A 厅台阶底角贴墙 | 墙檐拱门右缘石柱中段左键直投 | `(776, 558) -> (792, 412)` |

## Embedded Real Demo Round Evidence

> Source: `./demos/anubis-pro.cstec.json.gz` (Steam64-anonymized, **10 sampled rounds**)

| Round | Score (CT:T) | Winner | Outcome | CT / T Buy Tier | Plant Site | Kills | Utility Events |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **R1** | 0 : 1 | **T** | Elimination | `Pistol / Eco` vs `Pistol / Eco` | - | 7 | 0 |
| **R2** | 0 : 2 | **T** | Elimination | `Force Buy` vs `Half Buy` | - | 8 | 0 |
| **R3** | 0 : 3 | **T** | Elimination | `Force Buy` vs `Full Buy` | - | 8 | 0 |
| **R5** | 1 : 4 | **T** | Elimination | `Full Buy` vs `Half Buy` | - | 9 | 0 |
| **R6** | 2 : 4 | **CT** | Elimination | `Full Buy` vs `Full Buy` | - | 7 | 0 |
| **R8** | 4 : 4 | **CT** | Elimination | `Full Buy` vs `Half Buy` | - | 9 | 0 |
| **R9** | 4 : 5 | **T** | Elimination | `Pistol / Eco` vs `ECO` | - | 7 | 0 |
| **R10** | 4 : 6 | **T** | Elimination | `ECO` vs `Half Buy` | - | 5 | 0 |
| **R12** | 4 : 8 | **T** | Elimination | `Half Buy` vs `Full Buy` | - | 7 | 0 |
| **R13** | 5 : 8 | **CT** | Elimination | `Full Buy` vs `Full Buy` | - | 8 | 0 |

---
title: Ancient Playbook
tags:
  - cs2
  - ancient
comments: false
---

# CS2 — Ancient Playbook

!!! tip "2D Mid Control &amp; Donut A-Split Replay (R1 / R5 / R11 / R19 · 10 Sampled Rounds)"
    Press Play to inspect Mid/Jaguar utility duels, Temple/CT smoke isolation, and post-plant crossfires; [Launch Full Workbench](./tactics.md).

<div class="cs2-tactics-embed"
     data-mode="replay"
     data-src="./demos/ancient-real.cstec.json.gz"
     data-round="5"
     data-style="official"
     data-lang="en"
     data-height="620px"></div>

## Classic T-Side A-Main + Donut Split Execute

* **Mid Pressure**: #2 and #3 contest Red/Jaguar to gain Donut timing and freeze CT rotations.
* **Utility Wall**: Throw synchronized **Temple** + **CT Lane** smokes from A Main, followed by a **Default Box** molotov.
* **Dual-Prong Hit**: Pop over-site flash as Donut and A Main swing together, securing default plant vs. Temple retakes.

<div class="cs2-tactics-embed"
     data-mode="strat"
     data-strat="ancient-a-exec"
     data-present="1"
     data-style="official"
     data-lang="en"
     data-t="9.5"
     data-height="580px"></div>

<!-- cs2-playbook-sections -->

## 1–5 Role & Timing Breakdown

| Slot | Primary Role | Route & Responsibility | Key Utility & Timing Window |
| --- | --- | --- | --- |
| **#1** | A-Main Entry | Anchors A-Main entrance and explodes past `Default Box` | `t=8.0s` exits behind site flash to claim front site space |
| **#2** | Mid / Donut Entry | Fights Red room and leads the `Donut` side of the A-pinch | `t=5.5s` gains Mid -> times `Donut` swing with A-Main |
| **#3** | Red Room Smoke | Throws opening `Mid Red Smoke` from T-steps then supports Mid | `t=2.5s` cuts Mid AWP line cleanly for early Jaguar fight |
| **#4** | Temple Smoke + Donut Molly | Locks `Temple Smoke` from A-steps and molotovs `Donut` | `t=7.0s` Temple smoke -> `t=7.8s` Donut entry molotov |
| **#5** | CT Lane Smoke & Planter | Seals `CT Lane` and plants safe C4 inside site cover | Holds post-plant angles toward `Temple / CT Red` |

## Standard Utility Lineup Reference

| Type | Lineup (`proLineups.ts`) | Throw | Stand Anchor | Landmark Cue | Radar Coords (From -> To) |
| --- | --- | --- | --- | --- | --- |
| Smoke | **T 家抢中路黑屋红房烟 (Red)** (`pro-anc-mid`) | `Stand Jumpthrow` | T 家出生台阶左下角卡位 | 遗迹神庙门框左上树叶交点跳投 | `(534, 838) -> (534, 344)` |
| Smoke | **A 区神庙封门烟 (Temple)** (`pro-anc-temple`) | `Stand Jumpthrow` | A 大厅外侧石阶卡角 | 高柱顶梢右侧缺口跳投 | `(236, 520) -> (306, 224)` |
| Smoke | **B 坡 B 小黑屋隔离烟 (Cave)** (`pro-anc-cave`) | `Stand Jumpthrow` | B 坡木门内侧死角 | 左侧树冠上方墙角交点跳投 | `(706, 650) -> (682, 422)` |
| Molotov | **A 厅进点甜甜圈清点燃烧瓶 (Donut)** (`pro-anc-donut-molo`) | `Stand Left-Click` | A 大厅门框外石墩掩体后 | 左侧门楣内侧砖缝斜投反弹 | `(252, 464) -> (388, 372)` |

## Embedded Real Demo Round Evidence

> Source: `./demos/ancient-real.cstec.json.gz` (Steam64-anonymized, **10 sampled rounds**)

| Round | Score (CT:T) | Winner | Outcome | CT / T Buy Tier | Plant Site | Kills | Utility Events |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **R1** | 0 : 1 | **T** | Elimination | `ECO` vs `Pistol / Eco` | - | 6 | 0 |
| **R3** | 0 : 3 | **T** | Elimination | `Half Buy` vs `Full Buy` | - | 9 | 0 |
| **R5** | 2 : 3 | **CT** | Elimination | `Half Buy` vs `Full Buy` | - | 6 | 0 |
| **R7** | 4 : 3 | **CT** | Elimination | `Full Buy` vs `Half Buy` | - | 8 | 0 |
| **R9** | 6 : 3 | **CT** | Elimination | `Full Buy` vs `Force Buy` | - | 7 | 0 |
| **R11** | 8 : 3 | **CT** | Elimination | `Full Buy` vs `Half Buy` | - | 9 | 0 |
| **R13** | 10 : 3 | **CT** | Elimination | `Full Buy` vs `Full Buy` | - | 5 | 0 |
| **R15** | 12 : 3 | **CT** | Elimination | `Full Buy` vs `Half Buy` | - | 8 | 0 |
| **R17** | 12 : 5 | **T** | Elimination | `Force Buy` vs `Half Buy` | - | 7 | 0 |
| **R19** | 13 : 6 | **CT** | Elimination | `Half Buy` vs `Full Buy` | - | 7 | 0 |

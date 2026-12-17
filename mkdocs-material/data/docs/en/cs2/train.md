---
title: Train Playbook
tags:
  - cs2
  - train
comments: false
---

# CS2 — Train Playbook

!!! tip "2D Match Replay &amp; Z-Connector / Ivy A-Split Breakdown (R1–R8)"
    Features 8 anonymized competitive 5v5 rounds (including A-Site plants &amp; retakes); toggle vector radar or multi-floor view anytime, or [Launch Full Workbench](./tactics.md).

<div class="cs2-tactics-embed"
     data-mode="replay"
     data-src="./demos/train-real.cstec.json.gz"
     data-round="5"
     data-style="official"
     data-lang="en"
     data-height="620px"></div>

## T-Side Main + Ivy A-Site Split Execute

* **Primary Smokes**: #3 seals **Z-Connector** from T-Main train while #4 throws the **Camera / CT Mid** cross smoke.
* **Synchronized Pinch**: #2 explodes out of **Ivy** alongside #1/#3/#4 swinging T-Main around Old Bomb.
* **Popdog Control**: #5 holds **Ladder / Popdog** to freeze fast B rotators and deny early information.

<div class="cs2-tactics-embed"
     data-mode="strat"
     data-strat="train-a-exec"
     data-present="1"
     data-style="official"
     data-lang="en"
     data-t="8.5"
     data-height="580px"></div>

<!-- cs2-playbook-sections -->

## 1–5 Role & Timing Breakdown

| Slot | Primary Role | Route & Responsibility | Key Utility & Timing Window |
| --- | --- | --- | --- |
| **#1** | T-Main Lead Entry | Takes close T-Main timing to punch around `Old Bomb / Red Train` | Swings once `Z-Connector` smoke blooms + site pop flashes land |
| **#2** | Ivy Split Entry | Works `Ivy` corridor to pinch `A-Site` with T-Main duo | Breaks into site at `t=10.5s` behind `Ivy / Camera Smoke` |
| **#3** | Connector Smoke Anchor | Throws `Z-Connector Smoke` from T-Main green train corner | `t=6.0s` denies Olof/CT Connector AWP crossfires |
| **#4** | Camera / CT Mid Smoke | Lines up `T-Main Camera Smoke` and throws high entry flashes | `t=6.5s` isolates Upper A cross-angles before execute |
| **#5** | Popdog Ladder Lurker | Controls Popdog entrance to freeze B rotations and catch flanks | Punishes `Connector / Ladder` fast rotators post-plant |

## Standard Utility Lineup Reference

| Type | Lineup (`proLineups.ts`) | Throw | Stand Anchor | Landmark Cue | Radar Coords (From -> To) |
| --- | --- | --- | --- | --- | --- |
| Smoke | **A 大口 Z 字通道烟 (Connector)** (`pro-trn-zcon`) | `Stand Jumpthrow` | T 匪口绿皮车厢角卡死 | 对面红房顶避雷针尖端跳投 | `(358, 434) -> (652, 608)` |
| Smoke | **绿通远点警中隔离烟 (Ivy)** (`pro-trn-ivy`) | `Stand Jumpthrow` | 绿通外火车侧壁贴紧 | 电线上方铁架节点跳投 | `(524, 214) -> (734, 296)` |
| Molotov | **B 走廊二道高台清点燃烧瓶** (`pro-trn-bupper`) | `Run Jumpthrow` | B 走廊高台入口木墙边 | 天花板钢梁下沿垫步投掷 | `(352, 760) -> (576, 738, z=-120)` |
| Smoke | **T 匪口封警亭 / 绿通外过点烟 (Camera)** (`pro-trn-sandwich`) | `Stand Jumpthrow` | 匪口右侧铁梯底角贴死 | 对面红房子天线顶端半身位跳投 | `(338, 424) -> (692, 392)` |

## Embedded Real Demo Round Evidence

> Source: `./demos/train-real.cstec.json.gz` (Steam64-anonymized, **8 sampled rounds**)

| Round | Score (CT:T) | Winner | Outcome | CT / T Buy Tier | Plant Site | Kills | Utility Events |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **R1** | 1 : 0 | **CT** | Elimination | `Pistol / Eco` vs `Pistol / Eco` | - | 8 | 0 |
| **R2** | 2 : 0 | **CT** | Elimination | `Full Buy` vs `ECO` | - | 5 | 9 |
| **R3** | 3 : 0 | **CT** | Elimination | `Full Buy` vs `Full Buy` | A | 9 | 12 |
| **R4** | 4 : 0 | **CT** | Elimination | `Full Buy` vs `Force Buy` | - | 6 | 11 |
| **R5** | 5 : 0 | **CT** | Bomb Defused | `Full Buy` vs `Half Buy` | A | 9 | 16 |
| **R6** | 6 : 0 | **CT** | Elimination | `Full Buy` vs `Full Buy` | - | 8 | 6 |
| **R7** | 7 : 0 | **CT** | Elimination | `Full Buy` vs `Full Buy` | - | 7 | 13 |
| **R8** | 8 : 0 | **CT** | Bomb Defused | `Full Buy` vs `Half Buy` | A | 8 | 14 |

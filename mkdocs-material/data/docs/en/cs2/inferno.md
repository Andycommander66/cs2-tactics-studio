---
title: Inferno Playbook
tags:
  - cs2
  - inferno
comments: false
---

# CS2 — Inferno Playbook

!!! tip "2D Banana Control &amp; B-Site Execute Replay (R1 / R4 / R9 / R12 · 10 Sampled Rounds)"
    Press Play to inspect Banana utility trades, CT/Coffin isolation smokes, and B-Site post-plant positioning; [Launch Full Workbench](./tactics.md).

<div class="cs2-tactics-embed"
     data-mode="replay"
     data-src="./demos/inferno-real.cstec.json.gz"
     data-round="4"
     data-style="official"
     data-lang="en"
     data-height="620px"></div>

## Classic T-Side Banana B-Site Execute

* **Early Control**: #1 and #2 double-swing Half-wall / Car with counter-HE and flashes while #3 holds Banana aggression.
* **Utility Layer**: Throw **CT Cross Smoke** + **Coffin Smoke** from Logs/Half-wall, followed by **Newbox** and **Dark** molotovs.
* **Synchronized Entry**: Pop over-site god-flash as double entry claims First/Second/Newbox crossfires.

<div class="cs2-tactics-embed"
     data-mode="strat"
     data-strat="inferno-b-banana-exec"
     data-present="1"
     data-style="official"
     data-lang="en"
     data-t="9.5"
     data-height="580px"></div>

<!-- cs2-playbook-sections -->

## 1–5 Role & Timing Breakdown

| Slot | Primary Role | Route & Responsibility | Key Utility & Timing Window |
| --- | --- | --- | --- |
| **#1** | Banana Point Entry | Pairs with #2 to clear `Half-wall / Car` with early utility | `0–6s` anti-aggro flash + car pressure to claim Banana |
| **#2** | Dark / Newbox Molotov | Trades #1 and clears `Dark / Newbox` corners on hit | `t=7.5s` throws `Newbox / Dark Molotov` ahead of entry swing |
| **#3** | CT Cross Smoke | Lines up from `Logs left` to block `CT Cross` gap | `t=7.0s` CT smoke lands before site flashes pop |
| **#4** | Coffin Smoke & Flasher | Throws `Coffins Smoke` from Half-wall planter + god-flashes | `t=7.2s` sync with CT smoke, then throw over-roof pop flash |
| **#5** | Apps / Mid Lurker | Reads Mid/CT rotations and holds `Second Mid` push | Ready to call `A late-split` if CTs stack B early |

## Standard Utility Lineup Reference

| Type | Lineup (`proLineups.ts`) | Throw | Stand Anchor | Landmark Cue | Radar Coords (From -> To) |
| --- | --- | --- | --- | --- | --- |
| Smoke | **香蕉道木堆 B 口 CT 烟** (`pro-inf-ct`) | `Stand Left-Click` | 香蕉道木堆左角蹲起对齐 | 屋檐瓦片转折角左键直投 | `(486, 448) -> (568, 270)` |
| Smoke | **B 区棺材视野隔离烟 (Coffins)** (`pro-inf-coffin`) | `Stand Jumpthrow` | 石板花坛边缘贴住 | 教堂烟囱左上方电线交点跳投 | `(478, 430) -> (548, 186)` |
| Smoke | **A1 中路拱门/图书馆烟 (Moto)** (`pro-inf-library`) | `Stand Left-Click` | 侧道垃圾桶旁卡角 | 白墙屋顶烟囱右缘直投 | `(610, 742) -> (764, 574)` |
| Molotov | **二楼阳台清 A 大坑火** (`pro-inf-pit-molo`) | `Run Jumpthrow` | 二楼长廊尽头栏杆后 | 大坑顶檐左下前冲跳投 | `(718, 796) -> (874, 736)` |

## Embedded Real Demo Round Evidence

> Source: `./demos/inferno-real.cstec.json.gz` (Steam64-anonymized, **10 sampled rounds**)

| Round | Score (CT:T) | Winner | Outcome | CT / T Buy Tier | Plant Site | Kills | Utility Events |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **R1** | 0 : 1 | **T** | Elimination | `ECO` vs `Pistol / Eco` | B | 8 | 1 |
| **R2** | 0 : 2 | **T** | Elimination | `Pistol / Eco` vs `Full Buy` | B | 5 | 6 |
| **R4** | 0 : 4 | **T** | Elimination | `Pistol / Eco` vs `Full Buy` | A | 6 | 8 |
| **R6** | 0 : 6 | **T** | Elimination | `Pistol / Eco` vs `Full Buy` | A | 5 | 9 |
| **R7** | 1 : 6 | **CT** | Elimination | `Full Buy` vs `Full Buy` | - | 5 | 10 |
| **R9** | 2 : 7 | **T** | Elimination | `Full Buy` vs `Full Buy` | B | 8 | 19 |
| **R11** | 2 : 9 | **T** | Elimination | `Full Buy` vs `Full Buy` | A | 8 | 18 |
| **R12** | 2 : 10 | **T** | Elimination | `Full Buy` vs `Full Buy` | A | 8 | 21 |
| **R14** | 3 : 11 | **T** | Elimination | `Half Buy` vs `Pistol / Eco` | - | 8 | 5 |
| **R16** | 4 : 12 | **T** | Elimination | `Full Buy` vs `Force Buy` | - | 7 | 7 |

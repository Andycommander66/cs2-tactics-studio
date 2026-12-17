# CS2 9-Map Coordinate, Bombsite & Callout Reference

Conversion formula:
```text
radarX = (worldX - pos_x) / scale
radarY = (pos_y - worldY) / scale
worldX = pos_x + radarX * scale
worldY = pos_y - radarY * scale
```

## `de_mirage`
- **pos_x**: `-3230`, **pos_y**: `1713`, **scale**: `5`
- **Bombsites**: A center `(557, 772)` box `[521, 742, 594, 809]` | B center `(236, 289)` box `[200, 250, 271, 327]`

| Callout | 中文地名 | radarX | radarY | Floor |
| --- | --- | ---: | ---: | --- |
| T Spawn | T 家 | 895 | 369 | upper |
| CT Spawn | CT 家 | 318 | 712 | upper |
| A Site | A 包点 | 557 | 772 | upper |
| B Site | B 包点 | 236 | 289 | upper |
| A Ramp | A1 / 坡道 | 722 | 667 | upper |
| Palace | A2 / 宫殿 | 734 | 752 | upper |
| T Alley | T 斜坡通道 | 816 | 596 | upper |
| Tetris | 俄罗斯方块 | 602 | 656 | upper |
| Stairs | 跳台 | 550 | 632 | upper |
| Jungle | 警家二楼下 | 458 | 626 | upper |
| Connector | 拱门 | 514 | 564 | upper |
| Ticket | 警亭 | 386 | 728 | upper |
| Mid | 中路 | 544 | 486 | upper |
| Window | VIP | 412 | 490 | upper |
| Short / Cat | B 小 / 猫道 | 490 | 368 | upper |
| Underpass | 下水道 | 448 | 412 | upper |
| Top Mid | 中路高点 | 710 | 416 | upper |
| B Apps | B 二楼 | 356 | 198 | upper |
| Market | 超市 | 264 | 446 | upper |
| Van | 面包车 | 204 | 200 | upper |

## `de_dust2`
- **pos_x**: `-2476`, **pos_y**: `3239`, **scale**: `4.4`
- **Bombsites**: A center `(814, 173)` box `[779, 138, 848, 207]` | B center `(213, 136)` box `[169, 81, 256, 175]`

| Callout | 中文地名 | radarX | radarY | Floor |
| --- | --- | ---: | ---: | --- |
| T Spawn | T 家 | 390 | 918 | upper |
| CT Spawn | CT 家 | 623 | 206 | upper |
| A Site | A 包点 | 814 | 173 | upper |
| B Site | B 包点 | 213 | 136 | upper |
| A Long | A 大 | 884 | 372 | upper |
| Long Doors | A 门 | 748 | 564 | upper |
| A Short / Cat | A 小道 | 649 | 354 | upper |
| Mid | 中路 | 480 | 454 | upper |
| Xbox | XBox | 536 | 426 | upper |
| Mid Doors | 中门 | 452 | 266 | upper |
| B Tunnels | B 洞 | 156 | 458 | upper |
| Lower Tun | 暗道 | 373 | 418 | upper |
| B Doors | B 门 | 321 | 200 | upper |
| B Window | B 狗洞 | 263 | 132 | upper |
| Pit | A 大坑 | 880 | 602 | upper |

## `de_inferno`
- **pos_x**: `-2087`, **pos_y**: `3870`, **scale**: `4.9`
- **Bombsites**: A center `(831, 696)` box `[794, 639, 867, 753]` | B center `(497, 224)` box `[451, 178, 543, 269]`

| Callout | 中文地名 | radarX | radarY | Floor |
| --- | --- | ---: | ---: | --- |
| T Spawn | T 家 | 98 | 690 | upper |
| CT Spawn | CT 家 | 908 | 350 | upper |
| A Site | A 包点 | 831 | 696 | upper |
| B Site | B 包点 | 497 | 224 | upper |
| Banana | 香蕉道 | 515 | 424 | upper |
| Car | 汽车 | 548 | 374 | upper |
| Coffins | 棺材 | 536 | 174 | upper |
| Ruins / CT | B 口警家 | 666 | 224 | upper |
| Mid | 中路 | 540 | 659 | upper |
| 2nd Mid | 侧道 | 517 | 796 | upper |
| Apartments | A 二楼 | 706 | 832 | upper |
| Short / Boiler | A1 / 锅炉房 | 716 | 668 | upper |
| Long / Arch | A 连接 / 拱门 | 776 | 540 | upper |
| Library | 图书馆 | 928 | 512 | upper |
| Pit | 大坑 | 930 | 824 | upper |

## `de_nuke`
- **pos_x**: `-3453`, **pos_y**: `2887`, **scale**: `7`
- **lowerMaxZ**: `-495` (entity `z < lowerMaxZ` is Lower floor)
- **Bombsites**: A center `(588, 504)` box `[554, 466, 618, 538]` | B center `(584, 537)` box `[548, 481, 617, 592]`

| Callout | 中文地名 | radarX | radarY | Floor |
| --- | --- | ---: | ---: | --- |
| T Spawn | T 家 | 204 | 566 | upper |
| CT Spawn | CT 家 | 836 | 476 | upper |
| A Site | A 包点 (上层) | 588 | 504 | upper |
| B Site | B 包点 (下层) | 584 | 537 | lower |
| Lobby | 大厅 | 474 | 546 | upper |
| Squeaky | 吱嘎门 | 509 | 592 | upper |
| Hut | 铁屋 | 546 | 550 | upper |
| Heaven | 三楼 | 652 | 466 | upper |
| Hell | 三楼下 | 672 | 514 | upper |
| Outside | 外场 | 584 | 628 | upper |
| Secret | K1 / 秘道 | 686 | 752 | upper |
| Ramp | 铁板 | 581 | 371 | upper |
| Ramp Room | B 铁板 | 584 | 372 | lower |
| Secret Stairs | K1 下层 | 712 | 738 | lower |
| Vents | 管道 | 582 | 618 | lower |
| Decon | 单门 | 523 | 614 | lower |

## `de_ancient`
- **pos_x**: `-2953`, **pos_y**: `2164`, **scale**: `5`
- **Bombsites**: A center `(310, 267)` box `[271, 241, 348, 292]` | B center `(766, 420)` box `[720, 391, 811, 448]`

| Callout | 中文地名 | radarX | radarY | Floor |
| --- | --- | ---: | ---: | --- |
| T Spawn | T 家 | 498 | 892 | upper |
| CT Spawn | CT 家 | 518 | 156 | upper |
| A Site | A 包点 | 310 | 267 | upper |
| B Site | B 包点 | 766 | 420 | upper |
| A Main | A 大厅 | 297 | 343 | upper |
| Donut | 甜甜圈 | 360 | 391 | upper |
| Temple | 神庙 | 312 | 208 | upper |
| Mid | 中路 | 499 | 417 | upper |
| Red Room | 黑屋 / 走廊 | 506 | 294 | upper |
| Cave / Jaguar | B 小黑屋 | 649 | 433 | upper |
| B Lane | B 走廊 | 751 | 411 | upper |
| B Ramp | B 坡 | 790 | 682 | upper |

## `de_anubis`
- **pos_x**: `-2796`, **pos_y**: `3328`, **scale**: `5.22`
- **Bombsites**: A center `(773, 255)` box `[716, 201, 830, 309]` | B center `(336, 504)` box `[300, 470, 372, 538]`

| Callout | 中文地名 | radarX | radarY | Floor |
| --- | --- | ---: | ---: | --- |
| T Spawn | T 家 | 492 | 926 | upper |
| CT Spawn | CT 家 | 439 | 232 | upper |
| A Site | A 包点 | 773 | 255 | upper |
| B Site | B 包点 | 336 | 504 | upper |
| A Main | A 大厅 | 844 | 419 | upper |
| A Heaven | A 天台 | 701 | 252 | upper |
| Mid | 中路 | 576 | 415 | upper |
| Canal / Water | 水下 | 657 | 569 | upper |
| Connector | 小黑屋 | 399 | 601 | upper |
| B Main | B 门外 | 228 | 627 | upper |
| Palace / Pillar | B 后柱 | 472 | 370 | upper |

## `de_train`
- **pos_x**: `-2308`, **pos_y**: `2078`, **scale**: `4.082077`
- **lowerMaxZ**: `-50` (entity `z < lowerMaxZ` is Lower floor)
- **Bombsites**: A center `(605, 515)` box `[535, 455, 688, 575]` | B center `(605, 818)` box `[494, 754, 683, 892]`

| Callout | 中文地名 | radarX | radarY | Floor |
| --- | --- | ---: | ---: | --- |
| T Spawn | T 家 | 137 | 173 | upper |
| CT Spawn | CT 家 | 920 | 816 | upper |
| A Site | A 包点 | 605 | 515 | upper |
| B Site | B 包点 | 605 | 818 | upper |
| A Main / T Main | 匪口 / A 大 | 378 | 367 | upper |
| Ivy | 绿通 | 824 | 222 | upper |
| Popdog | 梯子房 | 343 | 598 | upper |
| Z / Connector | Z 字通道 | 654 | 648 | upper |
| B Halls | B 走廊 | 346 | 756 | upper |
| B Pit / Lower | B 二道下 | 585 | 812 | lower |

## `de_overpass`
- **pos_x**: `-4831`, **pos_y**: `1781`, **scale**: `5.2`
- **Bombsites**: A center `(506, 211)` box `[426, 155, 586, 267]` | B center `(715, 329)` box `[686, 298, 744, 360]`

| Callout | 中文地名 | radarX | radarY | Floor |
| --- | --- | ---: | ---: | --- |
| T Spawn | T 家 | 664 | 952 | upper |
| CT Spawn | CT 家 | 452 | 98 | upper |
| A Site | A 包点 | 506 | 211 | upper |
| B Site | B 包点 | 715 | 329 | upper |
| Long | A 长道 | 206 | 520 | upper |
| Toilets | 厕所 | 416 | 358 | upper |
| Fountain / Playground | 喷泉 / 游乐场 | 428 | 690 | upper |
| Connector | 下水道 / 连接 | 589 | 518 | upper |
| Water / B Short | B 短 / 工地 | 671 | 377 | upper |
| Monster | 怪物 / 长管 | 842 | 460 | upper |
| Heaven | B 三楼 | 746 | 252 | upper |
| Canal | 水路 | 761 | 526 | upper |

## `de_vertigo`
- **pos_x**: `-3168`, **pos_y**: `1762`, **scale**: `4`
- **lowerMaxZ**: `11700` (entity `z < lowerMaxZ` is Lower floor)
- **Bombsites**: A center `(721, 598)` box `[666, 574, 776, 622]` | B center `(227, 241)` box `[194, 204, 260, 278]`

| Callout | 中文地名 | radarX | radarY | Floor |
| --- | --- | ---: | ---: | --- |
| T Spawn | T 家 (下层) | 415 | 756 | lower |
| CT Spawn | CT 家 | 565 | 252 | upper |
| A Site | A 包点 | 721 | 598 | upper |
| B Site | B 包点 | 227 | 241 | upper |
| A Ramp | A 坡 | 660 | 727 | upper |
| A Ramp Lower | A 坡下层 | 610 | 673 | lower |
| Elevator | 电梯房 | 592 | 505 | upper |
| Mid | 中路 | 374 | 395 | upper |
| Mid Stairs Lower | 中路下层 | 419 | 555 | lower |
| B Stairs | B 楼梯 | 192 | 436 | upper |
| B Stairs Lower | B 楼梯下层 | 192 | 458 | lower |
| Heaven / CT Mid | 三楼 / 警中 | 547 | 386 | upper |

# CS2 9-Map Coordinate, Bombsite & Callout Reference

Callouts follow **说书人NANDE《所有服役地图报点图》** (plus matching standardized CN/EN terminology for `de_overpass` and `de_vertigo`), calibrated directly to Valve CS2 1024×1024 official radars.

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

| Callout | 中文地名 | radarX | radarY | Floor | Tier |
| --- | --- | ---: | ---: | --- | --- |
| T Spawn | T/匪家 | 895 | 369 | upper | spawn |
| CT Spawn | CT/警家 | 318 | 712 | upper | spawn |
| A Site | A包点 | 557 | 772 | upper | site |
| B Site | B包点 | 236 | 289 | upper | site |
| T Ramp | 匪口 | 718 | 334 | upper | major |
| Mid | 中路 | 555 | 468 | upper | major |
| VIP | VIP | 410 | 486 | upper | major |
| Connector | 连接 | 504 | 558 | upper | major |
| Jungle | Jungle | 432 | 632 | upper | major |
| A Ramp | A1 | 660 | 676 | upper | major |
| Palace | A2 | 748 | 774 | upper | major |
| Ticket | 警亭 | 400 | 800 | upper | major |
| B Short | B小 | 388 | 308 | upper | major |
| B Apps | B2 | 460 | 215 | upper | major |
| Market | 超市 | 244 | 446 | upper | major |
| Sandbags | 沙袋 | 702 | 452 | upper | minor |
| Cart | 水龙头 | 660 | 492 | upper | minor |
| L-Corner | L位 | 574 | 500 | upper | minor |
| Chair | 长椅 | 472 | 486 | upper | minor |
| Under VIP | VIP下 | 438 | 452 | upper | minor |
| Arch | 拱门 | 514 | 514 | upper | minor |
| Vent | 狗洞 | 398 | 528 | upper | minor |
| Tetris | 匪跳 | 622 | 650 | upper | minor |
| Balcony | 二楼上/下 | 644 | 736 | upper | minor |
| Stairs | 跳台 | 526 | 642 | upper | minor |
| Sandwich | 三明治 | 576 | 666 | upper | minor |
| Side Chair | 长椅 | 486 | 720 | upper | minor |
| Triple | 长箱 | 508 | 752 | upper | minor |
| Default | 短箱 | 580 | 742 | upper | minor |
| Ropz | Ropz | 458 | 822 | upper | minor |
| Fake Door | 假门 | 522 | 816 | upper | minor |
| Ninja | 忍者位 | 562 | 794 | upper | minor |
| Firebox | 死点 | 586 | 800 | upper | minor |
| T Apps | 匪二楼 | 652 | 174 | upper | minor |
| Underpass | 下水道 | 504 | 254 | upper | minor |
| Kitchen | 厨房 | 418 | 212 | upper | minor |
| Apps Window | B2窗口 | 320 | 186 | upper | minor |
| Ladder Room | 黑屋 | 406 | 386 | upper | minor |
| Boost | 双架位 | 438 | 314 | upper | minor |
| Arches | B小柱子 | 320 | 274 | upper | minor |
| Van | 白车 | 176 | 204 | upper | minor |
| Forest | 沙发贴墙/玩机器 | 158 | 232 | upper | minor |
| Bench | 沙发 | 136 | 274 | upper | minor |
| Outside Bench | 沙发外围 | 182 | 294 | upper | minor |
| Default | 包点 | 236 | 266 | upper | minor |
| Edward | 垃圾桶 | 172 | 368 | upper | minor |
| Outside Market | 超市外围 | 244 | 358 | upper | minor |
| Market Door | 超市门口 | 212 | 386 | upper | minor |
| Market Window | 超市窗口 | 262 | 396 | upper | minor |
| Shelves | 货架 | 194 | 452 | upper | minor |
| Counter | 收银台 | 294 | 444 | upper | minor |

## `de_dust2`
- **pos_x**: `-2476`, **pos_y**: `3239`, **scale**: `4.4`
- **Bombsites**: A center `(814, 173)` box `[779, 138, 848, 207]` | B center `(213, 136)` box `[169, 81, 256, 175]`

| Callout | 中文地名 | radarX | radarY | Floor | Tier |
| --- | --- | ---: | ---: | --- | --- |
| T Spawn | T/匪家 | 390 | 918 | upper | spawn |
| CT Spawn | CT/警家 | 623 | 206 | upper | spawn |
| A Site | A包点 | 814 | 173 | upper | site |
| B Site | B包点 | 213 | 136 | upper | site |
| Outside Tun | 后花园 | 162 | 660 | upper | major |
| Suicide | 暗道 | 472 | 786 | upper | major |
| Mid | 中路 | 472 | 500 | upper | major |
| Xbox | X箱 | 489 | 413 | upper | major |
| Mid Doors | 中门 | 462 | 344 | upper | major |
| A Short | A小 | 604 | 414 | upper | major |
| A Long | A大 | 874 | 446 | upper | major |
| Long Doors | A门 | 716 | 584 | upper | major |
| Pit | 大坑 | 870 | 620 | upper | major |
| B Tunnels | B通 | 184 | 486 | upper | major |
| Lower Tun | B1 | 382 | 406 | upper | major |
| Upper Tun | B2 | 112 | 454 | upper | major |
| Tunnel Exit | B洞 | 114 | 356 | upper | major |
| Mid to B | B外 | 382 | 204 | upper | major |
| B Doors | B门 | 266 | 224 | upper | major |
| Palm | L位/右八十 | 432 | 620 | upper | minor |
| Top Mid Barrels | 油桶/中远 | 506 | 618 | upper | minor |
| Outside Long | A门外 | 632 | 676 | upper | minor |
| T Car | 黄车 | 706 | 742 | upper | minor |
| Blue Box | 蓝箱 | 734 | 468 | upper | minor |
| Side Pit | 厕所 | 942 | 590 | upper | minor |
| Long Car | 蓝车 | 924 | 256 | upper | minor |
| A Ramp | 斜坡 | 882 | 174 | upper | minor |
| Default Box | 一箱 | 824 | 162 | upper | minor |
| Triple | 二箱 | 786 | 164 | upper | minor |
| Elevator | 电梯位 | 748 | 234 | upper | minor |
| Headshot | 爆头位 | 696 | 196 | upper | minor |
| A Plat | 平台 | 716 | 122 | upper | minor |
| Ninja | 忍者位 | 664 | 118 | upper | minor |
| Goose | Goose/狙位 | 814 | 82 | upper | minor |
| Anti-Flash | 躲闪位 | 632 | 278 | upper | minor |
| CT Boost | 双架位 | 535 | 224 | upper | minor |
| Mid Cubby | 凹槽 | 484 | 270 | upper | minor |
| Sand | 沙地 | 432 | 176 | upper | minor |
| Scaffold | 脚手架 | 320 | 146 | upper | minor |
| B Window | 狗洞 | 263 | 132 | upper | minor |
| Back Site | 死点 | 242 | 96 | upper | minor |
| Plant Box | 包箱 | 198 | 110 | upper | minor |
| Pillar | 包柱 | 192 | 152 | upper | minor |
| Barrels | 油桶 | 146 | 128 | upper | minor |
| Back Sniper | 狙位 | 122 | 68 | upper | minor |
| Back Plat | 台上 | 120 | 162 | upper | minor |
| Big Box | 大箱 | 146 | 194 | upper | minor |
| Fake Door | 假门 | 86 | 246 | upper | minor |
| Tall Box | 竖箱 | 150 | 312 | upper | minor |
| Car | 白车 | 204 | 306 | upper | minor |
| Stairs | 旋梯 | 294 | 468 | upper | minor |

## `de_inferno`
- **pos_x**: `-2087`, **pos_y**: `3870`, **scale**: `4.9`
- **Bombsites**: A center `(831, 696)` box `[794, 639, 867, 753]` | B center `(497, 224)` box `[451, 178, 543, 269]`

| Callout | 中文地名 | radarX | radarY | Floor | Tier |
| --- | --- | ---: | ---: | --- | --- |
| T Spawn | T/匪家 | 98 | 690 | upper | spawn |
| CT Spawn | CT/警家 | 908 | 350 | upper | spawn |
| A Site | A包点 | 831 | 696 | upper | site |
| B Site | B包点 | 497 | 248 | upper | site |
| T Ramp | 匪口 | 448 | 660 | upper | major |
| Mid | 中路 | 540 | 666 | upper | major |
| 2nd Mid | 侧道 | 536 | 792 | upper | major |
| Boiler | 锅炉房 | 668 | 724 | upper | major |
| A1 | A1 | 716 | 668 | upper | major |
| A2 | A2 | 676 | 832 | upper | major |
| Long | 连接 | 774 | 556 | upper | major |
| Library | 书房 | 912 | 506 | upper | major |
| Pit | 大坑 | 908 | 822 | upper | major |
| Banana | 香蕉道 | 462 | 472 | upper | major |
| B Ramp | B通 | 565 | 398 | upper | major |
| Church | 教堂 | 634 | 128 | upper | major |
| T Apps | 匪二楼 | 354 | 742 | upper | minor |
| T Balcony | 匪二楼阳台 | 422 | 742 | upper | minor |
| Bridge | 匪桥 | 344 | 786 | upper | minor |
| Underpass | 下水道 | 486 | 724 | upper | minor |
| Red Door | 白门/红门 | 484 | 862 | upper | minor |
| Bike | 单车 | 544 | 916 | upper | minor |
| Under Window | VIP下 | 586 | 780 | upper | minor |
| Top Mid | T字路口 | 616 | 668 | upper | minor |
| Stairs | 旋梯 | 672 | 890 | upper | minor |
| Apps Window | VIP | 626 | 792 | upper | minor |
| Apps Halls | A2长廊 | 752 | 804 | upper | minor |
| Balcony | A2阳台 | 814 | 808 | upper | minor |
| Porch | 马棚 | 716 | 754 | upper | minor |
| Patio | 小阳台 | 756 | 760 | upper | minor |
| Haycart | 草车 | 808 | 766 | upper | minor |
| Mini Pit | 小坑 | 844 | 846 | upper | minor |
| Graveyard | 墓地 | 912 | 706 | upper | minor |
| Tall Box | 竖箱 | 850 | 726 | upper | minor |
| Ninja | 忍者位 | 808 | 718 | upper | minor |
| Default | 包箱/包柱 | 818 | 672 | upper | minor |
| Back Box | 死箱 | 804 | 654 | upper | minor |
| Back Site | 死点 | 842 | 654 | upper | minor |
| Mid Cubby | 小凹槽 | 708 | 614 | upper | minor |
| Moto Cubby | 连接死点/连接凹槽 | 708 | 556 | upper | minor |
| Arch | 拱门 | 800 | 486 | upper | minor |
| Lib Cubby | 书房凹槽 | 924 | 556 | upper | minor |
| CT Lane | 警家长廊 | 760 | 356 | upper | minor |
| CT Car | 车位 | 824 | 274 | upper | minor |
| Garden | 花坛/树位 | 708 | 204 | upper | minor |
| CT Boost | 双架位 | 682 | 222 | upper | minor |
| Altar | 讲台/神父位 | 586 | 158 | upper | minor |
| CT Drop | 台下 | 582 | 222 | upper | minor |
| Yellow Wall | 黄墙 | 584 | 332 | upper | minor |
| Sandbags | 沙袋 | 608 | 396 | upper | minor |
| Car / Barrels | 车位/木桶 | 526 | 368 | upper | minor |
| Half Wall | 石板 | 484 | 416 | upper | minor |
| Cubby | 凹槽 | 472 | 518 | upper | minor |
| Tree | 树位 | 424 | 506 | upper | minor |
| 1st Oranges | 一箱 | 538 | 274 | upper | minor |
| 2nd Oranges | 二箱 | 512 | 280 | upper | minor |
| Newbox | 三箱 | 454 | 272 | upper | minor |
| Tri Pillars | 三柱 | 444 | 224 | upper | minor |
| Fountain | 水池/喷泉 | 496 | 214 | upper | minor |
| Plat | 台上 | 536 | 214 | upper | minor |
| Dark | 死点 | 440 | 146 | upper | minor |
| Upper Dark | 死点上 | 472 | 158 | upper | minor |
| Coffins | 棺材 | 532 | 146 | upper | minor |

## `de_nuke`
- **pos_x**: `-3453`, **pos_y**: `2887`, **scale**: `7`
- **lowerMaxZ**: `-495` (entity `z < lowerMaxZ` is Lower floor)
- **Bombsites**: A center `(588, 504)` box `[554, 466, 618, 538]` | B center `(584, 537)` box `[548, 481, 617, 592]`

| Callout | 中文地名 | radarX | radarY | Floor | Tier |
| --- | --- | ---: | ---: | --- | --- |
| T Spawn | T/匪家 | 204 | 566 | upper | spawn |
| CT Spawn | CT/警家 | 836 | 476 | upper | spawn |
| A Site | 内场/A包点 | 588 | 504 | upper | site |
| B Site | B包点 | 584 | 537 | lower | site |
| Lobby | 匪厅 | 474 | 540 | upper | major |
| Hut | 黄房 | 546 | 550 | upper | major |
| Ramp | 铁板 | 581 | 356 | upper | major |
| Outside | 外场 | 632 | 682 | upper | major |
| Main | 正门 | 584 | 632 | upper | major |
| Garage | 大仓 | 742 | 686 | upper | major |
| Heaven | 警三楼 | 658 | 468 | upper | major |
| T Truck | 匪家卡车 | 334 | 572 | upper | minor |
| T Lobby | 匪口 | 422 | 536 | upper | minor |
| Trophy | 荣誉室/奖杯室 | 474 | 468 | upper | minor |
| Roof | 夹层/匪二楼 | 500 | 492 | upper | minor |
| Squeaky | 铁门 | 506 | 584 | upper | minor |
| Hut Corner | 小太 | 538 | 486 | upper | minor |
| Rafters | 横梁 | 586 | 452 | upper | minor |
| Silo A | 包柱 | 582 | 502 | upper | minor |
| Ropz | Ropz | 618 | 488 | upper | minor |
| Blue Box | 三角箱 | 574 | 562 | upper | minor |
| Front Vent | 活管 | 544 | 604 | upper | minor |
| Back Vent | 死管 | 620 | 604 | upper | minor |
| Boost | 双架位 | 566 | 424 | upper | minor |
| Big Box | 大箱 | 570 | 368 | upper | minor |
| Slope | 斜坡 | 584 | 326 | upper | minor |
| Headshot | 铁板红箱 | 578 | 294 | upper | minor |
| Hell / Lockers | 更衣室 | 658 | 514 | upper | minor |
| AC | 空调外机 | 660 | 538 | upper | minor |
| Railing | 栏杆 | 716 | 472 | upper | minor |
| CT Red | 警家红箱 | 758 | 526 | upper | minor |
| Silo | 水箱/山上 | 506 | 636 | upper | minor |
| Outside Cubby | 凹槽/电子哥 | 534 | 666 | upper | minor |
| Outside T | 匪口 | 476 | 696 | upper | minor |
| Glaive Box | 组合箱/glaive | 582 | 696 | upper | minor |
| Red Box | 红箱 | 584 | 714 | upper | minor |
| Mini Blue | 小蓝箱 | 654 | 590 | upper | minor |
| Big Blue | 大蓝箱/斜蓝箱 | 684 | 620 | upper | minor |
| L-Corner | L位 | 702 | 656 | upper | minor |
| Top Garage | 大仓上/宇宙位 | 740 | 646 | upper | minor |
| Back Garage | 大仓深处 | 778 | 734 | upper | minor |
| Secret | K1口 | 678 | 740 | upper | minor |
| Ramp | 铁板 | 584 | 356 | lower | major |
| Control | 控制室/玻璃房 | 674 | 492 | lower | major |
| Vents | 管道 | 584 | 626 | lower | major |
| K1 | K1 | 706 | 722 | lower | major |
| K2 | K2 | 556 | 648 | lower | major |
| B Ramp | 斜坡 | 582 | 434 | lower | minor |
| Ninja | 忍者位 | 608 | 446 | lower | minor |
| Double Doors | 双门/活门 | 626 | 536 | lower | minor |
| B Cat | 二层 | 548 | 534 | lower | minor |
| B Silo | 包柱 | 586 | 566 | lower | minor |
| Dark | 死点 | 616 | 582 | lower | minor |
| Single Door | 单门/死门 | 520 | 614 | lower | minor |

## `de_ancient`
- **pos_x**: `-2953`, **pos_y**: `2164`, **scale**: `5`
- **Bombsites**: A center `(310, 267)` box `[271, 241, 348, 292]` | B center `(766, 420)` box `[720, 391, 811, 448]`

| Callout | 中文地名 | radarX | radarY | Floor | Tier |
| --- | --- | ---: | ---: | --- | --- |
| T Spawn | T/匪家 | 498 | 892 | upper | spawn |
| CT Spawn | CT/警家 | 518 | 156 | upper | spawn |
| A Site | A包点 | 310 | 267 | upper | site |
| B Site | B包点 | 766 | 420 | upper | site |
| Outside A | A外 | 242 | 668 | upper | major |
| A Main | A厅 | 214 | 468 | upper | major |
| Donut | 甜甜圈 | 346 | 454 | upper | major |
| Temple | 遗迹/神庙 | 392 | 156 | upper | major |
| Mid | 中路 | 482 | 448 | upper | major |
| VIP | VIP | 482 | 274 | upper | major |
| Dark | 黑屋 | 660 | 420 | upper | major |
| Ruins | B外 | 776 | 720 | upper | major |
| B Ramp | B通 | 774 | 572 | upper | major |
| Back Lane | 底线 | 688 | 268 | upper | major |
| Elbow | 匪口 | 396 | 592 | upper | minor |
| Xbox | X箱 | 512 | 572 | upper | minor |
| Plat | 跳台 | 562 | 582 | upper | minor |
| Mid Cubby | 中路凹槽 | 540 | 466 | upper | minor |
| Ropz | Ropz | 236 | 400 | upper | minor |
| A Boost | 双架位 | 244 | 332 | upper | minor |
| Big Box | 大箱 | 226 | 254 | upper | minor |
| Triple | 一箱/竖箱 | 192 | 218 | upper | minor |
| Default | 包箱/三箱 | 332 | 266 | upper | minor |
| Temple Exit | 遗迹 | 314 | 202 | upper | minor |
| Shelves | 架子 | 614 | 558 | upper | minor |
| Jaguar | 猎豹房 | 612 | 520 | upper | minor |
| Cheetah | 阳光房 | 682 | 426 | upper | minor |
| Ruins Box | B外箱子 | 808 | 682 | upper | minor |
| B Doors | B门 | 796 | 610 | upper | minor |
| B Short | B小 | 688 | 582 | upper | minor |
| Short Cubby | B小凹槽 | 716 | 540 | upper | minor |
| B Boost | 双架位 | 752 | 556 | upper | minor |
| B Long | B长/B坡 | 832 | 514 | upper | minor |
| Dark | 死点 | 722 | 472 | upper | minor |
| Pillar | 包柱 | 734 | 426 | upper | minor |
| 1st Cubby | 一道凹槽 | 712 | 356 | upper | minor |
| 1st Lane | 一道 | 712 | 318 | upper | minor |
| 2nd Lane | 二道 | 828 | 318 | upper | minor |

## `de_anubis`
- **pos_x**: `-2796`, **pos_y**: `3328`, **scale**: `5.22`
- **Bombsites**: A center `(773, 255)` box `[716, 201, 830, 309]` | B center `(336, 504)` box `[300, 470, 372, 538]`

| Callout | 中文地名 | radarX | radarY | Floor | Tier |
| --- | --- | ---: | ---: | --- | --- |
| T Spawn | T/匪家 | 492 | 926 | upper | spawn |
| CT Spawn | CT/警家 | 439 | 232 | upper | spawn |
| A Site | A包点 | 773 | 255 | upper | site |
| B Site | B包点 | 316 | 514 | upper | site |
| Top Mid | 匪中/中远 | 492 | 668 | upper | major |
| Canal | 水下 | 622 | 604 | upper | major |
| Mid | 中路 | 582 | 416 | upper | major |
| Temple | 神庙 | 424 | 420 | upper | major |
| Dark | 黑屋 | 404 | 600 | upper | major |
| Outside A | A外 | 760 | 710 | upper | major |
| A Main | A厅 | 844 | 416 | upper | major |
| A Link | A连 | 664 | 378 | upper | major |
| Outside B | B外 | 250 | 672 | upper | major |
| B Link | B连 | 560 | 340 | upper | major |
| Side Stairs | 侧梯 | 696 | 686 | upper | minor |
| A Upper | A2 | 804 | 624 | upper | minor |
| Boats | A水 | 728 | 522 | upper | minor |
| Canal Drop | 跳台 | 786 | 540 | upper | minor |
| Dodge Box | A外箱子/躲闪位 | 814 | 468 | upper | minor |
| A Cubby | 凹槽 | 846 | 382 | upper | minor |
| A Plat | 平台 | 722 | 342 | upper | minor |
| Broken | 断桥/缺口 | 706 | 274 | upper | minor |
| Heaven | 天堂 | 720 | 204 | upper | minor |
| A Stairs | 台阶/楼梯 | 742 | 320 | upper | minor |
| Red Cloth | 红布 | 786 | 338 | upper | minor |
| A Pillar | 包柱 | 766 | 266 | upper | minor |
| A Dark | 死点 | 822 | 224 | upper | minor |
| Fountain | 喷泉/水池/柱子 | 874 | 270 | upper | minor |
| Bridge | 中桥 | 500 | 586 | upper | minor |
| Under Bridge | 狗洞/桥洞 | 540 | 604 | upper | minor |
| Mid Cubby | 凹槽 | 558 | 544 | upper | minor |
| Mid Doors | 中门 | 572 | 500 | upper | minor |
| VIP | VIP | 514 | 472 | upper | minor |
| Niko | 爆头位/Niko | 604 | 368 | upper | minor |
| Alley | 加勒比 | 616 | 244 | upper | minor |
| Lower CT | 警家一层 | 368 | 318 | upper | minor |
| Upper CT | 警家二层 | 300 | 288 | upper | minor |
| Plat | 平台 | 204 | 650 | upper | minor |
| Cubby | 凹槽 | 248 | 632 | upper | minor |
| B Gate | B门 | 228 | 572 | upper | minor |
| Jame | 凹槽/Jame | 244 | 504 | upper | minor |
| Ninja | 忍者位 | 298 | 476 | upper | minor |
| Yekindar | 一柱/Yekindar | 304 | 544 | upper | minor |
| B Pillar | 包柱 | 334 | 526 | upper | minor |
| Boost | 双架位 | 368 | 504 | upper | minor |
| 2nd Pillar | 二柱 | 388 | 496 | upper | minor |
| B Dark | 死点 | 396 | 526 | upper | minor |
| B Plat | 台上 | 394 | 462 | upper | minor |

## `de_train`
- **pos_x**: `-2308`, **pos_y**: `2078`, **scale**: `4.082077`
- **lowerMaxZ**: `-50` (entity `z < lowerMaxZ` is Lower floor)
- **Bombsites**: A center `(605, 515)` box `[535, 455, 688, 575]` | B center `(605, 818)` box `[494, 754, 683, 892]`

| Callout | 中文地名 | radarX | radarY | Floor | Tier |
| --- | --- | ---: | ---: | --- | --- |
| T Spawn | T/匪家 | 137 | 173 | upper | spawn |
| CT Spawn | CT/警家 | 920 | 816 | upper | spawn |
| A Site | 外场/A包点 | 605 | 515 | upper | site |
| B Site | 内场/B包点 | 605 | 818 | upper | site |
| Ivy | 绿通 | 830 | 274 | upper | major |
| T Halls | 匪二楼 | 356 | 314 | upper | major |
| Red Stairs | 红楼梯 | 350 | 632 | upper | major |
| B Halls | B2 | 332 | 800 | upper | major |
| Z Connector | 连接/警中 | 656 | 642 | upper | major |
| Lower B | 低坡 | 386 | 724 | lower | major |
| Dumpster | 垃圾箱 | 468 | 184 | upper | minor |
| Outside Ivy | 绿通外/侧道 | 716 | 146 | upper | minor |
| Ivy Cubby | 凹槽 | 822 | 214 | upper | minor |
| Alley 6 | 六库 | 842 | 386 | upper | minor |
| Back Ivy | 底线 | 942 | 454 | upper | minor |
| Alley 4 | 四库 | 824 | 534 | upper | minor |
| Ivy Exit | 五道口 | 774 | 454 | upper | minor |
| Back 6 | 六道尾 | 760 | 382 | upper | minor |
| A Main | 匪口 | 446 | 400 | upper | minor |
| Hall | 长廊 | 318 | 458 | upper | minor |
| Popdog | 浴室 | 382 | 526 | upper | minor |
| Olof | 奥拉夫 | 516 | 356 | upper | minor |
| Old Hell | 老三楼下 | 676 | 348 | upper | minor |
| Sandwich | 三明治 | 616 | 416 | upper | minor |
| Track 6 | 六道 | 676 | 392 | upper | minor |
| Track 5 | 五道 | 540 | 446 | upper | minor |
| E-Box | 电箱 | 526 | 500 | upper | minor |
| A Bomb Train | 包车 | 642 | 528 | upper | minor |
| Tall Box | 竖箱 | 472 | 562 | upper | minor |
| Brown Plat | 跳台 | 316 | 636 | upper | minor |
| B Plat | 台上 | 282 | 800 | upper | minor |
| Z Boost | 双架位 | 608 | 598 | upper | minor |
| Hell | 死点/三楼下 | 716 | 598 | upper | minor |
| Front 3rd | 前三道 | 536 | 746 | upper | minor |
| Mid 3rd | 三道中 | 606 | 746 | upper | minor |
| Back 3rd | 后三道 | 682 | 746 | upper | minor |
| Rear 3rd | 三道尾 | 760 | 742 | upper | minor |
| B Bomb Train | 包车 | 544 | 808 | upper | minor |
| Rear 2nd | 二道尾 | 758 | 808 | upper | minor |
| Oil Train | 一道/油罐车 | 616 | 874 | upper | minor |
| Rear 1st | 一道尾 | 752 | 874 | upper | minor |
| Upper B | 高坡/高台 | 468 | 904 | upper | minor |
| CT Ramp | 警高坡 | 656 | 916 | upper | minor |
| Red Spiral | 旋梯 | 282 | 604 | lower | minor |
| Under Upper | 高坡下 | 468 | 866 | lower | minor |

## `de_overpass`
- **pos_x**: `-4831`, **pos_y**: `1781`, **scale**: `5.2`
- **Bombsites**: A center `(506, 211)` box `[426, 155, 586, 267]` | B center `(715, 329)` box `[686, 298, 744, 360]`

| Callout | 中文地名 | radarX | radarY | Floor | Tier |
| --- | --- | ---: | ---: | --- | --- |
| T Spawn | T/匪家 | 664 | 952 | upper | spawn |
| CT Spawn | CT/警家 | 452 | 98 | upper | spawn |
| A Site | A包点 | 506 | 211 | upper | site |
| B Site | B包点 | 715 | 329 | upper | site |
| Fountain | 喷泉 | 428 | 706 | upper | major |
| Playground | 游乐场 | 416 | 816 | upper | major |
| Party | 气球 | 334 | 584 | upper | major |
| Toilets | 厕所 | 434 | 428 | upper | major |
| A Long | A大 | 214 | 520 | upper | major |
| A Short | A小 | 412 | 314 | upper | major |
| Connector | 连接/下水道 | 576 | 604 | upper | major |
| Water | 水下 | 808 | 692 | upper | major |
| Construction | 工地 | 626 | 486 | upper | major |
| Short Pipe | 短管 | 648 | 386 | upper | major |
| Monster | 长管/怪兽 | 842 | 526 | upper | major |
| Heaven | B二楼/天堂 | 616 | 274 | upper | major |
| T Stairs | 匪楼梯 | 616 | 762 | upper | minor |
| Bench | 长椅 | 356 | 656 | upper | minor |
| Cubby | 中路凹槽 | 468 | 528 | upper | minor |
| Long Toilets | 长廊 | 342 | 514 | upper | minor |
| Rock | A大岩石 | 256 | 676 | upper | minor |
| Truck | 卡车 | 416 | 204 | upper | minor |
| Default | 包箱 | 498 | 232 | upper | minor |
| Bank | 银行 | 516 | 120 | upper | minor |
| Dumpster | 垃圾桶 | 562 | 126 | upper | minor |
| Back A | 死点 | 564 | 236 | upper | minor |
| Con Stairs | 连接楼梯 | 518 | 572 | upper | minor |
| Lower Con | 连接下 | 560 | 556 | upper | minor |
| Sandbags | 沙袋 | 626 | 332 | upper | minor |
| Cement | 水泥袋 | 676 | 334 | upper | minor |
| Pillar | 柱子 | 716 | 320 | upper | minor |
| Pit | 包点水池 | 738 | 392 | upper | minor |
| Toxic | 油桶 | 774 | 274 | upper | minor |
| Walkway | 桥下 | 786 | 338 | upper | minor |
| ABC | ABC/涂鸦 | 604 | 234 | upper | minor |

## `de_vertigo`
- **pos_x**: `-3168`, **pos_y**: `1762`, **scale**: `4`
- **lowerMaxZ**: `11700` (entity `z < lowerMaxZ` is Lower floor)
- **Bombsites**: A center `(721, 598)` box `[666, 574, 776, 622]` | B center `(227, 241)` box `[194, 204, 260, 278]`

| Callout | 中文地名 | radarX | radarY | Floor | Tier |
| --- | --- | ---: | ---: | --- | --- |
| T Spawn | T/匪家 | 415 | 756 | lower | spawn |
| CT Spawn | CT/警家 | 565 | 252 | upper | spawn |
| A Site | A包点 | 721 | 598 | upper | site |
| B Site | B包点 | 227 | 241 | upper | site |
| A Ramp | A坡 | 632 | 724 | upper | major |
| Scaffold | 黄布/脚手架 | 760 | 696 | upper | major |
| Sidewalk | A小/侧道 | 774 | 518 | upper | major |
| Elevator | 电梯房 | 582 | 500 | upper | major |
| Mid | 中路 | 374 | 374 | upper | major |
| CT Mid | 警中 | 526 | 368 | upper | major |
| B Stairs | B楼梯 | 192 | 446 | upper | major |
| Sandbags | 沙袋 | 594 | 604 | upper | minor |
| Cubby | 坡顶凹槽 | 540 | 656 | upper | minor |
| Big Box | 大箱 | 688 | 600 | upper | minor |
| Default | 包箱 | 728 | 588 | upper | minor |
| Back A | 后花园 | 724 | 472 | upper | minor |
| A-Mid | 连接 | 676 | 432 | upper | minor |
| Window | 窗口 | 454 | 468 | upper | minor |
| Mid Box | 中路大箱 | 372 | 416 | upper | minor |
| Quad | 白箱 | 326 | 254 | upper | minor |
| Generator | 发电机 | 418 | 294 | upper | minor |
| Boost | 双架位 | 304 | 220 | upper | minor |
| Pillar | 柱子 | 168 | 298 | upper | minor |
| Back B | 死点 | 196 | 184 | upper | minor |
| T Stairs | 匪楼梯 | 280 | 724 | lower | major |
| Toilets | 厕所 | 404 | 604 | lower | major |
| Under A | A下层/脚手架下 | 616 | 682 | lower | major |
| Lower Mid | 中路下层 | 472 | 472 | lower | major |
| Lower B | B下层 | 192 | 454 | lower | major |

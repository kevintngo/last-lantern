#!/usr/bin/env python3
"""Level layouts (the source of truth for roads, pads, entrances and exits) and the tools around them.

    python3 layouts.py guides            # flat-colour layout sketches handed to the painter model
    python3 layouts.py export            # src/data/layouts.json for the game
    python3 layouts.py overlay [level]   # painting + traced road/pads, to check alignment by eye

All coordinates are pixels of the finished painting: wide maps are 3840x1920, tall maps 1920x3840.
The ground is drawn 2:1 foreshortened (K = 0.5), so 1 m is PPU px across and PPU*K px up/down.
"""
import json
import math
import os
import sys

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PPU = 128.0
K = 0.5
ROAD_HALF = 125.0  # px on screen: roads are painted with one visual width, whatever their direction
PAD_R = 1.15  # metres
WIDE = (3840, 1920)
TALL = (1920, 3840)

L = {}

# ---------------------------------------------------------------------------------------------
# 1. Emberfall Pass: one long S. The teaching level.
L["emberfall"] = {
    "wide": dict(
        size=WIDE,
        paths=[[(250, 430), (470, 530), (760, 610), (1150, 630), (1650, 590), (2200, 610), (2650, 700), (2850, 890),
                (2700, 1060), (2250, 1120), (1700, 1100), (1200, 1130), (940, 1250), (900, 1420), (1100, 1540),
                (1600, 1590), (2300, 1570), (2950, 1530), (3330, 1460), (3560, 1400)]],
        pads=[(1150, 870), (1750, 850), (2300, 860), (3270, 860), (1480, 1350), (2050, 1345), (2620, 1330),
              (1900, 395), (1800, 1790), (520, 1380)],
        entrance=(360, 480), exit=(3470, 1425), lantern=(3520, 1150),
        water=[[(820, 250), (800, 520), (730, 700), (520, 860), (330, 1000), (250, 1300), (200, 1700), (80, 1920),
                (0, 1920), (0, 1500), (120, 1100), (240, 880), (500, 720), (640, 560), (700, 250)]],
    ),
    "tall": dict(
        size=TALL,
        paths=[[(160, 470), (360, 600), (640, 740), (1000, 790), (1400, 790), (1600, 950), (1590, 1180), (1380, 1320),
                (1000, 1350), (620, 1340), (400, 1500), (390, 1740), (600, 1910), (1000, 1950), (1340, 1930),
                (1550, 2090), (1560, 2330), (1380, 2520), (1000, 2570), (680, 2560), (470, 2720), (460, 2940),
                (680, 3040), (1000, 3070), (1260, 3190), (1500, 3130)]],
        pads=[(560, 1050), (1100, 1060), (820, 1645), (1380, 1640), (560, 2250), (1100, 2250), (800, 2845),
              (1180, 2845), (1150, 575), (850, 3340)],
        entrance=(250, 530), exit=(1500, 3130), lantern=(1560, 2820),
        water=[],
    ),
}

# 2. Marigold Vale: two roads in, one road out.
_m_wide_tail = [(2060, 1170), (2350, 1265), (2800, 1275), (3090, 1400), (3000, 1590), (2500, 1680), (1900, 1680),
                (1300, 1650), (850, 1570), (560, 1460), (360, 1380)]
_m_tall_tail = [(960, 1290), (1100, 1450), (1380, 1520), (1570, 1680), (1560, 1900), (1380, 2060), (1000, 2090),
                (640, 2080), (420, 2230), (410, 2470), (600, 2620), (1000, 2650), (1340, 2640), (1560, 2790),
                (1620, 2960), (1500, 3130), (1200, 3240), (900, 3265), (640, 3250), (440, 3170)]
L["marigold"] = {
    "wide": dict(
        size=WIDE,
        paths=[[(3720, 430), (3400, 540), (3000, 590), (2600, 620), (2250, 720), (2060, 880), (1990, 1010)] + _m_wide_tail,
               [(120, 500), (450, 590), (900, 620), (1400, 630), (1750, 730), (1930, 880), (1990, 1010)] + _m_wide_tail],
        pads=[(1990, 560), (1600, 1080), (2500, 950), (2550, 1475), (2000, 1455), (1450, 1425), (950, 1340),
              (1050, 410), (2900, 395), (3000, 1040)],
        entrance=[(3560, 490), (280, 545)], exit=(440, 1410), lantern=(330, 1120), water=[],
    ),
    "tall": dict(
        size=TALL,
        paths=[[(1800, 430), (1560, 610), (1380, 780), (1150, 930), (960, 1060)] + _m_tall_tail,
               [(120, 430), (360, 610), (540, 780), (770, 930), (960, 1060)] + _m_tall_tail],
        pads=[(960, 690), (540, 1330), (1400, 1200), (1000, 1790), (560, 1790), (800, 2360), (1200, 2360),
              (760, 2925), (1160, 2925), (1570, 2385)],
        entrance=[(1680, 520), (240, 520)], exit=(440, 3170), lantern=(330, 2880), water=[],
    ),
}

# 3. Mosswater Mire: the road splits around a pond and joins again.
_w_pre = [(1150, 330), (1130, 520), (1250, 720), (1500, 850), (1700, 900)]
_w_post = [(3180, 1050), (3330, 1200), (3300, 1420), (3050, 1580), (2500, 1640), (1900, 1610), (1300, 1640),
           (850, 1560), (600, 1400), (480, 1260)]
_t_pre = [(960, 400), (960, 640), (960, 860)]
_t_post = [(960, 1880), (960, 2080), (820, 2250), (560, 2330), (400, 2500), (420, 2740), (620, 2880), (1000, 2910),
           (1340, 2900), (1540, 3040), (1500, 3240)]
L["mosswater"] = {
    "wide": dict(
        size=WIDE,
        paths=[_w_pre + [(1950, 800), (2350, 720), (2750, 740), (3050, 860)] + _w_post,
               _w_pre + [(1900, 1060), (2300, 1160), (2700, 1170), (3000, 1120)] + _w_post],
        pads=[(2300, 940), (2700, 950), (1640, 620), (850, 760), (1400, 1150), (2550, 500), (2500, 1400),
              (1900, 1380), (1250, 1400), (2900, 1380), (900, 1250)],
        entrance=(1140, 420), exit=(520, 1300), lantern=(360, 1010), water=[],
    ),
    "tall": dict(
        size=TALL,
        paths=[_t_pre + [(700, 960), (470, 1150), (420, 1400), (520, 1640), (760, 1800)] + _t_post,
               _t_pre + [(1220, 960), (1450, 1150), (1500, 1400), (1400, 1640), (1160, 1800)] + _t_post],
        pads=[(960, 1200), (960, 1520), (560, 700), (1360, 700), (1350, 2200), (500, 2060), (860, 2600),
              (1300, 2620), (900, 3200)],
        entrance=(960, 520), exit=(1500, 3190), lantern=(1650, 2960), water=[],
    ),
}

# 4. Frostspire Summit: a long road and a short dangerous one that meet at the gate.
_f_wide_tail = [(3150, 1080), (3320, 1050), (3460, 1065)]
_f_tall_tail = [(960, 2760), (1060, 2950), (1300, 3050), (1500, 3080)]
L["frostspire"] = {
    "wide": dict(
        size=WIDE,
        paths=[[(250, 410), (470, 510), (900, 590), (1400, 620), (1900, 580), (2300, 600), (2560, 730), (2520, 920),
                (2300, 1000), (1900, 1010), (1500, 1000), (1280, 1130), (1330, 1320), (1600, 1410), (2100, 1400),
                (2600, 1340), (2860, 1310), (3000, 1240)] + _f_wide_tail,
               [(150, 1800), (420, 1770), (900, 1770), (1500, 1770), (2100, 1760), (2600, 1700), (2860, 1550),
                (2960, 1380), (3000, 1240)] + _f_wide_tail],
        pads=[(950, 800), (1420, 810), (1900, 795), (2960, 800), (1750, 1205), (2200, 1200), (880, 1250),
              (1250, 1600), (1900, 1605), (2450, 1560), (3420, 1390), (1650, 385)],
        entrance=[(360, 460), (300, 1790)], exit=(3460, 1065), lantern=(3610, 760), water=[],
    ),
    "tall": dict(
        size=TALL,
        paths=[[(160, 440), (360, 580), (640, 730), (1000, 780), (1400, 780), (1590, 930), (1580, 1150), (1380, 1300),
                (1000, 1340), (620, 1330), (410, 1480), (400, 1710), (600, 1880), (1000, 1900), (1360, 1900),
                (1560, 2050), (1560, 2270), (1380, 2430), (1100, 2480), (960, 2560)] + _f_tall_tail,
               [(60, 2150), (400, 2200), (700, 2300), (860, 2450), (960, 2560)] + _f_tall_tail],
        pads=[(600, 1050), (1100, 1060), (820, 1620), (1300, 1620), (1150, 2185), (560, 2700), (1350, 2700),
              (1150, 560), (700, 3150), (330, 900)],
        entrance=[(250, 500), (200, 2170)], exit=(1470, 3080), lantern=(1640, 2760), water=[],
    ),
}

# 5. Saltwind Quay: down one side of the harbour basin, round its head and back along the other. A second
#    landing comes up the beach. A ferry raft with a build pad on it sails the basin between the two quays.
_q_wide_tail = [(1800, 1330), (2400, 1330), (2900, 1340), (3180, 1420), (3400, 1560)]
_q_tall_tail = [(1000, 2810), (650, 2830), (450, 2980), (440, 3170)]
L["saltwind"] = {
    "wide": dict(
        size=WIDE,
        paths=[[(3720, 450), (3450, 560), (3000, 650), (2400, 670), (1800, 670), (1250, 670), (850, 760), (640, 1000),
                (850, 1240), (1250, 1330)] + _q_wide_tail,
               [(150, 1700), (500, 1680), (900, 1600), (1150, 1450), (1250, 1330)] + _q_wide_tail],
        pads=[(1450, 415), (2000, 415), (2550, 415), (3050, 400), (1550, 1600), (2150, 1600), (2700, 1610),
              (960, 1000), (300, 1000), (520, 1320)],
        entrance=[(3600, 500), (270, 1690)], exit=(3400, 1560), lantern=(3530, 1270),
        water=[[(1200, 830), (3840, 800), (3840, 1200), (1200, 1170), (1130, 1000)]],
        extras=dict(raft=dict(y=1000, stops=[1500, 2100, 2700])),
    ),
    "tall": dict(
        size=TALL,
        paths=[[(200, 450), (480, 570), (900, 640), (1350, 660), (1620, 800), (1640, 1100), (1560, 1400), (1300, 1540),
                (900, 1550), (560, 1580), (330, 1740), (300, 1900), (360, 2080), (600, 2200), (1000, 2210), (1400, 2230),
                (1640, 2400), (1640, 2640), (1450, 2790)] + _q_tall_tail,
               [(1820, 3400), (1780, 3150), (1660, 2930), (1450, 2790)] + _q_tall_tail],
        pads=[(700, 900), (1150, 930), (1250, 1200), (750, 1250), (640, 1880), (800, 2500), (1250, 2520),
              (1000, 3090), (850, 3340)],
        entrance=[(300, 500), (1800, 3300)], exit=(440, 3170), lantern=(330, 2880),
        water=[[(850, 1705), (1920, 1690), (1920, 2070), (850, 2055), (790, 1880)]],
        extras=dict(raft=dict(y=1880, stops=[1050, 1400, 1750])),
    ),
}

# 6. Dunehold: one long road that loops and crosses its own earlier stretch at a plaza.
L["dunehold"] = {
    "wide": dict(
        size=WIDE,
        paths=[[(150, 1010), (600, 1000), (1200, 1000), (1900, 1000), (2600, 1000), (3000, 950), (3250, 780), (3200, 580),
                (2900, 480), (2400, 470), (2050, 520), (1900, 700), (1900, 1000), (1900, 1300), (2050, 1500), (2500, 1560),
                (3000, 1540), (3450, 1480)]],
        pads=[(600, 740), (1100, 740), (1500, 740), (2500, 740), (3580, 700), (500, 1270), (1000, 1270), (1500, 1270),
              (2400, 1280), (2900, 1270), (2500, 1800), (1500, 1650)],
        entrance=(270, 1005), exit=(3450, 1480), lantern=(3570, 1190),
        water=[[(380, 1500), (760, 1450), (1000, 1560), (980, 1740), (640, 1820), (340, 1720)]],
    ),
    "tall": dict(
        size=TALL,
        paths=[[(200, 450), (560, 560), (960, 700), (960, 1100), (960, 1500), (960, 1900), (1100, 2150), (1400, 2250),
                (1620, 2100), (1650, 1800), (1500, 1560), (960, 1500), (420, 1500), (280, 1700), (300, 2000), (420, 2350),
                (700, 2600), (1000, 2700), (1400, 2750), (1600, 2950), (1500, 3150)]],
        pads=[(560, 1200), (1350, 1200), (1320, 1880), (640, 1950), (1450, 620), (1000, 2980), (360, 2800), (1680, 2520),
              (500, 900)],
        entrance=(300, 500), exit=(1500, 3150), lantern=(1640, 2860),
        water=[[(700, 3250), (1100, 3200), (1250, 3360), (1100, 3520), (760, 3540), (600, 3400)]],
    ),
}

# 7. Kilnrock Foundry: the road rings a central plateau; a mine tunnel joins part-way. Furnace grates in the road.
_k_wide_tail = [(2820, 1290), (2450, 1450), (1900, 1480), (1350, 1450), (980, 1300), (820, 1120), (560, 1130), (420, 1180)]
_k_tall_tail = [(560, 2880), (330, 2600), (290, 2200), (300, 1850), (380, 1620)]
L["kilnrock"] = {
    "wide": dict(
        size=WIDE,
        paths=[[(250, 430), (600, 510), (1000, 580), (1400, 545), (1900, 540), (2450, 570), (2820, 730), (2950, 1010)]
               + _k_wide_tail,
               [(3720, 1010), (3350, 1000), (2950, 1010)] + _k_wide_tail],
        pads=[(1450, 1010), (1900, 860), (1900, 1160), (2350, 1010), (3250, 560), (3250, 1450), (1900, 1730),
              (900, 1640), (780, 840)],
        entrance=[(360, 470), (3600, 1010)], exit=(420, 1180), lantern=(300, 900),
        lava=[[(2500, 1700), (3000, 1640), (3840, 1620), (3840, 1920), (2300, 1920)],
              [(0, 1500), (300, 1480), (520, 1640), (480, 1920), (0, 1920)]],
        extras=dict(vents=[(1900, 540), (2450, 1450), (1350, 1450)]),
    ),
    "tall": dict(
        size=TALL,
        paths=[[(200, 450), (520, 560), (960, 620), (1380, 720), (1620, 1000), (1660, 1500), (1660, 2100), (1620, 2600),
                (1380, 2880), (960, 2980)] + _k_tall_tail,
               [(1800, 3450), (1500, 3350), (1150, 3200), (960, 2980)] + _k_tall_tail],
        pads=[(960, 1050), (1200, 1600), (780, 1700), (960, 2150), (960, 2600), (1680, 520), (300, 3250), (1700, 3020)],
        entrance=[(300, 500), (1700, 3420)], exit=(380, 1620), lantern=(330, 1330),
        lava=[[(0, 3500), (500, 3440), (900, 3560), (1300, 3600), (1920, 3640), (1920, 3840), (0, 3840)]],
        extras=dict(vents=[(1650, 1250), (1500, 2760), (300, 2380)]),
    ),
}

# 8. Starfall Observatory: three roads, one court, one door.
_s_wide_tail = [(2600, 860), (2850, 600), (3200, 560), (3450, 720), (3400, 1000), (3150, 1200), (3000, 1420), (3200, 1600),
                (3500, 1560)]
_s_tall_tail = [(960, 3000), (1100, 3130), (1350, 3180)]
L["starfall"] = {
    "wide": dict(
        size=WIDE,
        paths=[[(250, 430), (700, 520), (1250, 540), (1750, 570), (2050, 740), (2250, 1010)] + _s_wide_tail,
               [(120, 1010), (600, 1010), (1100, 1090), (1600, 1040), (2000, 1010), (2250, 1010)] + _s_wide_tail,
               [(250, 1700), (700, 1620), (1250, 1570), (1750, 1500), (2050, 1280), (2250, 1010)] + _s_wide_tail],
        pads=[(700, 770), (1250, 790), (1680, 805), (700, 1300), (1250, 1320), (1680, 1245), (2450, 520), (3050, 860),
              (2620, 1250), (1100, 1830)],
        entrance=[(360, 470), (250, 1010), (360, 1680)], exit=(3500, 1560), lantern=(3620, 1270), water=[],
    ),
    "tall": dict(
        size=TALL,
        paths=[[(250, 440), (380, 650), (420, 1000), (380, 1400), (430, 1800), (400, 2200), (520, 2550), (760, 2760),
                (960, 2850)] + _s_tall_tail,
               [(960, 430), (960, 700), (1000, 1100), (940, 1500), (980, 1900), (950, 2300), (960, 2600), (960, 2850)]
               + _s_tall_tail,
               [(1670, 440), (1540, 650), (1500, 1000), (1540, 1400), (1490, 1800), (1520, 2200), (1400, 2550), (1160, 2760),
                (960, 2850)] + _s_tall_tail],
        pads=[(690, 800), (1230, 800), (690, 1250), (1230, 1250), (690, 1700), (1230, 1700), (690, 2150), (1230, 2150),
              (600, 3130), (1730, 2500)],
        entrance=[(280, 500), (960, 500), (1640, 500)], exit=(1350, 3180), lantern=(1500, 2900), water=[],
    ),
}

# How far before the end of its road (metres) a foe is at the keep's doorway, as painted: that is where it
# springs at the lantern. Measured on each finished painting.
GATE = {
    ("emberfall", "wide"): 1.5, ("emberfall", "tall"): 0.1,
    ("marigold", "wide"): 1.0, ("marigold", "tall"): 0.1,
    ("mosswater", "wide"): 0.1, ("mosswater", "tall"): 3.6,
    ("frostspire", "wide"): 0.2, ("frostspire", "tall"): 0.1,
    ("starfall", "wide"): 0.7,
}

# Optional hand-traced overrides written after a painting comes back: tools/traced/<level>_<variant>.json
TRACED = os.path.join(ROOT, "tools", "traced")


def entrances(d):
    e = d["entrance"]
    return [list(e)] if isinstance(e[0], (int, float)) else [list(x) for x in e]


# Hand corrections on top of the traced layout: where the painter put a doorway or a cave mouth a little away
# from the planned end of a road, and pads that were never painted.
#   head / tail: {path index: (radius, [new points])} replaces the control points within `radius` px of that end
#   pads: {index: (x, y)} moves a pad, drop: [indices] removes pads, extras: merged over the planned extras
PATCH = {
    # where each level's own mechanism stands on the painting
    ("emberfall", "wide"): dict(extras=dict(braziers=[(1400, 735), (1970, 925), (1300, 1635)])),
    ("emberfall", "tall"): dict(extras=dict(braziers=[(805, 890), (1075, 1455), (945, 2575)])),
    ("mosswater", "wide"): dict(extras=dict(fork=(1875, 945))),
    ("mosswater", "tall"): dict(extras=dict(fork=(785, 800))),
    ("frostspire", "wide"): dict(extras=dict(wall=(2080, 1762))),
    ("frostspire", "tall"): dict(extras=dict(wall=(600, 2250))),
    ("starfall", "wide"): dict(extras=dict(lens=(2642, 175))),
    ("starfall", "tall"): dict(extras=dict(lens=(1883, 842))),
    ("saltwind", "wide"): dict(tail={0: (260, [(3280, 1500), (3355, 1565)]), 1: (260, [(3280, 1500), (3355, 1565)])},
                               extras=dict(raft=dict(y=935, stops=[1500, 2150, 2800]))),
    ("saltwind", "tall"): dict(pads={8: (973, 2849)}, tail={0: (40, [(440, 3170), (400, 3235), (270, 3250)]), 1: (40, [(440, 3170), (400, 3235), (270, 3250)])},
                               extras=dict(raft=dict(y=1730, stops=[1020, 1400, 1760]))),
    ("dunehold", "wide"): dict(head={0: (330, [(215, 665), (240, 760), (310, 840)])}),
    # the painted road runs in behind the fort: foes stop there and go for the lantern over the wall
    ("dunehold", "tall"): dict(tail={0: (330, [])}),
    ("kilnrock", "wide"): dict(drop=[4], head={1: (330, [(3650, 645), (3610, 760), (3530, 860)])},
                               extras=dict(vents=[(1925, 500), (2433, 1350), (1333, 1358)]),
                               tail={0: (600, [(950, 1300), (850, 1372), (720, 1440)]),
                                     1: (600, [(950, 1300), (850, 1372), (720, 1440)])}),
    ("kilnrock", "tall"): dict(drop=[6], extras=dict(vents=[(1650, 1180), (1508, 2692), (292, 2308)])),
}


def _patch(d, pt):
    paths = [[list(q) for q in c] for c in d["paths"]]
    for i, (rad, pts) in pt.get("head", {}).items():
        x0, y0 = paths[i][0]
        k = 0
        while k < len(paths[i]) - 2 and math.hypot(paths[i][k][0] - x0, paths[i][k][1] - y0) < rad:
            k += 1
        paths[i] = [list(q) for q in pts] + paths[i][k:]
    for i, (rad, pts) in pt.get("tail", {}).items():
        x0, y0 = paths[i][-1]
        k = len(paths[i])
        while k > 2 and math.hypot(paths[i][k - 1][0] - x0, paths[i][k - 1][1] - y0) < rad:
            k -= 1
        paths[i] = paths[i][:k] + [list(q) for q in pts]
    d["paths"] = paths
    pads = [list(q) for q in d["pads"]]
    for i, q in pt.get("pads", {}).items():
        pads[i] = list(q)
    d["pads"] = [q for i, q in enumerate(pads) if i not in pt.get("drop", [])]
    if "head" in pt or "tail" in pt:
        if len(d["entrance"]) == len(paths):
            d["entrance"] = [list(c[0]) for c in paths]
        d["exit"] = list(paths[0][-1])
    if "extras" in pt:
        d["extras"] = {**d.get("extras", {}), **pt["extras"]}
    return d


# The foot of the painted flame, as an offset from the planned lantern spot, and how tall the painted flame is.
FLAME = {
    ("saltwind", "wide"): (-42, -183, 62), ("saltwind", "tall"): (0, -175, 62),
    ("dunehold", "wide"): (8, -175, 60), ("dunehold", "tall"): (3, -175, 50),
    ("kilnrock", "wide"): (-12, 8, 60), ("kilnrock", "tall"): (-33, -58, 65),
    ("starfall", "wide"): (-63, -180, 75), ("starfall", "tall"): (-8, -33, 60),
}


def load(level, variant):
    d = dict(L[level][variant])
    p = os.path.join(TRACED, f"{level}_{variant}.json")
    if os.path.exists(p):
        d.update(json.load(open(p)))
    d["entrance"] = entrances(d)
    if (level, variant) in PATCH:
        d = _patch(d, PATCH[(level, variant)])
    if (level, variant) in FLAME:
        dx, dy, fh = FLAME[(level, variant)]
        d["lantern"] = [d["lantern"][0] + dx, d["lantern"][1] + dy]
        d["flame_h"] = fh
    return d


# ---------------------------------------------------------------------------------------------
def catmull(points, step=10.0):
    """Centripetal Catmull-Rom through the control points, resampled every `step` px of ground distance."""
    pts = [points[0]] + list(points) + [points[-1]]
    dense = []
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[i + 1], pts[i + 2]

        def tj(ti, a, b):
            return ti + max(1e-4, math.hypot(b[0] - a[0], b[1] - a[1])) ** 0.5

        t0 = 0.0
        t1 = tj(t0, p0, p1)
        t2 = tj(t1, p1, p2)
        t3 = tj(t2, p2, p3)
        n = max(4, int(math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 6))
        for s in range(n):
            t = t1 + (t2 - t1) * s / n
            out = []
            for c in (0, 1):
                a1 = (t1 - t) / (t1 - t0) * p0[c] + (t - t0) / (t1 - t0) * p1[c]
                a2 = (t2 - t) / (t2 - t1) * p1[c] + (t - t1) / (t2 - t1) * p2[c]
                a3 = (t3 - t) / (t3 - t2) * p2[c] + (t - t2) / (t3 - t2) * p3[c]
                b1 = (t2 - t) / (t2 - t0) * a1 + (t - t0) / (t2 - t0) * a2
                b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3
                out.append((t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2)
            dense.append(tuple(out))
    dense.append(tuple(points[-1]))
    # resample evenly in ground metres (y is stretched by 1/K on the ground)
    res = [dense[0]]
    acc = 0.0
    for a, b in zip(dense, dense[1:]):
        seg = math.hypot(b[0] - a[0], (b[1] - a[1]) / K)
        if seg <= 0:
            continue
        while acc + seg >= step:
            f = (step - acc) / seg
            a = (a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f)
            res.append(a)
            seg = math.hypot(b[0] - a[0], (b[1] - a[1]) / K)
            acc = 0.0
        acc += seg
    if math.hypot(res[-1][0] - dense[-1][0], res[-1][1] - dense[-1][1]) > 1:
        res.append(dense[-1])
    return res


def ribbon(poly, half_px):
    """Polygon of a road of constant on-screen half-width around a px polyline."""
    left, right = [], []
    n = len(poly)
    for i in range(n):
        a = poly[max(0, i - 1)]
        b = poly[min(n - 1, i + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        ln = math.hypot(dx, dy) or 1.0
        ox, oy = -dy / ln * half_px, dx / ln * half_px
        left.append((poly[i][0] + ox, poly[i][1] + oy))
        right.append((poly[i][0] - ox, poly[i][1] - oy))
    return left + right[::-1]


def length_m(poly):
    return sum(math.hypot((b[0] - a[0]) / PPU, (b[1] - a[1]) / (PPU * K)) for a, b in zip(poly, poly[1:]))


GUIDE_COL = {
    "emberfall": ((58, 60, 108), (196, 160, 110)),
    "marigold": ((196, 150, 60), (214, 170, 120)),
    "mosswater": ((40, 104, 96), (170, 150, 110)),
    "frostspire": ((214, 224, 240), (120, 124, 140)),
    "saltwind": ((196, 150, 128), (236, 222, 196)),
    "dunehold": ((214, 168, 92), (240, 214, 168)),
    "kilnrock": ((54, 42, 50), (118, 108, 112)),
    "starfall": ((38, 58, 92), (182, 190, 206)),
}


def guide(level, variant, scale=0.5):
    d = load(level, variant)
    w, h = d["size"]
    bg, road = GUIDE_COL[level]
    im = Image.new("RGB", (int(w * scale), int(h * scale)), bg)
    dr = ImageDraw.Draw(im)
    s = scale
    for poly in d.get("water", []):
        dr.polygon([(x * s, y * s) for x, y in poly], fill=(70, 130, 220))
    for poly in d.get("lava", []):
        dr.polygon([(x * s, y * s) for x, y in poly], fill=(235, 40, 30))
    for cps in d["paths"]:
        dense = catmull(cps)
        rb = ribbon(dense, ROAD_HALF)
        dr.polygon([(x * s, y * s) for x, y in rb], fill=road)
    for cps in d["paths"]:  # round the joins
        for x, y in catmull(cps)[::3]:
            r = ROAD_HALF * s
            dr.ellipse([x * s - r, y * s - r, x * s + r, y * s + r], fill=road)
    for x, y in d.get("extras", {}).get("vents", []):
        rx, ry = 105 * s, 56 * s
        dr.ellipse([x * s - rx, y * s - ry, x * s + rx, y * s + ry], fill=(150, 40, 170), outline=(60, 10, 70), width=max(2, int(8 * s)))
    for x, y in d["pads"]:
        rx, ry = PAD_R * PPU * s, PAD_R * PPU * K * s
        dr.ellipse([x * s - rx, y * s - ry, x * s + rx, y * s + ry], fill=(150, 150, 156), outline=(70, 70, 80), width=max(2, int(8 * s)))
    ents = d["entrance"] if isinstance(d["entrance"], list) else [d["entrance"]]
    for x, y in ents:
        rx, ry = 2.0 * PPU * s, 2.4 * PPU * K * s
        dr.ellipse([x * s - rx, y * s - ry * 1.4, x * s + rx, y * s + ry * 0.6], fill=(10, 8, 16))
    ex, ey = d["exit"]
    dr.rectangle([ex * s - 150 * s, ey * s - 240 * s, ex * s + 150 * s, ey * s + 40 * s], fill=(240, 196, 60))
    lx, ly = d["lantern"]
    dr.ellipse([lx * s - 60 * s, ly * s - 80 * s, lx * s + 60 * s, ly * s + 80 * s], fill=(255, 120, 30))
    return im


def export():
    out = {}
    for level in L:
        out[level] = {}
        for variant in ("wide", "tall"):
            d = load(level, variant)
            ents = d["entrance"]
            out[level][variant] = {
                "size": list(d["size"]),
                "ppu": PPU,
                "k": K,
                "roadHalf": d.get("road_half", ROAD_HALF),
                "paths": [[[round(x, 1), round(y, 1)] for x, y in catmull(c, 0.25 * PPU)] for c in d["paths"]],
                "pads": [list(p) for p in d["pads"]],
                "entrances": [list(e) for e in ents],
                "exit": list(d["exit"]),
                "lantern": list(d["lantern"]),
                "flameH": d.get("flame_h", 80),
                "gate": GATE.get((level, variant), 0.1),
                "extras": d.get("extras", {}),
                "lights": d.get("lights", []),
                "occluders": d.get("occluders", []),
                "fires": d.get("fires", []),
            }
    p = os.path.join(ROOT, "src", "data", "layouts.json")
    os.makedirs(os.path.dirname(p), exist_ok=True)
    json.dump(out, open(p, "w"), separators=(",", ":"))
    print("wrote", p, os.path.getsize(p), "bytes")


def overlay(level, variant, src=None, out=None, scale=0.5):
    d = load(level, variant)
    src = src or os.path.join(ROOT, "public", "assets", "maps", f"{level}_{variant}.webp")
    im = Image.open(src).convert("RGB")
    w, h = d["size"]
    if im.size != (w, h):
        im = im.resize((w, h), Image.LANCZOS)
    im = im.resize((int(w * scale), int(h * scale)), Image.LANCZOS)
    ov = Image.new("RGBA", im.size, (0, 0, 0, 0))
    dr = ImageDraw.Draw(ov)
    s = scale
    for cps in d["paths"]:
        dense = catmull(cps)
        rb = ribbon(dense, d.get("road_half", ROAD_HALF))
        dr.line([(x * s, y * s) for x, y in rb + [rb[0]]], fill=(0, 255, 255, 255), width=3)
        dr.line([(x * s, y * s) for x, y in dense], fill=(255, 255, 0, 255), width=2)
        for i, (x, y) in enumerate(cps):
            dr.ellipse([x * s - 5, y * s - 5, x * s + 5, y * s + 5], fill=(255, 0, 255, 255))
            dr.text((x * s + 6, y * s - 14), str(i), fill=(255, 255, 255, 255))
    for i, (x, y) in enumerate(d["pads"]):
        rx, ry = PAD_R * PPU * s, PAD_R * PPU * K * s
        dr.ellipse([x * s - rx, y * s - ry, x * s + rx, y * s + ry], outline=(255, 60, 60, 255), width=3)
        dr.text((x * s - 6, y * s - 8), chr(65 + i), fill=(255, 255, 255, 255))
    ents = d["entrance"]
    for x, y in ents + [list(d["exit"])]:
        dr.rectangle([x * s - 8, y * s - 8, x * s + 8, y * s + 8], outline=(0, 255, 0, 255), width=3)
    lx, ly = d["lantern"]
    dr.line([(lx * s - 14, ly * s), (lx * s + 14, ly * s)], fill=(255, 160, 0, 255), width=3)
    dr.line([(lx * s, ly * s - 14), (lx * s, ly * s + 14)], fill=(255, 160, 0, 255), width=3)
    res = Image.alpha_composite(im.convert("RGBA"), ov).convert("RGB")
    if out:
        res.save(out, quality=88)
    return res


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "guides"
    if cmd == "guides":
        os.makedirs(os.path.join(ROOT, "art-src", "guides"), exist_ok=True)
        for level in (sys.argv[2:] or L):
            for variant in ("wide", "tall"):
                im = guide(level, variant)
                im.save(os.path.join(ROOT, "art-src", "guides", f"{level}_{variant}.png"))
                d = load(level, variant)
                print(level, variant, "pads", len(d["pads"]), "path m", [round(length_m(catmull(c))) for c in d["paths"]])
    elif cmd == "export":
        export()
    elif cmd == "overlay":
        lv, var = sys.argv[2], sys.argv[3]
        overlay(lv, var, out=sys.argv[4])

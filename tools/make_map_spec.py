#!/usr/bin/env python3
"""Write tools/specs/maps2_<wide|tall>.json: the paintings for levels 5 to 8 (see tools/layouts.py for their layouts).

    python3 tools/make_map_spec.py [wide|tall]

The prompts build on those of the first four levels, read from tools/specs/maps.json. The wide painting of each level
is made first; the tall one is then painted with the wide one as its style guide.
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
base = json.load(open(os.path.join(ROOT, "tools/specs/maps.json")))
HEAD = {j["name"].split("_")[1]: j["input"]["prompt"].split("LEVEL:")[0] for j in base if j["name"].startswith("emberfall")}

STYLE_OLD = "The SECOND image shows the art style, palette and mood to match (ignore its layout, and do not copy its characters, towers or interface)."
STYLE_NEW = ("The SECOND image is another finished level of the same game: match its painting technique, brushwork, amount of detail, "
             "viewing angle, and the way the road, the round stone build pads and the great brass lantern are drawn. Do NOT copy its "
             "setting, layout, colours or time of day: this level has its own, described below.")
STYLE_SAME = ("The SECOND image is the same level painted in the other screen format: paint the same place, with the same road surface, "
              "buildings, props, palette and light, rearranged to the new layout sketch.")

LEVELS = {
    "saltwind": dict(
        style="marigold",
        text="Saltwind Quay, an old harbour town at sunset. The road is pale weathered flagstones along stone quays. Two roads come in "
             "(the two black ellipses): one down a gangplank from a black-sailed ship moored against the sea wall, one up from a beached "
             "longboat on the sand; they join, and the road ends at the door of a whitewashed stone lighthouse (yellow box) whose top is the "
             "great lantern (orange). Blue is sea water: a long calm harbour basin with straight stone quay walls runs through the middle of "
             "the picture and is open to the sea at the picture's edge. Keep the whole basin as open, flat, empty water: no boats, jetties, "
             "posts, buoys or rocks in it. Scenery, all set back from the road: fishing nets on drying racks, lobster pots, stacked crates "
             "and barrels, coiled rope, mooring bollards, an upturned rowing boat, a fish stall with a striped awning, whitewashed cottages "
             "with terracotta roofs, anchors, a sea wall, strings of signal flags. Palette: coral, rose and gold sunset light, turquoise and "
             "deep teal water with coral reflections, cream-white stone, long violet shadows.",
        top="open sea, far islands and a low coral sun",
        bottom="foreground quay stones, coiled ropes and nets"),
    "dunehold": dict(
        style="marigold",
        text="Dunehold, a ruined caravan city in the desert in late-afternoon sun. The road is big worn sandstone paving slabs, half drifted "
             "with sand. It comes out of a great carved stone doorway in a canyon wall (black ellipse), runs in a long loop and crosses its "
             "own earlier stretch at a flat paved crossroads plaza (a plain level crossing, no bridge), and ends at the gate of a sandstone "
             "fort (yellow box) whose tower carries the great lantern (orange). Blue is the still water of a small palm oasis. Scenery, all "
             "set back from the road: toppled columns, half-buried giant stone statues, market awnings in faded teal and crimson, clay urns "
             "and amphorae, date palms, a dry fountain, carpets and saddle bags, stepped ruins, dunes with wind ripples. Palette: warm ochre, "
             "sand-gold and terracotta, turquoise and teal accents, long cool violet-blue shadows.",
        top="far mesas and dunes under a clear teal-to-gold sky",
        bottom="foreground dune crests and broken column tops"),
    "kilnrock": dict(
        style="emberfall",
        legend=" In this level red is slow glowing molten lava (there is no water), and each purple disc lying ON the road is a round iron "
               "furnace grate set flush into the road surface, as wide as the road, glowing dull red from below: paint every grate exactly "
               "where its disc is.",
        text="Kilnrock Foundry, an ancient abandoned foundry in a cavern inside a volcano. The road is dark basalt slabs edged with iron "
             "strips. The main road comes out of a rough cave tunnel (black ellipse) and circles almost all the way round a broad central "
             "rock plateau before it ends at the iron doors of the great forge hall (yellow box), which carries the great lantern (orange). "
             "A second, shorter road comes out of a timbered mine tunnel with cart rails (the other black ellipse) and joins the ring. "
             "Scenery, all set back from the road: giant chains and cogwheels, cold crucibles, anvils, bellows, ore carts on rails, heaps of "
             "coal and slag, basalt columns, stalagmites, iron gantries. Light: a dark cavern in charcoal, deep plum and iron grey, lit from "
             "below by the orange-red glow of the lava, with readable shapes in the shadows; clear warm gold only at the great lantern.",
        top="the cavern roof: hanging stalactites and far glowing fissures",
        bottom="dark foreground basalt and the glow of lava"),
    "starfall": dict(
        style="emberfall",
        text="Starfall Observatory, a mountaintop above the clouds on a night of aurora. The road is pale moonstone paving inlaid with thin "
             "brass star-chart lines. Three roads come in (the three black ellipses), each up a stair out of a stone archway at the edge of "
             "the summit; they meet at a round paved court and go on as one winding road that ends at the door of a domed stone observatory "
             "(yellow box) whose open dome carries the great lantern (orange). Scenery, all set back from the road: brass telescopes and "
             "armillary spheres on plinths, star-map mosaics, standing stones carved with constellations, wind-bent pines, fallen meteorites "
             "glowing faintly in small craters, low walls and stairways, banners with a lantern emblem; at the picture's edges the ground "
             "falls away into a sea of clouds. Palette: deep indigo and teal night with ribbons of green, turquoise and magenta aurora light "
             "reflected softly on the stone; silver starlight; warm gold only at the great lantern.",
        top="starry sky with ribbons of aurora above a sea of clouds",
        bottom="dark foreground rocks and pine tops above the clouds"),
}


def main():
    which = sys.argv[1] if len(sys.argv) > 1 else "wide"
    spec = []
    for name, k in LEVELS.items():
        head = HEAD[which]
        if which == "wide":
            head = head.replace(STYLE_OLD, STYLE_NEW)
            ref = f"@art-src/guides/style_{k['style']}_wide.jpg"
            tail = f" Along the top edge only, a narrow band of {k['top']}."
            size = {"width": 3840, "height": 1920}
        else:
            head = head.replace(STYLE_OLD, STYLE_SAME)
            ref = f"@art-src/guides/style_{name}_wide.jpg"
            tail = f" At the very top, a narrow band of {k['top']}; at the very bottom, {k['bottom']}."
            size = {"width": 1920, "height": 3840}
        assert STYLE_OLD not in head
        head = re.sub(r"in the look of a 1990s [^,.]*? theatrical feature", "in the look of a 1990s traditional hand-drawn theatrical animated feature", head)
        if k.get("legend"):
            marker = "the flat background colour is free ground for scenery."
            assert marker in head
            head = head.replace(marker, marker + k["legend"])
        spec.append({"name": f"{name}_{which}", "endpoint": "openai/gpt-image-2.6/sunburst/edit", "out": f"art-src/maps/{name}_{which}.png",
                     "input": {"prompt": head + "LEVEL: " + k["text"] + tail, "image_urls": [f"@art-src/guides/{name}_{which}.png", ref],
                               "image_size": size, "quality": "high"}})
    out = os.path.join(ROOT, f"tools/specs/maps2_{which}.json")
    json.dump(spec, open(out, "w"), indent=1)
    print("wrote", out, len(spec), "jobs")


if __name__ == "__main__":
    main()

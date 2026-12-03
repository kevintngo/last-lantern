#!/usr/bin/env python3
"""Each level's own tower (Emberfall keeps only the core four): the buildings, their moving parts, their icons.

    python3 tools/make_unique_spec.py        -> tools/specs/unique_a.json (buildings, guns, props, icons, the heron's stance)
    python3 tools/make_unique_spec.py heron  -> tools/specs/unique_b.json (the heron's animations; needs its stance first)
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EDIT = "openai/gpt-image-2.6/sunburst/edit"
T2I = "openai/gpt-image-2.6/sunburst/text-to-image"
SHEET = "@concept/06-tower-sheet.png"
CAST = "@concept/05-cast-lineup.png"

PROP = (" Drawn as a hand-inked cel prop from a classic 1990s traditional hand-drawn animated feature film: clean tapered dark-plum ink outlines, "
        "flat opaque gouache colours with one or two crisp shadow tones, warm key light from the upper left and a cool violet shadow side. "
        "Three-quarter top-down view, the camera looking down from about 30 degrees above the horizon exactly like the reference sheet, so round footprints read as wide ellipses. "
        "The whole object is centred with a little empty margin on every side. Only this one object: no ground, no grass, no stone base ring under it, no cast shadow on the ground, "
        "no people, no animals, no text, no labels. Transparent background.")

TOWERS = {
    # Marigold Vale: bees for the crowds
    "beehive_1": "the tier I BEEHIVE: a big round golden straw bee skep, a dome of coiled straw rope with a small dark entrance hole near its base, sitting on a sturdy wooden stand "
                 "of four short legs with a plank shelf, a little wooden flower box of orange marigolds on the shelf beside it, a clay honey pot, and a small cream cloth banner with a "
                 "gold lantern emblem hanging from the shelf. No bees",
    "beehive_2": "the tier II BEEHIVE: three golden straw bee skeps of different sizes on a two-level wooden rack under a small steep thatched straw roof on four timber posts, "
                 "each skep with a small dark entrance hole, honeycomb frames leaning on the rack, a clay honey pot, marigolds in a flower box, and a red banner with a gold lantern "
                 "emblem. No bees",
    "beehive_3": "the tier III BEEHIVE: a tall round honey-house tower: a timber-framed drum of stacked golden straw skeps and honey-coloured wooden hive boxes with many small dark "
                 "entrance holes, a wide conical thatched roof topped by a little round lookout cupola, golden honey dripping from the eaves, marigold flower boxes around its "
                 "foot, and two long red banners with a gold lantern emblem. No bees",
    # Mosswater: a heron that spears what matters
    "heron_1": "the tier I HERON ROOST: a small round reed-thatched hut on four tall wooden stilts standing in a clump of reeds and cattails, with a ladder, a small plank landing "
               "deck, a tall bare wooden perch pole rising from the deck with a short crossbar at its top, a fishing creel, and a small cream cloth banner with a gold lantern "
               "emblem. There is no bird anywhere; the perch is empty",
    "heron_2": "the tier II HERON ROOST: a taller two-storey stilt house of weathered timber and bundled reeds with a steep thatched roof, a plank balcony all round, hanging "
               "green-glass float lanterns, cattails at its foot, and a tall forked wooden perch post rising high above the roof, plus a red banner with a gold lantern emblem. "
               "There is no bird anywhere; the perch is empty",
    "heron_3": "the tier III HERON ROOST: a grand tiered stilt pagoda of dark timber and golden reed thatch with three overhanging thatched roofs, carved heron-head finials on the "
               "eaves, hanging lanterns, cattails at its foot, and a tall carved wooden perch at the very top, plus two long red banners with a gold lantern emblem. There is no "
               "bird anywhere; the perch is empty",
    # Frostspire: a fire that melts armour
    "hearth_1": "the tier I HEARTH: a round open fire pit built of rough grey fieldstones with a wide iron grate heaped with dark unlit coals and split logs, under a tall copper "
                "smoke hood on four iron legs, a stack of firewood, an iron poker leaning on the stones, and a small cream cloth banner with a gold lantern emblem. No flame, no smoke",
    "hearth_2": "the tier II HEARTH: a squat round red-brick oven hearth with a wide arched fire mouth facing the viewer, heaped with dark unlit coals and logs, a tall brick "
                "chimney with a copper cap, an iron kettle hanging on a hook, stacked firewood, and a red banner with a gold lantern emblem. No flame, no smoke",
    "hearth_3": "the tier III HEARTH: a great stone forge hearth: a broad stone base with a huge arched fire mouth facing the viewer heaped with dark unlit coals, a big leather "
                "blacksmith's bellows on a timber frame at one side, a tall square stone chimney with an iron cowl, an anvil, stacked firewood, and two long red banners with a "
                "gold lantern emblem. No flame, no smoke",
    # Saltwind: a harpoon that goes through a whole line
    "harpoon_1": "the tier I HARPOON GUN emplacement WITHOUT its gun: a square timber dock platform on thick tarred wooden piles, a plank deck with a rope railing on short posts, "
                 "a wooden capstan winch wound with thick rope at the back corner, a coil of rope, a barrel, and a small cream cloth banner with a gold lantern emblem. In the "
                 "middle of the deck is a flat round empty turntable pad. There is no gun anywhere",
    "harpoon_2": "the tier II HARPOON GUN emplacement WITHOUT its gun: a round harbour bastion of pale sea-worn stone bound with tarred timber, a crenellated rim around a flat "
                 "empty round gun deck on top, a big wooden capstan winch with thick rope on one side, a ship's bell, coils of rope, and a red banner with a gold lantern emblem. "
                 "There is no gun anywhere; the gun deck is bare",
    "harpoon_3": "the tier III HARPOON GUN emplacement WITHOUT its gun: a tall round harbour tower of red-and-white striped stone like a short lighthouse, a wide flat empty "
                 "round gun deck on top ringed by a brass railing, a big iron winch drum with heavy chain on its side, a rack of spare harpoons, coils of rope, and two long red "
                 "banners with a gold lantern emblem. There is no gun anywhere; the gun deck is bare",
    # Dunehold: a ray that ignores armour
    "mirror_1": "the tier I SUN MIRROR: a slender sandstone pillar with carved bands, holding at its top a round polished bronze mirror dish in a bronze fork mount, the mirror "
                "tilted toward the viewer, a small striped cloth awning, and a cream cloth banner with a gold lantern emblem. The mirror shows only a warm bronze sheen with one "
                "crisp highlight: no glow, no rays, no beam",
    "mirror_2": "the tier II SUN MIRROR: a taller square sandstone obelisk with carved sun reliefs and turquoise tile bands, carrying a larger round polished bronze mirror dish on "
                "a geared bronze mount at its top, the mirror tilted toward the viewer, and a red banner with a gold lantern emblem. The mirror shows only a warm sheen with one "
                "crisp highlight: no glow, no rays, no beam",
    "mirror_3": "the tier III SUN MIRROR: a grand stepped sandstone sun-temple tower with turquoise tile bands and gold sun emblems, carrying a huge round polished gold mirror "
                "dish ringed by small mirror petals on a heavy geared mount at its top, the mirror tilted toward the viewer, and two long red banners with a gold lantern emblem. "
                "The mirror shows only a warm sheen with one crisp highlight: no glow, no rays, no beam",
    # Kilnrock: water that cracks hot armour
    "quench_1": "the tier I QUENCH TOWER: a big round wooden water barrel on a tall timber trestle, a long-handled iron hand pump at its side, a short brass hose nozzle on a "
                "swivel at its top, a few drips of water, two wooden buckets, and a small cream cloth banner with a gold lantern emblem. No spray, no jet of water",
    "quench_2": "the tier II QUENCH TOWER: a larger round wooden water tank bound with iron hoops on a stone-and-timber tower, a big pump wheel, copper pipes, a long brass "
                "nozzle on a swivel at its top, buckets, and a red banner with a gold lantern emblem. No spray, no jet of water",
    "quench_3": "the tier III QUENCH TOWER: a tall riveted iron water tower with a domed tank, a brass pressure gauge, copper pipes running down to a little steam pump at its "
                "foot, a long brass nozzle on a swivel at its top, and two long red banners with a gold lantern emblem. No spray, no jet of water",
    # Starfall: an orrery that marks foes for the others
    "orrery_1": "the tier I ORRERY: a small brass orrery on a round carved stone plinth: a gold sun ball at its centre with thin brass arms carrying little coloured planet balls "
                "and two thin brass rings around it, a small brass telescope on a tripod beside the plinth, and a cream cloth banner with a gold lantern emblem. No glow",
    "orrery_2": "the tier II ORRERY: an open stone observatory pavilion: a round stone platform with four slender columns holding a dome frame of curved brass ribs, and under it "
                "a larger brass orrery with a gold sun ball, coloured planet balls on curved arms and three brass rings, star charts pinned to a column, and a red banner with a "
                "gold lantern emblem. No glow",
    "orrery_3": "the tier III ORRERY: a tall round stargazer's tower of deep blue stone with silver star inlays and a balcony ringed by a brass railing, and on its open top a "
                "grand brass orrery of many nested rings and planet balls around a gold sun, a long brass telescope pointing at the sky, and two long red banners with a gold "
                "lantern emblem. No glow",
}

TURN = ("draw a hand-drawn cel animation TURNTABLE of the gun alone: 12 frames, seen from the same fixed camera looking down from about 30 degrees above. "
        "The gun sits on a small round wooden turntable base and rotates in place about its vertical axis by exactly 30 degrees clockwise per frame: frame 1 the muzzle points to the right (3 o'clock), "
        "frame 2 to 4 o'clock (right and slightly toward the viewer), frame 4 straight toward the viewer (6 o'clock), frame 7 to the left (9 o'clock), frame 10 straight away from the viewer (12 o'clock), "
        "frame 12 at 2 o'clock, a full even revolution. The gun keeps exactly the same size, design and colours on every frame and stays centred. Its muzzle is empty: no harpoon loaded, no rope. "
        "Clean tapered hand-inked outline in dark plum ink, flat opaque cel colours with one crisp shadow tone and a warm highlight on the metal, classic 1990s traditional hand-drawn feature "
        "animation prop look. Nothing else in frame. Transparent background.")
GUNS = {
    "hgun_1": "Using the tower design sheet only for the drawing style, draw a light whaling HARPOON GUN: a slim bronze launcher barrel with a flared muzzle on a swivel post, a "
              "wooden shoulder stock with two brass handles at its back end, and a small rope drum under it. Then ",
    "hgun_2": "Using the tower design sheet only for the drawing style, draw a heavier HARPOON GUN: a longer dark iron launcher barrel with brass bands and a flared muzzle on a "
              "sturdy swivel mount with a little wooden seat frame and a rope drum. Then ",
    "hgun_3": "Using the tower design sheet only for the drawing style, draw a great HARPOON CANNON: a huge riveted bronze launcher with a wide flared muzzle on a heavy swivel "
              "carriage with a big rope drum and a gear wheel. Then ",
}

SHEETTAIL = (" Every item is a separate hand-inked cel prop from a classic 1990s traditional hand-drawn animated feature film: clean tapered dark-plum ink outlines, flat opaque "
             "gouache colours with one crisp shadow tone, warm light from the upper left. The items are all drawn large, evenly spaced in a tidy grid with wide empty gaps between "
             "them, none touching or overlapping. No labels, no numbers, no text, no frames, no ground, no cast shadows, no glow. Transparent background.")
PROPS = ("A prop sheet with exactly 4 separate game props in a grid of 2 columns and 2 rows. Top row, left to right: "
         "(1) a long barbed iron whaling HARPOON lying flat and pointing straight to the right: a sharp arrowhead tip with two backward barbs, a long dark iron shaft, and a short "
         "frayed tail of rope tied through an eye at its back end; "
         "(2) a single plump cartoon HONEYBEE in flight seen from the side, facing right: a round fuzzy golden-and-black striped body, big dark eyes, a tiny stinger, and two small "
         "pale translucent wings raised above its back. "
         "Bottom row, left to right: "
         "(3) a small chunky five-pointed gold STAR with a cream highlight and a dark amber shadow side, like a sheriff's star without any circle; "
         "(4) a single big glossy blue WATER DROP, teardrop shaped, with a white highlight." + SHEETTAIL)

FXTAIL = (" Hand-drawn cel effects animation in the manner of classic 1990s traditional feature-film effects animators: flat opaque cel paint shapes with crisp edges and a thin coloured "
          "ink line on the outer edge only, strong clear silhouettes that change shape from frame to frame, drawn on twos. Nothing else in frame: no ground, no characters, no text, "
          "no soft glow, no gradients. Transparent background.")
SPLASH = ("A splash of water landing on the ground that plays once over 8 frames, centred a little below the middle of the frame. Frame 1: a flat blue splat. Frames 2 and 3: a "
          "crown of blue and white water shoots up and outward with round droplets flying off. Frames 4 to 6: the crown falls apart into droplets that arc outward and down, "
          "and a little puff of white steam rises. Frames 7 and 8: only a few small droplets and a fading wisp of steam are left.")

ICON = (" Each icon is a chunky, simple, instantly readable emblem painted in warm polished brass and gold with one deep amber shadow tone and a small cream highlight, with a clean "
        "dark-plum ink outline, like the hand-painted prop emblems of a classic 1990s traditional hand-drawn animated feature film. All icons are the same size, evenly spaced in a "
        "tidy grid with wide empty gaps, none touching. No labels, no numbers, no text, no circles or frames around the icons, no cast shadows. Transparent background.")
ICONS = ("In exactly the same painted brass-and-gold emblem style as the reference icon sheet, draw a new sheet of exactly 8 game interface icons in a grid of 4 columns and 2 rows. "
         "Row 1, left to right: a round straw bee skep hive with one little bee beside it; the head and long neck of a heron in profile with a long dagger beak; a fireplace arch "
         "with a tall flame inside it; a barbed harpoon pointing up to the right with a curl of rope. "
         "Row 2, left to right: a round mirror on a little stand throwing one straight ray; a brass hose nozzle spraying a fan of water drops; a small orrery, a sun ball with "
         "one ringed planet on a curved arm; a honey dipper." + ICON)

HERON_D = ("the ROOST HERON, a tall elegant blue-grey heron with a white face and neck, a long black crest plume, a long sharp dagger-like yellow beak, long yellow legs, and a "
           "small red scarf with a gold lantern emblem tied around its neck")
STYLE = ("Clean tapered hand-inked outline in dark plum ink, flat opaque cel paint colours with one crisp shadow tone, classic 1990s traditional hand-drawn feature animation look.")
TAIL = (" Exactly the same bird on every frame: same design, proportions, colours and size, and the same scale across all frames. " + STYLE +
        " The whole bird fits inside the frame with a little margin. Only this one bird: no perch, no ground, no water, no cast shadow, no other characters, no text, no glow or "
        "ring effects. Transparent background.")
HERON_REF = "@art-src/chars/refs/heron_stance.png"


def building(name, d):
    return {"name": "tower_" + name, "endpoint": EDIT, "out": f"art-src/towers/{name}.png",
            "input": {"prompt": "Using the tower design sheet as the design reference, draw one single building: " + d + "." + PROP,
                      "image_urls": [SHEET], "image_size": {"width": 1024, "height": 1280}, "background": "transparent",
                      "output_format": "png", "quality": "high"}}


def spec_a():
    spec = [{"name": "heron_stance", "endpoint": EDIT, "out": "art-src/chars/refs/heron_stance.png",
             "input": {"prompt": f"Using the reference model sheet only for the drawing style, draw one single character: {HERON_D}. Strict SIDE view facing right, standing tall "
                                 "and alert on one long leg with the other leg tucked up, its neck in a proud S-curve, beak level. " + STYLE +
                                 " The whole bird fits inside the frame with a little margin. Only this one bird: no perch, no ground, no water, no cast shadow, no text. Transparent background.",
                       "image_urls": [CAST], "image_size": {"width": 1024, "height": 1024}, "background": "transparent", "output_format": "png", "quality": "high"}}]
    spec += [building(n, d) for n, d in TOWERS.items()]
    for name, d in GUNS.items():
        spec.append({"name": name, "endpoint": EDIT, "out": f"art-src/fx/{name}.gif",
                     "input": {"prompt": d + TURN, "image_urls": [SHEET], "image_size": {"width": 816, "height": 816}, "background": "transparent",
                               "output_format": "gif", "frame_count": 12, "frame_duration_ms": 120, "quality": "medium"}})
    spec.append({"name": "props_u", "endpoint": T2I, "out": "art-src/props/unique.png",
                 "input": {"prompt": PROPS, "image_size": {"width": 1536, "height": 1024}, "background": "transparent", "output_format": "png", "quality": "high"}})
    spec.append({"name": "fx_splash", "endpoint": T2I, "out": "art-src/fx/splash.gif",
                 "input": {"prompt": SPLASH + FXTAIL, "image_size": {"width": 832, "height": 832}, "background": "transparent",
                           "output_format": "gif", "frame_count": 8, "frame_duration_ms": 90, "quality": "medium"}})
    spec.append({"name": "icons_d", "endpoint": EDIT, "out": "art-src/ui/icons_d.png",
                 "input": {"prompt": ICONS, "image_urls": ["@art-src/ui/icons_a.png"], "image_size": {"width": 1536, "height": 768}, "background": "transparent",
                           "output_format": "png", "quality": "high"}})
    return spec


HERON_ANIMS = {
    "perch": "Strict SIDE view facing right. A gentle looping idle while it stands watch: frame 1 is exactly the pose of the second reference image, standing on one leg; frames 2 "
             "to 8 make a smooth loop back into frame 1: it breathes, turns its head a little to look along the ground ahead, gives its feathers one small ruffle and its crest "
             "plume sways. Small movements only, so that it loops cleanly; the standing foot stays on the same spot.",
    "fly_side": "Strict SIDE view facing right, in flight: a looping flight cycle on the spot. Its neck is folded back into a tight S, its long legs trail straight out behind, "
                "and its broad rounded wings beat in big slow strokes. A smooth loop of 8 different poses: wings fully up, half down, level, fully down and cupped, then "
                "rising again, the body bobbing up as the wings beat down.",
    "strike": "Strict SIDE view facing right, in flight. A lightning-fast spear strike that plays once: frame 1 it hovers with wings spread; frames 2 and 3 it draws its neck "
              "far back into a coiled S and flares its wings up (the wind-up, held); frame 4 it shoots its whole neck and dagger beak forward and down at a steep angle, drawn "
              "with a bold hand-drawn smear; frame 5 the strike at full stretch, neck straight as a spear, beak pointing down and forward; frames 6 to 8 it snaps its neck "
              "back and returns to the hovering pose of frame 1.",
}


def spec_b():
    head = f"Using the character {HERON_D}, from the reference model sheet, draw a hand-drawn cel animation: 8 frames. The second reference image shows exactly how this bird looks. "
    return [{"name": "heron_" + k, "endpoint": EDIT, "out": f"art-src/chars/heron_{k}.gif",
             "input": {"prompt": head + p + TAIL, "image_urls": [CAST, HERON_REF], "image_size": {"width": 832, "height": 832}, "background": "transparent",
                       "output_format": "gif", "frame_count": 8, "frame_duration_ms": 90, "quality": "medium"}} for k, p in HERON_ANIMS.items()]


def main():
    b = "heron" in sys.argv[1:]
    spec = spec_b() if b else spec_a()
    out = os.path.join(ROOT, "tools", "specs", "unique_b.json" if b else "unique_a.json")
    json.dump(spec, open(out, "w"), indent=1)
    print(len(spec), "jobs ->", os.path.relpath(out, ROOT))


if __name__ == "__main__":
    main()

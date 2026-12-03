#!/usr/bin/env python3
"""Write tools/specs/mech.json: the props, effects and icons for each level's own mechanism."""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EDIT = "openai/gpt-image-2.6/sunburst/edit"
T2I = "openai/gpt-image-2.6/sunburst/text-to-image"
SHEET = "@concept/06-tower-sheet.png"
spec = []

PROP = (" Drawn as a hand-inked cel prop from a classic 1990s traditional hand-drawn animated feature film: clean tapered dark-plum ink outlines, "
        "flat opaque gouache colours with one or two crisp shadow tones, warm key light from the upper left and a cool violet shadow side. "
        "Three-quarter top-down view, the camera looking down from about 30 degrees above the horizon exactly like the buildings on the reference sheet, so round shapes on the ground read as wide ellipses. "
        "The whole object is centred with a little empty margin on every side. Only this one object: no water, no ripples, no ground, no cast shadow, no people, no text, no labels. Transparent background.")
spec.append({"name": "mech_raft", "endpoint": EDIT, "out": "art-src/mech/raft.png",
             "input": {"prompt": "Using the reference sheet only for the drawing style and the camera angle, draw one single object: a sturdy flat wooden harbour FERRY RAFT. A broad deck of thick weathered timber planks, about twice as wide as it is deep, lashed with rope onto fat log floats that show along its edges, with an iron mooring ring on each corner, a coil of rope, a short corner post at the front left carrying a small lit brass lantern, and a low rope railing on two short posts along the back edge. "
                                 "In the middle of the deck is a round flat paving of pale grey stone slabs with a thin brass rim, an EMPTY circular building pad that takes up most of the deck. Nothing is built on it and nothing stands on it." + PROP,
                       "image_urls": [SHEET], "image_size": {"width": 1280, "height": 960}, "background": "transparent", "output_format": "png", "quality": "high"}})

SHEETTAIL = (" Every item is a separate hand-inked cel prop from a classic 1990s traditional hand-drawn animated feature film: clean tapered dark-plum ink outlines, flat opaque gouache colours with one crisp shadow tone, warm light from the upper left. "
             "The items are all drawn large, evenly spaced in a tidy grid with wide empty gaps between them, none touching or overlapping. No labels, no numbers, no text, no frames, no ground, no cast shadows. Transparent background.")
spec.append({"name": "mech_sheet", "endpoint": T2I, "out": "art-src/mech/sheet.png",
             "input": {"prompt": "A prop sheet with exactly 6 separate game props in a grid of 3 columns and 2 rows. Top row, left to right: "
                                 "(1) a roadside FIRE BRAZIER: a wide black wrought-iron basket bowl on three splayed iron legs, heaped with dark unlit coals and a few split logs, with no flame at all; "
                                 "(2) a big round HAY BALE seen exactly end-on like a wheel: a perfect circle of golden straw wound in a tight spiral, bound by two crossing ropes, with a few loose straws sticking out around its rim; "
                                 "(3) a wooden crossroads SIGNPOST: a stout upright post with a little pointed shingle cap, and two blank wooden arm boards near the top, one pointing to the left and one pointing to the right, with an empty iron hook hanging under the tip of each arm. "
                                 "Bottom row, left to right: "
                                 "(4) a jagged chunk of ICE WALL standing upright: a tight cluster of tall sharp pale-blue ice crystals and frozen blocks, a little wider than it is tall, with white highlights and deeper blue shadow facets; "
                                 "(5) a harbour MARKER BUOY: a squat red-and-white striped wooden barrel float with a rope loop, and a short pole on top carrying a small lit brass lantern; "
                                 "(6) a loose flying TUFT OF STRAW: a small burst of golden straw stalks scattering outward." + SHEETTAIL,
                       "image_size": {"width": 1536, "height": 1024}, "background": "transparent", "output_format": "png", "quality": "high"}})

FXTAIL = (" Hand-drawn cel effects animation in the manner of classic 1990s traditional feature-film effects animators: flat opaque cel paint shapes with crisp edges and a thin coloured ink line on the outer edge only, "
          "strong clear silhouettes that change shape from frame to frame, drawn on twos. Nothing else in frame: no ground, no grate, no characters, no text, no soft glow, no gradients. Transparent background.")
FX = {
    "jet": "A furnace fire jet blasting straight UP from a point at the bottom centre of the frame, over 8 frames. Frame 1: a short spurt of yellow flame and sparks at the bottom centre. Frame 2: the flame shoots up to half the height of the frame. Frames 3, 4, 5 and 6: a tall narrow roaring column of white-yellow, orange and red fire reaching almost to the top of the frame, its tongues licking and twisting differently on each of these four frames, with a few sparks thrown off, the base staying at the bottom centre. Frame 7: the column collapses to half height and breaks into curls of dark grey smoke. Frame 8: only a few thin wisps of smoke and two sparks are left.",
    "shatter": "A wall of ice bursting apart, playing once over 8 frames, centred a little below the middle of the frame. Frame 1: a bright white star-shaped crack. Frames 2 to 4: sharp pale-blue and white ice shards of different sizes fly outward and upward in all directions with a few puffs of white frost. Frames 5 to 7: the shards tumble, shrink and fall, the frost puffs thin out. Frame 8: only a few tiny glinting specks remain.",
}
for name, d in FX.items():
    spec.append({"name": "fx_" + name, "endpoint": T2I, "out": f"art-src/fx/{name}.gif",
                 "input": {"prompt": d + FXTAIL, "image_size": {"width": 832, "height": 832}, "background": "transparent",
                           "output_format": "gif", "frame_count": 8, "frame_duration_ms": 90, "quality": "medium"}})

ICON = (" Each icon is a chunky, simple, instantly readable emblem painted in warm polished brass and gold with one deep amber shadow tone and a small cream highlight, with a clean dark-plum ink outline, "
        "like the hand-painted prop emblems of a classic 1990s traditional hand-drawn animated feature film. All icons are the same size, evenly spaced in a tidy grid with wide empty gaps, none touching. "
        "No labels, no numbers, no text, no circles or frames around the icons, no cast shadows. Transparent background.")
spec.append({"name": "icons_c", "endpoint": EDIT, "out": "art-src/ui/icons_c.png",
             "input": {"prompt": "In exactly the same painted brass-and-gold emblem style as the reference icon sheet, draw a new sheet of exactly 8 game interface icons in a grid of 4 columns and 2 rows. "
                                 "Row 1, left to right: a fire brazier bowl on three legs with a tall flame; a round hay bale seen end-on, a wheel of spiralled straw; a signpost with two arms pointing opposite ways; three sharp ice crystals standing side by side like a wall. "
                                 "Row 2, left to right: a little flat raft with a short mast and a small pennant; a sun with short pointed rays; a blacksmith's hand bellows; a brass spyglass telescope pointing up to the right." + ICON,
                       "image_urls": ["@art-src/ui/icons_a.png"], "image_size": {"width": 1536, "height": 768}, "background": "transparent", "output_format": "png", "quality": "high"}})

os.makedirs(os.path.join(ROOT, "tools/specs"), exist_ok=True)
json.dump(spec, open(os.path.join(ROOT, "tools/specs/mech.json"), "w"), indent=1)
print(len(spec), "jobs")

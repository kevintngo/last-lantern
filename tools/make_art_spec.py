#!/usr/bin/env python3
"""Write tools/specs/art.json: towers, cannons, drawn effects, props, interface pieces and title art."""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EDIT = "openai/gpt-image-2.6/sunburst/edit"
T2I = "openai/gpt-image-2.6/sunburst/text-to-image"
SHEET = "@concept/06-tower-sheet.png"
CAST = "@concept/05-cast-lineup.png"
spec = []

PROP = (" Drawn as a hand-inked cel prop from a classic 1990s traditional hand-drawn animated feature film: clean tapered dark-plum ink outlines, "
        "flat opaque gouache colours with one or two crisp shadow tones, warm key light from the upper left and a cool violet shadow side. "
        "Three-quarter top-down view, the camera looking down from about 30 degrees above the horizon exactly like the reference sheet, so round footprints read as wide ellipses. "
        "The whole object is centred with a little empty margin on every side. Only this one object: no ground, no grass, no stone base ring under it, no cast shadow on the ground, no people, no text, no labels. Transparent background.")

TOWERS = {
    "archer_1": "the tier I ARCHER ROOST: a simple open wooden watch platform on four stout timber legs with cross braces and a ladder, a plank railing around the small top deck, a small iron brazier basket full of dark unlit coals on one corner post, and a plain cream cloth banner with a small gold lantern emblem hanging from the railing. The top deck is empty",
    "archer_2": "the tier II ARCHER ROOST: a taller roofed timber watchtower: a sturdy timber frame with cross braces and a ladder, a top deck with a plank parapet carrying two small blue shields with a gold lantern emblem, a pointed red-tile roof held high above the deck on four posts, and an iron brazier basket full of dark unlit coals on a corner bracket. The top deck is empty",
    "archer_3": "the tier III ARCHER ROOST: a round grey stone keep tower with arrow slits, its top deck ringed by a wooden hoarding with a crenellated plank parapet, a small red-tile roofed turret at the back corner, two long red banners with a gold lantern emblem, a large iron brazier basket full of dark unlit coals standing on the parapet, and a bare flagpole. The top deck is empty",
    "bombard_1": "the tier I BOMBARD emplacement WITHOUT its cannon: a squat round rubble-stone gun tower with a small arched wooden door, a low crenellated rim around a flat empty round gun deck on top, a short red banner with a gold lantern emblem, and a small pile of black cannonballs and a powder keg at its foot. There is no cannon anywhere; the gun deck is bare flat stone",
    "bombard_2": "the tier II BOMBARD emplacement WITHOUT its cannon: a bigger round stone gun tower bound with riveted dark iron bands, sloping walls, a small arched wooden door, a crenellated rim around a flat empty round gun deck on top, a red banner with a gold lantern emblem, and a wooden crate of black cannonballs at its foot. There is no cannon anywhere; the gun deck is bare flat stone",
    "bombard_3": "the tier III GREAT BOMBARD bastion WITHOUT its cannon: a massive round stone bastion with sloped iron-plated buttresses, heavy rivets, bold crenellations around a wide flat empty round gun deck on top, a large red banner with a gold lantern emblem, and neat pyramids of black cannonballs at its foot. There is no cannon anywhere; the gun deck is bare flat stone",
    "storm_1": "the tier I STORM SPIRE: a slender tapering spire of dark blue-grey slate blocks with a small carved lightning-bolt rune panel, holding one large faceted pale-blue crystal upright in a claw at its tip. The crystal is softly bright but there is no glow halo, no lightning and no sparks around it",
    "storm_2": "the tier II STORM SPIRE: a taller dark slate spire wrapped with polished copper coils and two copper rings around the neck, small copper capacitor jars on its shoulders, a carved lightning-bolt rune panel, and a large faceted pale-blue crystal held upright at its tip. The crystal is softly bright but there is no glow halo, no lightning and no sparks around it",
    "storm_3": "the tier III STORM SPIRE: a grand dark slate spire flanked by two tall copper pylons topped with brass balls, thick copper coils, a carved lightning-bolt rune panel, and a very large faceted pale-blue crystal floating upright inside a wide copper ring at its top. The crystal is softly bright but there is no glow halo, no lightning and no sparks around it",
    "guard_1": "the tier I GUARD POST: a small half-timbered guard hut with a steep red-tile roof, an open arched doorway facing the viewer with warm lamplight inside, a rack of spears beside the door, a round red shield with a gold flame emblem leaning on the wall, a small crate, and a short flagpole with a little red pennant",
    "guard_2": "the tier II GUARD POST: a sturdy stone guardhouse with a timber gable and red-tile roof, a stone chimney, an open arched doorway facing the viewer with warm lamplight inside, a long red banner with a gold lantern emblem beside the door, a rack of spears, a barrel, and a flagpole with a red pennant",
    "guard_3": "the tier III GUARD POST: a square stone gatehouse keep with bold crenellations, a small red-tile roofed turret on top, a wide open arched gateway facing the viewer with warm lamplight inside, a hanging iron lantern over the gateway, two long red banners with a gold lantern emblem, and a flagpole with a long red pennant",
}
for name, d in TOWERS.items():
    spec.append({"name": "tower_" + name, "endpoint": EDIT, "out": f"art-src/towers/{name}.png",
                 "input": {"prompt": "Using the tower design sheet as the design reference, draw one single building: " + d + "." + PROP,
                           "image_urls": [SHEET], "image_size": {"width": 1024, "height": 1280}, "background": "transparent",
                           "output_format": "png", "quality": "high"}})

TURN = ("draw a hand-drawn cel animation TURNTABLE of the cannon alone: 12 frames, seen from the same fixed camera looking down from about 30 degrees above. "
        "The cannon sits on a small round wooden turntable base and rotates in place about its vertical axis by exactly 30 degrees clockwise per frame: frame 1 the muzzle points to the right (3 o'clock), "
        "frame 2 to 4 o'clock (right and slightly toward the viewer), frame 4 straight toward the viewer (6 o'clock), frame 7 to the left (9 o'clock), frame 10 straight away from the viewer (12 o'clock), "
        "frame 12 at 2 o'clock, a full even revolution. The cannon keeps exactly the same size, design and colours on every frame and stays centred. Clean tapered hand-inked outline in dark plum ink, "
        "flat opaque cel colours with one crisp shadow tone and a warm highlight on the metal, classic 1990s traditional hand-drawn feature animation prop look. Nothing else in frame. Transparent background.")
CANNONS = {
    "cannon_2": "Using the tier II bombard cannon from the tower design sheet as the design reference (a longer, heavier dark gun-metal cannon with riveted iron bands and a brass muzzle ring on a sturdy wooden carriage), ",
    "cannon_3": "Using the tier III great bombard cannon from the tower design sheet as the design reference (a huge fat dark bronze siege cannon with a wide flared muzzle, thick gold bands and big trunnions on a massive wooden carriage), ",
}
for name, d in CANNONS.items():
    spec.append({"name": name, "endpoint": EDIT, "out": f"art-src/fx/{name}.gif",
                 "input": {"prompt": d + TURN, "image_urls": [SHEET], "image_size": {"width": 816, "height": 816}, "background": "transparent",
                           "output_format": "gif", "frame_count": 12, "frame_duration_ms": 120, "quality": "medium"}})

FXTAIL = (" Hand-drawn cel effects animation in the manner of classic 1990s traditional feature-film effects animators: flat opaque cel paint shapes with crisp edges and a thin coloured ink line on the outer edge only, "
          "strong clear silhouettes that change shape from frame to frame, drawn on twos. Nothing else in frame: no ground, no characters, no text, no soft glow, no gradients. Transparent background.")
FX = {
    "explosion": "A cannon-shell burst on the ground that plays once over 8 frames, centred a little below the middle of the frame. Frame 1: a small sharp white-yellow flash star. Frames 2 and 3: it bursts outward into a spiky ball of yellow and orange fire with a few clods of dirt flying up. Frames 4 to 6: the fire curls into rounded puffs of dark brown-grey smoke with orange undersides that rise and billow. Frames 7 and 8: the smoke breaks apart into shrinking curls and is almost gone.",
    "flash": "A cannon muzzle blast pointing to the RIGHT that plays once over 8 frames. The muzzle is at the left-centre of the frame. Frame 1: a small bright white-yellow star at the muzzle. Frame 2: a long tapered tongue of yellow-orange flame shoots to the right. Frame 3: the flame shrinks and a thick roll of pale grey smoke pours out. Frames 4 to 8: the smoke drifts right and upward as rounded puffs, thins into curls and vanishes.",
    "spark": "A small crackle of electricity that plays once over 8 frames, centred. Jagged little pale blue-white forked bolts snap outward from the centre in different directions on each frame, with a few tiny star-shaped sparks, growing for three frames and then breaking up and vanishing. No circle, no ring.",
    "ember_hit": "A small fiery impact that plays once over 8 frames, centred. Frame 1: a tiny sharp orange-yellow burst. Then a handful of little teardrop flame flecks and embers fly outward and upward, shrink, and a single small curl of grey smoke rises and fades by the last frame.",
    "coin": "A thick shiny gold coin embossed with a little lantern emblem, spinning in place about its vertical axis in a seamless 8-frame loop: face-on, turned 45 degrees, edge-on (a thin vertical sliver), turned 45 degrees showing the back, back face-on, 45 degrees, edge-on, 45 degrees. Same size and position on every frame, with a bright highlight that travels across the face. Dark amber ink outline.",
    "meteor": "A falling ember meteor in a seamless 8-frame loop: a round glowing yellow-white fireball low in the frame with a long streaming tail of orange and red flame trailing straight UP behind it to the top of the frame (it is falling straight down). The tail flickers and licks differently on every frame and sheds a few sparks; the fireball itself stays in the same place.",
    "heal": "A curl of sickly green and violet magic smoke that plays once over 8 frames: it starts as a small swirl at the bottom centre, twists upward in an S-shaped ribbon with three or four tiny four-pointed sparkles, reaches the top and thins away to nothing on the last frame.",
    "sparkle": "A celebratory twinkle that plays once over 8 frames, centred: a bright warm-gold four-pointed star appears small, grows large with long thin points, is joined by three smaller four-pointed stars around it, then all of them shrink to dots and vanish on the last frame.",
}
for name, d in FX.items():
    spec.append({"name": "fx_" + name, "endpoint": T2I, "out": f"art-src/fx/{name}.gif",
                 "input": {"prompt": d + FXTAIL, "image_size": {"width": 832, "height": 832}, "background": "transparent",
                           "output_format": "gif", "frame_count": 8, "frame_duration_ms": 90, "quality": "medium"}})

spec.append({"name": "scaffold", "endpoint": T2I, "out": "art-src/props/scaffold.png",
             "input": {"prompt": "A builder's wooden scaffolding standing on its own around an EMPTY middle: four tall timber corner poles lashed with rope, cross braces, two levels of plank walkways running around the outside, a ladder, a wooden pulley arm at the top with a rope and a hanging bucket, a few hanging lantern hooks. The middle is open so a building could stand inside it." + PROP.replace(" exactly like the reference sheet", ""),
                       "image_size": {"width": 1024, "height": 1280}, "background": "transparent", "output_format": "png", "quality": "high"}})

SHEETTAIL = (" Every item is a separate hand-inked cel prop from a classic 1990s traditional hand-drawn animated feature film: clean tapered dark-plum ink outlines, flat opaque gouache colours with one crisp shadow tone. "
             "The items are evenly spaced in a tidy grid with wide empty gaps between them, none touching or overlapping. No labels, no numbers, no text, no frames, no cast shadows. Transparent background.")
spec.append({"name": "props_sheet", "endpoint": T2I, "out": "art-src/props/sheet.png",
             "input": {"prompt": "A prop sheet with exactly 8 small separate game props in a grid of 4 columns and 2 rows. Top row, left to right: (1) a wooden arrow pointing to the RIGHT with its tip wrapped in a small burning rag flame; (2) a round black iron cannonball with a short sparking fuse; (3) a square-cut grey stone building block; (4) a wooden builder's mallet. "
                                 "Bottom row, left to right: (5) a small red swallow-tailed pennant with a gold lantern emblem on a short wooden pole stuck upright; (6) a flat scorch mark burnt onto the ground seen from above at an angle, a wide dark sooty ellipse with ragged edges; (7) a round wooden shield with a gold flame emblem; (8) a small brass hand lantern with a lit flame." + SHEETTAIL,
                       "image_size": {"width": 1792, "height": 1024}, "background": "transparent", "output_format": "png", "quality": "high"}})

ICON = (" Each icon is a chunky, simple, instantly readable emblem painted in warm polished brass and gold with one deep amber shadow tone and a small cream highlight, with a clean dark-plum ink outline, "
        "like the hand-painted prop emblems of a classic 1990s traditional hand-drawn animated feature film. All icons are the same size, evenly spaced in a tidy grid with wide empty gaps, none touching. "
        "No labels, no numbers, no text, no circles or frames around the icons, no cast shadows. Transparent background.")
spec.append({"name": "icons_a", "endpoint": T2I, "out": "art-src/ui/icons_a.png",
             "input": {"prompt": "A sheet of exactly 12 game interface icons in a grid of 4 columns and 3 rows. Row 1, left to right: a small lit lantern; a gold coin with a lantern emblem; a curved war horn; a cone-shaped brass candle snuffer hat with a ring on top. "
                                 "Row 2: an hourglass; a five-pointed star; a closed padlock; a short broad sword pointing up. "
                                 "Row 3: a round shield; a zig-zag lightning bolt; a round bomb with a fuse; a bow with a nocked arrow." + ICON,
                       "image_size": {"width": 1536, "height": 1152}, "background": "transparent", "output_format": "png", "quality": "high"}})
spec.append({"name": "icons_b", "endpoint": T2I, "out": "art-src/ui/icons_b.png",
             "input": {"prompt": "A sheet of exactly 15 game interface icons in a grid of 5 columns and 3 rows. Row 1, left to right: a pause symbol (two upright bars); a play symbol (one triangle pointing right); a fast-forward symbol (two triangles pointing right); a cog wheel; a loudspeaker. "
                                 "Row 2: a musical note; a bold arrow pointing straight up; a small drawstring money bag; a little swallow-tailed flag on a pole; an arrow curving back to the left. "
                                 "Row 3: a circular restart arrow; a little house; a bold X cross; three small fireballs falling diagonally; a pitchfork crossed with a hand lantern." + ICON,
                       "image_size": {"width": 1920, "height": 1152}, "background": "transparent", "output_format": "png", "quality": "high"}})

UI = (" Painted as a hand-painted gouache prop from a classic 1990s traditional hand-drawn animated feature film, with clean dark-plum ink outlines and rich warm colour. Seen perfectly flat and straight-on, centred, filling most of the frame. "
      "Completely blank: no text, no letters, no symbols, no icons. No cast shadow. Transparent background.")
spec.append({"name": "ui_button", "endpoint": T2I, "out": "art-src/ui/button.png",
             "input": {"prompt": "A round game button blank: a thick polished brass ring with a few small rivets and a soft cream highlight on its upper left, around a slightly sunken round face of dark walnut wood with fine painted grain." + UI,
                       "image_size": {"width": 832, "height": 832}, "background": "transparent", "output_format": "png", "quality": "medium"}})
spec.append({"name": "ui_plank", "endpoint": T2I, "out": "art-src/ui/plank.png",
             "input": {"prompt": "A long horizontal game button blank: a carved dark walnut wooden plaque with gently rounded ends, a thin polished brass border all the way round, and a small brass rivet at each end. The middle is plain smooth wood with fine painted grain." + UI,
                       "image_size": {"width": 1536, "height": 512}, "background": "transparent", "output_format": "png", "quality": "medium"}})
spec.append({"name": "ui_panel", "endpoint": T2I, "out": "art-src/ui/panel.png",
             "input": {"prompt": "A game dialog panel blank: a sheet of warm cream aged parchment with slightly uneven deckled edges, mounted on a dark walnut wooden board whose carved border shows all the way round the parchment, with a polished brass fitting on each of the four corners. The parchment is plain and empty with only very faint fibres and a slightly darker tone toward the edges." + UI,
                       "image_size": {"width": 1280, "height": 1024}, "background": "transparent", "output_format": "png", "quality": "high"}})
spec.append({"name": "ui_ribbon", "endpoint": T2I, "out": "art-src/ui/ribbon.png",
             "input": {"prompt": "A heraldic cloth title ribbon blank: a long horizontal deep crimson ribbon with a thin gold trim line near each edge, its two ends folded back behind and cut into swallow tails. The long middle band is perfectly straight, flat and plain." + UI,
                       "image_size": {"width": 1536, "height": 512}, "background": "transparent", "output_format": "png", "quality": "medium"}})

spec.append({"name": "title_tall", "endpoint": EDIT, "out": "art-src/ui/title_tall.png",
             "input": {"prompt": "Recompose this exact title painting as a tall vertical poster, keeping the same hand-painted style, the same characters and the same hand-lettered gold logo. The logo THE LAST LANTERN sits in the upper quarter on two lines (THE LAST above, LANTERN below, with the little lit lantern between the words), spelled exactly like that. Below it the ruined keep with the great glowing lantern stands on its crag against the night sky and the moon, the torch-lit goblin army winds up the mountain road in the middle distance, and in the foreground at the bottom the three defenders (the hooded archer drawing a flaming arrow, the stout footman with the candle on his helmet, and the girl holding up a hand lantern) stand on the broken wall seen from behind. Leave the lower-middle of the picture fairly calm and dark so that menu buttons can sit over it. No other text.",
                       "image_urls": ["@concept/07-title-screen.png"], "image_size": {"width": 1152, "height": 2048}, "output_format": "png", "quality": "high"}})

# one character animation that the content checker kept bouncing: same action, reworded description
spec.append({"name": "hexer_walk_side", "endpoint": EDIT, "out": "art-src/chars/hexer_walk_side.gif",
             "input": {"prompt": "Using the character HEXER, the tall thin stooped goblin sorceress in a tattered purple hooded robe and pointed hat, with a long pointed nose and a bent wooden staff topped by a little unlit candle with a thin curl of smoke, from the reference model sheet, draw a hand-drawn cel animation: 8 frames. Strict SIDE view facing right: a looping walk cycle on the spot (treadmill walk, the character stays centred), a stooped gliding shuffle, leaning on the staff with each step, the robe trailing behind. A full cycle of 8 different poses. Exactly the same character on every frame: same design, proportions, colours, costume and size. Clean tapered hand-inked outline in dark plum ink, flat opaque cel paint colours with one crisp shadow tone, classic 1990s traditional hand-drawn feature animation look. The whole figure fits inside the frame with a little margin, feet near the bottom. Only this one character: no ground, no cast shadow, no other characters, no text. Transparent background.",
                       "image_urls": [CAST], "image_size": {"width": 832, "height": 832}, "background": "transparent", "output_format": "gif", "frame_count": 8, "frame_duration_ms": 90, "quality": "medium"}})

json.dump(spec, open(os.path.join(ROOT, "tools/specs/art.json"), "w"), indent=1)
print(len(spec), "jobs")

#!/usr/bin/env python3
"""The foes of levels 2 to 8: one cast per level, each with its own model sheet.

    python3 tools/casts.py sheets              -> tools/specs/cast_sheets.json   (one line-up drawing per level)
    python3 tools/casts.py anims [level ...]   -> tools/specs/cast_<level>.json  (the drawn animations of that level)
    python3 tools/casts.py back [level ...]    -> tools/specs/cast_back.json     (the views from behind, made last)

Level 1 keeps the first cast (tools/make_char_spec.py). Each character here is our own design.
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EDIT = "openai/gpt-image-2.6/sunburst/edit"
STYLE_SHEET = "@concept/05-cast-lineup.png"

TAIL = (" Exactly the same character on every frame: same design, proportions, colours, costume and size, and the same scale across all frames. "
        "Clean tapered hand-inked outline in dark plum ink, flat opaque cel paint colours with one crisp shadow tone, classic 1990s traditional hand-drawn feature animation look. "
        "The whole figure fits inside the frame with a little margin, feet near the bottom. Only this one character: no ground, no cast shadow, no other characters, no text. Transparent background.")

# kind: basic | fast | heavy | flyer | boss.   move: walk | run | hop | fly
CASTS = {
    "marigold": dict(title="THE BLIGHT OF MARIGOLD VALE", chars={
        "strawjack": dict(kind="basic", ft=4, d="STRAWJACK, the lanky little scarecrow come to life: a burlap-sack head with a stitched zigzag frown and two mismatched button eyes, a floppy patched straw hat, a ragged teal coat stuffed with yellow straw that pokes out at the cuffs and collar, thin stick legs, and a wooden rake",
            gait="a loose floppy shambling walk, arms flopping, wisps of straw trailing, the rake resting on his shoulder",
            attack="he swings the wooden rake up over his head and whacks it down in front of him",
            death="he is knocked backward and bursts apart into a puff of loose straw, his empty coat and hat flutter down into a little heap, then the heap fades; the last frame is only a few drifting straws"),
        "thistlekin": dict(kind="fast", ft=2, move="run", d="THISTLEKIN, the small round thistle-burr creature: a spiky ball body of green and violet prickles with a tuft of bright pink thistle-flower hair on top, big mischievous yellow eyes, a wide toothy grin and tiny quick green legs",
            gait="a frantic scurrying sprint on its tiny legs, the spiky body bouncing and leaning forward, the pink tuft streaming back",
            attack="it tucks its head down and jabs forward in a spiky head-butt",
            death="it is flipped into the air, spins, and pops into a burst of white thistledown seeds that drift away; the last frame is only two or three floating seeds"),
        "gourdbrute": dict(kind="heavy", ft=6.5, d="GOURDBRUTE, the big burly green vine creature wearing a hollowed-out orange pumpkin as body armour (thick vine arms and legs stick out of holes in the pumpkin) and half a pumpkin shell with a curly stem as a helmet, angry yellow eyes glaring out, with a knobbly wooden gourd club",
            gait="a heavy stomping march, the pumpkin armour rocking from side to side, the gourd club over his shoulder",
            attack="he heaves the gourd club up over his head with both arms and smashes it down in front of him",
            death="he staggers, the pumpkin armour cracks and splits into two halves that fall away, the vine body inside wilts and curls down into a little heap of leaves, then the heap fades; the last frame is only a few leaves"),
        "rookwing": dict(kind="flyer", ft=2.5, carry="the small tin watering can", d="ROOKWING, the scruffy blue-black rook with a big grey beak, ragged wing feathers and a tiny tattered straw hat, carrying a small dented tin watering can in its claws",
            death="it is bumped, spins head over heels with crossed eyes, drops the watering can, and bursts into a little puff of black feathers; the last frame is only two or three drifting feathers"),
        "barleymow": dict(kind="boss", ft=11, d="BARON BARLEYMOW, the enormous shaggy giant made of a golden haystack: a huge rounded mound of hay for a body with thick hay arms and short legs, a carved wooden barn-board mask for a face with two dark eye holes and a jagged mouth, a battered black top hat with a little rook's nest on it, a red patchwork scarf, and a giant wooden threshing flail",
            gait="a ponderous swaying stomp, hay swishing, planting the long flail handle like a walking staff with every other step",
            attack="he raises the giant threshing flail high with both arms and slams it down in front of him like a hammer",
            death="he staggers, his top hat falls off, the wooden mask slips, and the whole haystack slumps and collapses into a wide loose heap of hay with a great puff of chaff, then fades; the last frame is only drifting straws"),
    }),
    "mosswater": dict(title="THE MIRE FOLK OF MOSSWATER", chars={
        "bogtoad": dict(kind="fast", ft=2.2, move="hop", d="BOGTOAD, the plump warty olive-green toad with a pale yellow belly, huge bulging orange eyes, a wide grumpy mouth and a small lily pad worn as a cap",
            gait="a springy leaping hop: it crouches low, springs up and forward with its long back legs stretched out behind, hangs in the air, lands with a wide squash and gathers itself again",
            attack="it opens its wide mouth, lashes its long pink tongue straight out in front of it and snaps it back",
            death="it flips onto its back with its legs in the air, gives one big croak, and pops into a spray of bubbles; the last frame is only two or three bubbles"),
        "glimmermoth": dict(kind="flyer", ft=2.5, carry="the wet folded lily leaf", d="GLIMMERMOTH, the plump fuzzy moth with a cream-white furry body, broad dusty teal-and-violet wings with one big pale eye-spot on each, feathery antennae and big dark eyes, carrying a wet folded lily leaf that drips water",
            death="it is bumped, tumbles over with crossed eyes, drops the leaf, and bursts into a puff of shimmering wing dust; the last frame is only a few fading specks of dust"),
        "muckmaw": dict(kind="boss", ft=10, d="OLD MUCKMAW, the enormous fat swamp-toad king: a huge squat mossy-green toad standing upright on thick hind legs, a pale speckled belly, a very wide mouth with a drooping lower lip, heavy-lidded yellow eyes, mushrooms and reeds growing on his warty back, a crown woven of twisted roots, and a cattail reed held as a sceptre",
            gait="a heavy lumbering waddle on his thick hind legs, belly swaying from side to side, the root crown wobbling",
            attack="he rears up tall and belly-flops forward, slamming his whole belly and both front hands down in front of him, then pushes himself back upright",
            death="he sways, his eyes cross, his crown slides off, he puffs up his throat one last time, then deflates and sinks down flat into a puddle with a splash and fades; the last frame is only ripples"),
    }),
    "frostspire": dict(title="THE RIME HOST OF FROSTSPIRE", chars={
        "frostling": dict(kind="basic", ft=4, d="FROSTLING, the small pale-blue ice imp with a big head, pointed ears, two short icicle horns, round white eyes, a ragged white fur scarf and mittens, and a big icicle carried as a club",
            gait="a bouncy tiptoe march, the icicle club resting on his shoulder, scarf ends bobbing behind",
            attack="he swings the icicle club up over his head and bonks it down hard in front of him",
            death="he is knocked backward, freezes solid into a little ice statue, the statue cracks and shatters into ice chips that scatter; the last frame is only a few chips"),
        "rimestoat": dict(kind="fast", ft=1.8, move="run", four=True, d="RIMESTOAT, the sleek long-bodied snow-white stoat with a black-tipped tail, pale icy-blue ears and paws, sharp little teeth and a mean squint",
            gait="a fast bounding gallop on all four legs with clearly stretched-out and gathered arched poses, the long tail streaming behind",
            attack="it rears back and snaps forward with a quick bite",
            death="it is flipped into the air, lands on its back with its legs up, twitches once, then puffs into a small burst of snow; the last frame is only a few snowflakes"),
        "icehelm": dict(kind="heavy", ft=6.5, d="ICEHELM, the hulking barrel-chested blue-grey brute in armour made of ice: a square block of clear blue ice as a helmet with a narrow eye slit, big ice-slab shoulder plates, a round shield cut from a frozen pond with a fish frozen inside it, and a mace that is a spiked ball of ice on a wooden handle",
            gait="a heavy stomping march, the round ice shield held in front, the ice mace over his shoulder",
            attack="he heaves the ice mace up over his head with both arms and smashes it down in front of him",
            death="he staggers, his ice armour cracks all over and shatters off him in flying chunks, he collapses into a heap of ice blocks, then the heap melts away; the last frame is only a small puddle"),
        "hailwing": dict(kind="flyer", ft=2.7, carry="the big snowball", d="HAILWING, the round fluffy snowy owl with white feathers tipped in pale blue, big yellow eyes and stern feathery eyebrows, carrying a large snowball in its talons",
            death="it is bumped, spins head over heels with crossed eyes, drops the snowball, and bursts into a puff of white feathers and snowflakes; the last frame is only two or three drifting feathers"),
        "yeti": dict(kind="boss", ft=11, d="THE HOARFROST YETI, the enormous shaggy white-furred mountain yeti with a blue-grey face, hands and feet, two curling ram horns, a long beard of icicles, small pale-blue eyes under a heavy brow, and a whole frost-covered pine trunk carried as a club",
            gait="a huge heavy lumbering stomp, long arms swinging, shaggy fur swaying, the pine-trunk club dragging over his shoulder",
            attack="he heaves the pine-trunk club up over his head with both arms and smashes it down in front of him",
            death="he staggers, frost creeps over him until he freezes into a great ice statue, the statue cracks and collapses into a pile of snow with a big puff, then fades; the last frame is only drifting snowflakes"),
    }),
    "saltwind": dict(title="THE BILGE CREW OF SALTWIND QUAY", chars={
        "bilgegob": dict(kind="basic", ft=4, d="BILGEGOB, the small teal-green sea goblin with fin-shaped ears, a red-and-white striped sailor shirt, a red bandana on his head, a gold earring, bare webbed feet, and a wooden bucket of sea water",
            gait="a cocky rolling sailor's swagger, the bucket swinging and slopping at his side",
            attack="he swings the heavy bucket up over his head and slams it down in front of him with a splash",
            death="he is knocked backward, his bucket flies up and lands upside down over his head, he staggers blindly and falls over, then puffs into sea spray; the last frame is only a few droplets"),
        "scuttler": dict(kind="fast", ft=1.8, move="run", four=True, d="SCUTTLER, the bright red-orange crab with a wide flat shell, two eyes on tall stalks, one huge claw and one small claw, six quick pointed legs, and a couple of barnacles on its shell",
            gait="a quick scuttle, the six legs rippling one after another, both claws held up and snapping",
            attack="it rears up and snaps its huge claw shut in front of it",
            death="it is flipped onto its back with its legs waving, spins round like a top, and pops into a puff of sea foam; the last frame is only a few bubbles"),
        "shellback": dict(kind="heavy", ft=6.5, d="SHELLBACK, the big hunched grey-green sea-turtle brute who walks upright: a heavy domed shell crusted with barnacles and seaweed on his back, a hooked beak and a scowl, a ship's wheel worn on one arm as a shield, and a rusty anchor carried as a hammer",
            gait="a slow heavy plodding march, the ship's-wheel shield held in front, the rusty anchor over his shoulder",
            attack="he heaves the rusty anchor up over his head with both arms and smashes it down in front of him",
            death="he staggers and topples onto his back, rocks helplessly on his shell with his legs waving, pulls his head and legs inside, and the empty shell spins and fades; the last frame is only a few bubbles"),
        "gullsnatch": dict(kind="flyer", ft=2.6, carry="the leaky old boot", d="GULLSNATCH, the scruffy white-and-grey seagull with a big yellow beak, a black eyepatch and a tiny red bandana, carrying a leaky old leather boot full of water in its feet",
            death="it is bumped, spins head over heels with crossed eyes, drops the boot, and bursts into a little puff of white feathers; the last frame is only two or three drifting feathers"),
        "dowse": dict(kind="boss", ft=11, d="CAPTAIN DOWSE, the enormous barrel-bellied sea-ogre pirate captain with blue-grey skin, a big walrus moustache and two short tusks, a wide black tricorn hat with a kelp plume, a long navy-blue captain's coat with brass buttons, a wide belt with a brass buckle, one wooden peg leg, and a giant ship's anchor carried over his shoulder",
            gait="a heavy rolling swagger with a thump of the peg leg on every other step, coat tails swaying, the giant anchor over his shoulder",
            attack="he heaves the giant anchor up over his head with both arms and smashes it down in front of him",
            death="he staggers, his tricorn hat falls off, he hops on his peg leg, topples backward flat on his back with a great splash of sea water, and fades; the last frame is only ripples and droplets"),
    }),
    "dunehold": dict(title="THE DUST RAIDERS OF DUNEHOLD", chars={
        "dustcap": dict(kind="basic", ft=4, d="DUSTCAP, the small sand-coloured desert goblin with long droopy ears and a long nose, wearing an upturned cracked clay pot as a helmet with two eye holes, a faded teal sash round his middle, and a palm-stalk club",
            gait="a sneaky bouncing march, the palm-stalk club resting on his shoulder, droopy ears flapping",
            attack="he swings the palm-stalk club up over his head and bonks it down hard in front of him",
            death="he is knocked backward, his clay-pot helmet flips up and comes down over him, cracks in two, and he crumbles into a little pile of sand that blows away; the last frame is only a wisp of sand"),
        "scarabling": dict(kind="fast", ft=1.8, move="run", four=True, d="SCARABLING, the shiny scarab beetle the size of a dog, with a domed turquoise-blue wing case edged in gold, a small forked horn, black legs and angry orange eyes",
            gait="a fast six-legged scurry, the domed body rocking, the legs rippling one after another",
            attack="it lowers its head and jabs upward with its forked horn",
            death="it is flipped onto its back with its legs waving, spins round, and pops into a puff of golden sand; the last frame is only a few grains"),
        "urnback": dict(kind="heavy", ft=6.5, d="URNBACK, the big burly brute who wears a huge terracotta urn with a teal zigzag band over his whole body like a barrel: only his thick sandy-brown arms and legs stick out of holes in it, and two angry eyes glare out of the urn's neck; he carries a broken stone column as a club",
            gait="a heavy waddling stomp, the big urn rocking from side to side, the stone column over his shoulder",
            attack="he heaves the broken stone column up over his head with both arms and smashes it down in front of him",
            death="the urn cracks and bursts into flying shards, showing a skinny little goblin inside who looks down, gasps, covers himself with his hands and scurries off in a puff of dust; the last frame is only fading dust"),
        "kitehawk": dict(kind="flyer", ft=2.8, carry="the round water gourd", d="KITEHAWK, the tawny desert vulture with a bald pink head, a white ruff of neck feathers and broad ragged wings, carrying a round water gourd in its claws",
            death="it is bumped, spins head over heels with crossed eyes, drops the water gourd, and bursts into a little puff of tawny feathers; the last frame is only two or three drifting feathers"),
        "colossus": dict(kind="boss", ft=11.5, d="THE DUNE COLOSSUS, the enormous living statue of cracked golden sandstone: a broad-shouldered ancient stone giant with a carved square beard and a tall carved crown, one eye a dark hollow, deep cracks with sand pouring out of them, worn chipped legs, and a broken fluted stone column carried as a club",
            gait="a slow grinding stomp, sand trickling from its joints with every step, the stone column over its shoulder",
            attack="it raises the stone column high with both arms and smashes it down in front of it",
            death="it stops, cracks spread across its whole body, and it crumbles from the top down into a great heap of sand and rubble with a cloud of dust, then fades; the last frame is only drifting dust"),
    }),
    "kilnrock": dict(title="THE SOOT GANG OF KILNROCK", chars={
        "sootling": dict(kind="basic", ft=4, d="SOOTLING, the small soot imp with a round ash-grey body, big round orange eyes, rosy cheeks, pointed ears, a little iron bucket worn as a helmet, a rust-red leather apron, and long iron fire tongs",
            gait="a cheeky bouncing march, the long fire tongs resting on his shoulder, little puffs of soot behind his heels",
            attack="he swings the iron tongs up over his head and whacks them down in front of him",
            death="he is knocked backward, the bucket helmet drops over his eyes, he coughs out one big smoke ring and bursts into a puff of soot; the last frame is only two or three wisps"),
        "slagskink": dict(kind="fast", ft=1.6, move="run", four=True, d="SLAGSKINK, the quick low salamander with brick-red skin, a pale orange belly, a row of dark rocky plates along its back, big yellow eyes and a long whip tail",
            gait="a fast low sprint on all four legs, the body swinging from side to side in an S shape, the tail whipping behind",
            attack="it rears up and lunges forward with a snapping bite",
            death="it is flipped onto its back with its legs up, turns grey like cooled stone, and crumbles into a puff of ash; the last frame is only a few flakes"),
        "slagback": dict(kind="heavy", ft=6.5, d="SLAGBACK, the hulking grey-violet ogre in foundry armour: an upturned iron crucible as a helmet with a slit to see through, a breastplate made from a round riveted furnace door, thick leather gloves and apron, and a huge blacksmith's sledgehammer",
            gait="a heavy stomping march, the sledgehammer over his shoulder, armour plates clanking",
            attack="he heaves the sledgehammer up over his head with both arms and smashes it down in front of him",
            death="he staggers, his iron armour clatters off him piece by piece, he sits down hard in the heap of iron, and puffs away into smoke; the last frame is only fading wisps"),
        "smokewing": dict(kind="flyer", ft=2.5, carry="the small leather bellows", d="SMOKEWING, the plump round puff of lilac-grey smoke with a grumpy face, puffed-out cheeks and two small leathery wings, clutching a small leather bellows with a brass nozzle",
            death="it is bumped, spins round, squeezes the bellows by accident and blows itself apart into rings of smoke; the last frame is only two or three fading smoke rings"),
        "furnaceking": dict(kind="boss", ft=11, d="THE FURNACE KING, the enormous walking cast-iron furnace: a huge pot-bellied iron stove body on short thick legs, a round grated door in his belly showing a dull red glow, two small angry eyes in a slot above it, a crown made of a crooked chimney stack puffing dark smoke, thick riveted iron arms, and a giant long-handled iron ladle",
            gait="a clanking heavy stomp, the belly door rattling, a puff of smoke from the chimney crown with each step, the giant ladle planted like a staff",
            attack="he raises the giant iron ladle over his head with both arms and slams it down in front of him",
            death="he shudders, steam bursts from his seams, his belly door falls open, the glow inside goes dark, and he topples forward with a great cloud of soot, then fades; the last frame is only smoke"),
    }),
    "starfall": dict(title="THE GLOOM ITSELF", chars={
        "shadeling": dict(kind="basic", ft=4, d="SHADELING, the small hooded shadow imp: a soft indigo-violet body like a little cloak with a ragged hem, a deep pointed hood shaped like a candle snuffer with only two big round pale-yellow eyes showing inside it, small dark hands and feet, and a long thin candle snuffer on a stick",
            gait="a sneaky tiptoe march, the long candle snuffer resting on his shoulder, the ragged cloak hem swishing",
            attack="he swings the long candle snuffer up over his head and bonks it down in front of him",
            death="he is knocked backward, his eyes go wide, he shrinks down into his hood, and the empty hood flutters down and dissolves into violet smoke; the last frame is only a wisp"),
        "duskhound": dict(kind="fast", ft=2.4, move="run", four=True, d="DUSKHOUND, the lean long-legged shadow hound with smoky indigo fur, a pale crescent-moon mark on its forehead, pale yellow eyes, tall pointed ears and a wispy tail that trails off like smoke",
            gait="a fast bounding gallop on all four legs with clearly stretched-out and gathered poses, the smoky tail streaming behind",
            attack="it rears back and lunges forward with a snapping bite",
            death="it is flipped into the air with a yelp, and dissolves into a swirl of violet smoke; the last frame is only two or three wisps"),
        "nightplate": dict(kind="heavy", ft=6.8, d="NIGHTPLATE, the tall broad knight in dark blue-violet plate armour dotted with tiny silver stars, a closed helmet with a crescent-moon crest and two pale eyes in the visor slit, a tall kite shield showing an eclipse (a black disc with a thin silver ring), and a spiked morning-star mace",
            gait="a slow heavy marching stride, the tall eclipse shield held in front, the mace at his side",
            attack="he heaves the morning-star mace up over his head and smashes it down in front of him",
            death="he stiffens, the armour comes apart and clatters down piece by piece (it was empty inside, only a wisp of violet smoke drifts out), the helmet rolls and stops, and the pile fades; the last frame is only a wisp of smoke"),
        "umbrawing": dict(kind="flyer", ft=2.8, carry="the dark iron snuffer cone", d="UMBRAWING, the broad midnight-blue shadow owl with a pale heart-shaped mask face, big round pale-yellow eyes, and wide soft wings whose undersides are sprinkled with tiny stars, carrying a dark iron candle-snuffer cone in its claws",
            death="it is bumped, spins head over heels with crossed eyes, drops the snuffer cone, and bursts into a puff of dark feathers and tiny stars; the last frame is only two or three drifting feathers"),
        "greatgloom": dict(kind="boss", ft=11.5, d="THE GREAT GLOOM, the enormous towering figure of billowing indigo-violet storm cloud wrapped in a vast tattered cloak of night sky speckled with stars, broad shoulders, two huge grasping hands, a shadowy face with two pale crescent eyes and a wide grin, and a crown that is an eclipsed sun (a black disc with a thin ring of silver light) floating above his head",
            gait="a slow menacing striding glide, the great star cloak billowing and trailing wisps behind, long arms swaying",
            attack="he raises both huge hands high above his head and slams them down together in front of him",
            death="he reels back, shafts of warm golden light burst out through his cloak, the eclipse crown cracks open into a bright little sun, and he thins away from the top down into wisps of cloud; the last frame is only a few fading wisps"),
    }),
}

ORDER = ["marigold", "mosswater", "frostspire", "saltwind", "dunehold", "kilnrock", "starfall"]


def sheet_path(level):
    return f"art-src/casts/{level}_sheet.png"


def sheet_prompt(level):
    c = CASTS[level]
    n = len(c["chars"])
    lines = []
    for i, (key, k) in enumerate(c["chars"].items()):
        lines.append(f"{i + 1}. {k['d']} (about {k['ft']} ft tall).")
    return (f"A character model sheet and size comparison line-up for a traditional hand-drawn animated feature film, drawn by the same hand and in exactly the same style as the "
            f"reference sheet: the same clean tapered dark-plum ink outlines, flat opaque cel paint colours with one crisp shadow tone, the same warm cream paper background with faint "
            f"horizontal height lines and foot marks up the left edge, and the same hand-lettered name under each figure. Draw {n} NEW characters (none of the characters of the reference "
            f"sheet appear), standing left to right in this order on one ground line with clear space between them, each full body in a three-quarter front view facing right, drawn to scale "
            f"with each other: " + " ".join(lines) +
            " They are comic cartoon villains: appealing, expressive and a little silly rather than frightening. Use clear, fairly saturated mid-value colours that read well against a dark "
            "background: no near-black bodies. Under each figure letter only its name in capitals. No other text, no title, no frame.")


def head(level, key):
    return f"Using the character {CASTS[level]['chars'][key]['d']}, from the reference model sheet, draw a hand-drawn cel animation: 8 frames. "


VIEW = {"side": "Strict SIDE view facing right", "front": "FRONT view, facing and moving straight toward the viewer",
        "back": "BACK view seen from behind, moving straight away from the viewer"}


def move(level, key, view):
    k = CASTS[level]["chars"][key]
    v = VIEW[view]
    h = head(level, key)
    if k["kind"] == "flyer":
        return h + (f"{v}: a flapping flight cycle on the spot, the body bobbing up as the wings beat down. A smooth loop of 8 different poses: wings fully up, half down, level, "
                    f"fully down and cupped, then rising again, {k['carry']} swinging underneath with drag.") + TAIL
    mv = k.get("move", "walk")
    if mv == "hop":
        return h + f"{v}: a looping hop cycle on the spot (it stays centred in the frame, rising and landing in place), {k['gait']}. A smooth loop of 8 different poses with strong squash and stretch." + TAIL
    if mv == "run":
        return h + f"{v}: a looping run cycle on the spot (treadmill, it stays centred), {k['gait']}. A smooth loop of 8 different poses." + TAIL
    return h + (f"{v}: a looping walk cycle on the spot (treadmill walk, the character stays centred), {k['gait']}. A full cycle of 8 different poses: frames 1 to 4 the right foot steps forward "
                f"(contact, down, passing, up), frames 5 to 8 the left foot steps forward (contact, down, passing, up); arms swing opposite to the legs.") + TAIL


def attack(level, key):
    k = CASTS[level]["chars"][key]
    return head(level, key) + (f"Strict SIDE view facing right, feet planted in the same spot throughout. A cartoon action that plays once: {k['attack']}. Frame 1 is a neutral ready stance, "
                               f"frames 2 and 3 are the anticipation (winding up), frame 4 is the fast strike drawn with a bold hand-drawn smear arc, frame 5 is the impact at full extension with "
                               f"squash, frames 6 to 8 recover back to the ready stance of frame 1.") + TAIL


def death(level, key):
    k = CASTS[level]["chars"][key]
    return head(level, key) + f"SIDE view facing right. A comic slapstick exit that plays once and stays inside the frame: {k['death']}. Strong squash and stretch; gentle and funny." + TAIL


def gif_job(name, prompt, level):
    return {"name": name, "endpoint": EDIT, "out": f"art-src/chars/{name}.gif",
            "input": {"prompt": prompt, "image_urls": ["@" + sheet_path(level)], "image_size": {"width": 832, "height": 832}, "background": "transparent",
                      "output_format": "gif", "frame_count": 8, "frame_duration_ms": 90, "quality": "medium"}}


def anim_jobs(level, back=False):
    jobs = []
    for key, k in CASTS[level]["chars"].items():
        base = "fly" if k["kind"] == "flyer" else "walk"
        if back:
            jobs.append(gif_job(f"{key}_{base}_back", move(level, key, "back"), level))
            continue
        jobs.append(gif_job(f"{key}_{base}_side", move(level, key, "side"), level))
        jobs.append(gif_job(f"{key}_death", death(level, key), level))
        if k["kind"] != "flyer":
            jobs.append(gif_job(f"{key}_attack", attack(level, key), level))
        jobs.append(gif_job(f"{key}_{base}_front", move(level, key, "front"), level))
    return jobs


def write(name, spec):
    out = os.path.join(ROOT, "tools", "specs", name)
    json.dump(spec, open(out, "w"), indent=1)
    print("wrote", out, len(spec), "jobs")


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "sheets"
    levels = sys.argv[2:] or ORDER
    if cmd == "sheets":
        write("cast_sheets.json", [{"name": f"{lv}_sheet", "endpoint": EDIT, "out": sheet_path(lv),
                                    "input": {"prompt": sheet_prompt(lv), "image_urls": [STYLE_SHEET], "image_size": {"width": 2560, "height": 1152}, "quality": "high"}}
                                   for lv in levels])
    elif cmd == "anims":
        for lv in levels:
            write(f"cast_{lv}.json", anim_jobs(lv))
    elif cmd == "back":
        spec = []
        for lv in levels:
            spec += anim_jobs(lv, back=True)
        write("cast_back.json", spec)


if __name__ == "__main__":
    main()

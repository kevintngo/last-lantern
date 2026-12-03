#!/usr/bin/env python3
"""Write tools/specs/chars.json: one drawn 8-frame animation per (character, action)."""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

TAIL = (" Exactly the same character on every frame: same design, proportions, colours, costume and size, and the same scale across all frames. "
        "Clean tapered hand-inked outline in dark plum ink, flat opaque cel paint colours with one crisp shadow tone, classic 1990s traditional hand-drawn feature animation look. "
        "The whole figure fits inside the frame with a little margin, feet near the bottom. Only this one character: no ground, no cast shadow, no other characters, no text. Transparent background.")

CH = {
 "snuffer": dict(d="SNUFFER, the small sage-green goblin with huge ears, a brass candle-snuffer cone hat with a ring on top, a ragged brown tunic with a belt, and a wooden club",
   gait="a bouncy sneaky cartoon march, the club resting on his shoulder, ears and hat bobbing with follow-through",
   attack="he swings the wooden club up over his head and bonks it down hard in front of him",
   death="he is knocked backward off his feet, his brass cone hat flies up, tumbles and drops down over him so that only his feet stick out from under it, the hat wobbles, then everything puffs away into a small cloud of sooty smoke; the last frame is only two or three fading wisps"),
 "wickrat": dict(d="WICKRAT, the scruffy grey-brown giant rat with buck teeth, pink ears and a long singed tail",
   gait="a fast bounding scurry on all four legs with clearly stretched and gathered poses, the tail whipping behind", four=True,
   attack="it rears back and springs forward with a comic chomp",
   death="it is flipped into the air, lands on its back with its legs up, the legs twitch once, then it puffs away into a small cloud of dust; the last frame is only two or three fading wisps"),
 "dampling": dict(d="DAMPLING, the glossy blue water-blob creature with a grumpy face (only the large one, without its small twin)",
   gait="a jelly hop: it squashes flat and wide, stretches tall and leans forward, lifts off slightly, lands and wobbles, with strong squash and stretch", blob=True,
   attack="it rears up tall, forms a watery fist and slaps it down in front of it with a splash",
   death="it wobbles, swells up round with a worried face, and bursts into a crown-shaped splash of water droplets that fly outward, fall and vanish; the last frame is only a few tiny droplets"),
 "ironlid": dict(d="IRONLID, the big barrel-chested olive-green brute in mismatched cookware armour: a cauldron helmet, a colander shoulder guard, a large round pot-lid shield and a soup-ladle mace",
   gait="a heavy stomping march, the pot-lid shield held in front, the ladle mace over his shoulder, pots swinging and clanking",
   attack="he heaves the soup-ladle mace up over his head with both arms and smashes it down in front of him",
   death="he staggers, his cookware armour bursts off him in all directions (helmet, lids and pots flying), he collapses into a heap of pots with one lid spinning on its edge, then the heap puffs away into dust; the last frame is only fading wisps"),
 "hexer": dict(d="HEXER, the tall thin hunched goblin spell-mutterer in a ragged purple hooded robe and pointed hat, with a long crooked nose and a crooked staff topped by a snuffed candle trailing a curl of smoke",
   gait="a hunched gliding shuffle, leaning on the crooked staff with each step, the ragged robe trailing behind",
   attack="she raises the crooked staff high with both hands, the snuffed candle flares with a burst of sickly green-violet smoke rings, then she lowers it again",
   death="she gasps and throws up her arms, her body vanishes in a twist of violet smoke so that the empty robe and hat crumple down into a small pile, the staff clatters down, then the pile fades away; the last frame is only a wisp of smoke"),
 "boss": dict(d="THE GRAND SNUFFER, the enormous pot-bellied grey ogre boss with a little crown of melted candle stubs, a ragged crimson fur-trimmed cape, a wide belt with a brass bell buckle, and a giant brass candle snuffer on a long pole",
   gait="a ponderous swaggering stomp, belly bouncing, cape swaying, planting the long snuffer pole like a walking staff with every other step",
   attack="he lifts the giant candle snuffer pole high with both hands and slams the brass snuffer cone down in front of him like a hammer",
   death="he staggers, the candles on his crown go out with little puffs, his eyes roll, he drops the pole and topples forward flat onto his face with a great cloud of dust, then fades into the dust; the last frame is only fading wisps"),
 "gloombat": dict(d="GLOOMBAT, the round fuzzy purple bat with huge pink-lined ears and big eyes, carrying a tiny wooden water bucket in its feet",
   fly=True,
   death="it is bumped, spins head over heels with crossed eyes, drops the bucket, and puffs away into a little burst of purple fluff; the last frame is only two or three drifting tufts"),
 "wickguard": dict(d="WICKGUARD, the stout cheerful ginger-bearded footman in a round kettle helmet with a little lit lantern on top, a mustard-yellow tunic with a leather belt, a round shield with a flame emblem and a short broad sword",
   gait="a jolly determined march, round shield held in front, short sword at his side, the little lantern on his helmet bobbing",
   attack="he steps in and swings the short broad sword in a wide horizontal slash, the shield held back for balance",
   death="he is knocked backward, sits down hard with little stars circling his head, the lantern on his helmet goes out with a puff, he flops onto his back and fades away; the last frame is only a wisp of smoke"),
 "lamplighter": dict(d="LAMPLIGHTER, the brave young villager with tousled brown hair, a white shirt with rolled sleeves, a brown vest and trousers, holding a pitchfork and a small hand lantern",
   gait="a brisk plucky march, pitchfork held upright in one hand, the lit hand lantern swinging in the other",
   attack="he grips the pitchfork with both hands and thrusts it sharply forward, the lantern hooked on his belt",
   death="he is knocked backward, sits down hard with little stars circling his head, his lantern goes out with a puff, he flops onto his back and fades away; the last frame is only a wisp of smoke"),
 "archer": dict(d="KINDLE ARCHER, the plucky young archer with auburn hair in a russet hooded cloak, with a longbow and a quiver of arrows"),
}

def head(c):
    return f"Using the character {CH[c]['d']}, from the reference model sheet, draw a hand-drawn cel animation: 8 frames. "

def walk(c, view):
    k = CH[c]
    v = {"side": "Strict SIDE view facing right", "front": "FRONT view, facing and moving straight toward the viewer", "back": "BACK view seen from behind, moving straight away from the viewer"}[view]
    if k.get("fly"):
        return head(c) + f"{v}: a flapping flight cycle on the spot, the body bobbing up as the wings beat down. A smooth loop of 8 different poses: wings fully up, half down, level, fully down and cupped, then rising again, the little bucket swinging underneath with drag." + TAIL
    if k.get("blob"):
        return head(c) + f"{v}: a looping move cycle on the spot (it stays centred), {k['gait']}. A smooth loop of 8 different poses." + TAIL
    if k.get("four"):
        return head(c) + f"{v}: a looping run cycle on the spot (treadmill, it stays centred), {k['gait']}. A smooth loop of 8 different poses." + TAIL
    return head(c) + f"{v}: a looping walk cycle on the spot (treadmill walk, the character stays centred), {k['gait']}. A full cycle of 8 different poses: frames 1 to 4 the right foot steps forward (contact, down, passing, up), frames 5 to 8 the left foot steps forward (contact, down, passing, up); arms swing opposite to the legs." + TAIL

def attack(c):
    k = CH[c]
    return head(c) + f"Strict SIDE view facing right, feet planted in the same spot throughout. A cartoon action that plays once: {k['attack']}. Frame 1 is a neutral ready stance, frames 2 and 3 are the anticipation (winding up), frame 4 is the fast swing drawn with a bold hand-drawn smear arc, frame 5 is the impact at full extension with squash, frames 6 to 8 recover back to the ready stance of frame 1." + TAIL

def death(c):
    k = CH[c]
    return head(c) + f"SIDE view facing right. A comic slapstick exit that plays once and stays inside the frame: {k['death']}. Strong squash and stretch; gentle and funny." + TAIL

def shoot():
    return head("archer") + ("Strict SIDE view facing right, feet planted. She looses a glowing arrow slightly downward (about 20 degrees below level), playing once: frame 1 ready stance with an arrow nocked, its tip glowing warm orange; frames 2 and 3 she raises and draws the longbow; frame 4 full draw, held; frame 5 the release, the bowstring snapped forward and the arrow already gone with a short hand-drawn smear; frames 6 to 8 follow-through, then she pulls a new arrow from the quiver and returns to the ready stance of frame 1.") + TAIL

SHEET = "@concept/05-cast-lineup.png"


def main():
    spec = []

    def add(name, prompt, refs):
        out = f"art-src/chars/{name}.gif"
        spec.append({"name": name, "endpoint": "openai/gpt-image-2.6/sunburst/edit", "out": out,
                     "input": {"prompt": prompt, "image_urls": refs, "image_size": {"width": 832, "height": 832}, "background": "transparent",
                               "output_format": "gif", "frame_count": 8, "frame_duration_ms": 90, "quality": "medium"}})

    for c, k in CH.items():
        refs = [SHEET] if c != "snuffer" else ["@art-src/chars/snuffer_ref.png", SHEET]
        if c == "archer":
            add("archer_shoot", shoot(), refs)
            continue
        for v in ("side", "front", "back"):
            add(f"{c}_{'fly' if k.get('fly') else 'walk'}_{v}", walk(c, v), refs)
        if not k.get("fly"):
            add(f"{c}_attack", attack(c), refs)
        add(f"{c}_death", death(c), refs)
    json.dump(spec, open(os.path.join(ROOT, "tools/specs/chars.json"), "w"), indent=1)
    print(len(spec), "jobs")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""The acting: drawn reactions and expressions for every character, plus a close-up portrait of each foe.

    python3 tools/make_react_spec.py refs        -> art-src/chars/refs/<char>_stance.png (each character's ready stance)
    python3 tools/make_react_spec.py [only ...]  -> tools/specs/react.json

Every animation starts on the character's neutral ready stance (frame 1 of its attack, or its flight pose), which is
also handed to the model as a second reference, so the new drawings match the ones already in the game.

    hit      every foe that is not a boss, and both soldiers: a flinch when struck hard
    ready    every foe that fights on foot: the stance it holds between swings
    roar     bosses: the entrance
    hurt     bosses: the stagger at half health
    gloat    bosses: reaching the lantern
    summon   bosses that bring out helpers
    rage     foes that lose their temper when badly hurt
    heal     the hexer
    cheer    the soldiers, when a wave is beaten
    portrait every foe: a close-up used by the interface
"""
import json
import os
import sys

from PIL import Image, ImageSequence

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import casts  # noqa: E402
import make_char_spec as first  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EDIT = "openai/gpt-image-2.6/sunburst/edit"
REFS = "art-src/chars/refs"

STYLE = ("Clean tapered hand-inked outline in dark plum ink, flat opaque cel paint colours with one crisp shadow tone, "
         "classic 1990s traditional hand-drawn feature animation look.")
TAIL = (" Exactly the same character on every frame: same design, proportions, colours, costume and size, and the same scale across all frames. " + STYLE +
        " The whole figure fits inside the frame with a little margin, feet near the bottom. Only this one character: no ground, no cast shadow, no other characters, "
        "no text, no speech bubbles, no sound-effect lettering, no glow or ring effects. Transparent background.")

# ------------------------------------------------------------------------------------------------ the cast
# name -> dict(d=description, sheet=model sheet, kind=basic|fast|heavy|flyer|boss|soldier, body=biped|four|blob|toad|flyer,
#              he=pronoun, carry=what a flyer holds)
PRON = {"hexer": "she"}
IT = {"wickrat", "dampling", "gloombat", "thistlekin", "rookwing", "bogtoad", "glimmermoth", "rimestoat", "hailwing", "scuttler",
      "gullsnatch", "scarabling", "kitehawk", "colossus", "slagskink", "smokewing", "duskhound", "umbrawing"}
FOUR = {"wickrat", "thistlekin", "rimestoat", "scuttler", "scarabling", "slagskink", "duskhound"}


def cast():
    out = {}
    sheet0 = "@concept/05-cast-lineup.png"
    kinds0 = {"snuffer": "basic", "wickrat": "fast", "dampling": "heavy", "ironlid": "heavy", "hexer": "basic", "boss": "boss",
              "gloombat": "flyer", "wickguard": "soldier", "lamplighter": "soldier"}
    for c, k in first.CH.items():
        if c == "archer":
            continue
        out[c] = dict(d=k["d"], sheet=sheet0, kind=kinds0[c], carry="the tiny wooden water bucket" if c == "gloombat" else None)
    for lv in casts.ORDER:
        for c, k in casts.CASTS[lv]["chars"].items():
            out[c] = dict(d=k["d"], sheet="@" + casts.sheet_path(lv), kind=k["kind"], carry=k.get("carry"))
    for c, k in out.items():
        k["he"] = PRON.get(c, "it" if c in IT else "he")
        k["body"] = ("flyer" if k["kind"] == "flyer" else "four" if c in FOUR else "blob" if c == "dampling" else
                     "toad" if c in ("bogtoad",) else "biped")
    return out


CAST = cast()


def pro(c):
    he = CAST[c]["he"]
    return {"he": he, "He": he.capitalize(), "his": {"he": "his", "she": "her", "it": "its"}[he],
            "him": {"he": "him", "she": "her", "it": "it"}[he], "himself": {"he": "himself", "she": "herself", "it": "itself"}[he]}


def stance_src(c):
    f = f"art-src/chars/{c}_attack.gif"
    if not os.path.exists(os.path.join(ROOT, f)):
        f = f"art-src/chars/{c}_fly_side.gif"
    return f


def make_refs():
    os.makedirs(os.path.join(ROOT, REFS), exist_ok=True)
    tiles = []
    for c in CAST:
        im = Image.open(os.path.join(ROOT, stance_src(c)))
        f0 = next(ImageSequence.Iterator(im)).convert("RGBA")
        f0.save(os.path.join(ROOT, REFS, f"{c}_stance.png"))
        t = Image.new("RGBA", f0.size, (235, 228, 210, 255))
        t.alpha_composite(f0)
        tiles.append(t.resize((208, 208)))
    cols = 9
    rows = (len(tiles) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * 208, rows * 208), (255, 255, 255))
    for i, t in enumerate(tiles):
        sheet.paste(t.convert("RGB"), ((i % cols) * 208, (i // cols) * 208))
    sheet.save(os.path.join(ROOT, REFS, "_contact.png"))
    print(len(tiles), "stances ->", REFS)


# ------------------------------------------------------------------------------------------------ prompts
# how a character carries its weapon, where its first drawings held it some other way
HOLD = {
    "snuffer": "He carries the wooden club in one hand, resting back over his shoulder like a lumberjack's axe, the other hand free; he never holds it upright "
               "in front of him with both hands like a baseball bat.",
}


def head(c):
    return (f"Using the character {CAST[c]['d']}, from the reference model sheet, draw a hand-drawn cel animation: 8 frames. "
            "The second reference image shows exactly how this character looks in the film, in its neutral ready stance and at its true size: "
            "frame 1 must match that drawing, and every frame keeps that exact design and scale. " + (HOLD[c] + " " if c in HOLD else ""))


def stance(c):
    """A new ready stance, drawn first, for a character whose weapon hold changes."""
    return (f"Using the character {CAST[c]['d']}, from the reference images, draw one full-body drawing of him standing in a relaxed, cocky ready stance: SIDE view "
            f"facing right (a slight three-quarter turn toward the viewer is fine), feet planted a little apart, a sneaky grin. {HOLD[c]} Exactly the same design, "
            f"proportions, colours and size as the second reference image. " + STYLE + " The whole figure fits inside the frame with a little margin, feet near "
            "the bottom. Only this one character: no ground, no cast shadow, no text. Transparent background.")


def attack(c):
    return head(c) + (SIDE + "A cartoon action that plays once: he lifts the club off his shoulder, swings it up over his head with both hands and bonks it down hard "
                             "in front of him. Frame 1 is the neutral ready stance with the club on his shoulder; frames 2 and 3 are the anticipation (winding up); frame "
                             "4 is the fast swing drawn with a bold hand-drawn smear arc; frame 5 is the impact at full extension with squash; frames 6 to 8 he swings "
                             "the club back up onto his shoulder and is back in the ready stance of frame 1.") + TAIL


SIDE = "Strict SIDE view facing right, feet planted in the same spot throughout. "


SOFT = {"wickrat"}
# and for these a bonk and then a splash of cold water were refused too: a gust of wind, with no blow in the wording at all
STARTLE = {"hexer", "scuttler"}
# what flies up on a body the four kinds below don't describe
# (for the hexer, "anything loose on her flying up" read wrongly to the checker: only her hat moves)
LOOSE = {"scuttler": "its eye stalks bending back and both claws flung up", "hexer": "her pointed hat popping up off her head"}


def hit(c):
    p = pro(c)
    k = CAST[c]
    if k["body"] == "flyer":
        return head(c) + (f"Strict SIDE view facing right, in flight. A quick comic hit reaction in mid-air that plays once: frame 1 is the neutral flying pose of the second "
                          f"reference; frame 2 it is struck hard: knocked backward with a strong squash, eyes squeezed shut, mouth wide open in a squawk, a few feathers or tufts "
                          f"flying off; frame 3 it tumbles backward, eyes spinning; frames 4 and 5 it flaps wildly to catch itself, dazed; frames 6 to 8 it rights itself with a "
                          f"cross scowl and is back in the flying pose of frame 1, still holding {k['carry']}.") + TAIL
    if k["kind"] == "soldier":
        guard = "takes a heavy blow on his round shield" if c == "wickguard" else "takes a heavy blow across the pitchfork shaft"
        return head(c) + (SIDE + f"A quick hit reaction that plays once: frame 1 is the neutral ready stance; frame 2 he {guard}: jolts back with a squash, wincing, teeth gritted; "
                                 "frame 3 he rocks back on his heels, eyes squeezed shut; frames 4 and 5 he steadies himself and shakes his head; frames 6 to 8 he plants his feet "
                                 "with a determined frown and is back in the ready stance of frame 1.") + TAIL
    loose = LOOSE.get(c) or {"biped": f"{p['his']} hat, ears and anything loose on {p['him']} flying up", "four": "ears flattened, tail bristling",
                             "blob": "its jelly body splatting flat", "toad": "its lily-pad cap flying up"}[k["body"]]
    if c in STARTLE:
        return head(c) + (SIDE + f"A quick comic startle that plays once, with a strong expression on the face: frame 1 is the neutral ready stance; frame 2 a sudden gust "
                                 f"of wind blows into {p['his']} face from the front: {p['his']} whole body leans backward with a strong squash, eyes squeezed shut, an "
                                 f"astonished face, {loose}; frame 3 the stretch, leaning far back, eyes popping wide; frames 4 and 5 {p['he']} wobbles, giddy, "
                                 f"with a goofy face; frames 6 to 8 {p['he']} shakes it off with an annoyed scowl and settles back into the ready stance of frame 1.") + TAIL
    # the content checker sometimes balks at "struck hard": these get a cartoon bonk instead
    blow = "gets a sudden cartoon bonk on the nose" if c in SOFT else "is struck hard"
    return head(c) + (SIDE + f"A quick comic hit reaction that plays once, with a strong expression on the face: frame 1 is the neutral ready stance; frame 2 {p['he']} {blow} "
                             f"from the front: {p['his']} whole body jolts backward with a strong squash, eyes squeezed shut, mouth wide open in a yelp, {loose}; frame 3 the "
                             f"stretch of the recoil, leaning far back, eyes popping wide; frames 4 and 5 {p['he']} wobbles, dazed, with a woozy face; frames 6 to 8 {p['he']} "
                             f"shakes it off with an annoyed scowl and settles back into the ready stance of frame 1.") + TAIL


READY = {
    "wickrat": "it crouches low and sways from side to side, ready to spring, buck teeth bared in a greedy grin, whiskers twitching, tail flicking",
    "thistlekin": "it bounces on its tiny legs, spikes bristling, with a manic toothy grin, eyes darting, the pink tuft bobbing",
    "rimestoat": "it crouches with its back arched, ready to pounce, teeth bared in a mean narrow-eyed snarl, the black-tipped tail lashing",
    "scuttler": "it shuffles a little from side to side, both claws raised and snapping, eye stalks leaning in with a cranky glare",
    "scarabling": "it rocks forward and back on its six legs, horn lowered, angry eyes narrowed, wing case rattling",
    "slagskink": "it crouches low and sways in an S, tongue flicking, eyes narrowed in a sly grin, the tail whipping",
    "duskhound": "it crouches with its head low and hackles raised, a hungry snarl, ears pinned back, the smoky tail lashing",
    "dampling": "it wobbles and jiggles in place with a grumpy pout, raising a watery fist and shaking it",
    "bogtoad": "it squats and puffs its throat in and out, bulging eyes narrowed in a grumpy glare, ready to leap",
}


def ready(c):
    p = pro(c)
    act = READY.get(c) or (f"{p['he']} bobs gently on bent knees, weapon (or fists) raised and ready, with a taunting sneer, narrowed eyes, a jeering grin and a "
                           f"little beckoning jerk of the head")
    return head(c) + (SIDE + f"A looping fighting stance while squaring up to an opponent just in front of {p['him']}: frame 1 is the neutral ready stance; frames 2 to 8 "
                             f"make a smooth loop that leads back into frame 1: {act}. Small movements only, so that it loops cleanly.") + TAIL


BOSS_ROAR = {
    "boss": "the candle stubs on his crown flare up", "barleymow": "his hay bristles out all over", "muckmaw": "his throat swells out like a balloon",
    "yeti": "he beats his chest with one fist", "dowse": "he brandishes the giant anchor", "colossus": "sand pours from its cracks",
    "furnaceking": "black smoke billows from his chimney crown", "greatgloom": "his star cloak billows out wide",
}


def roar(c):
    p = pro(c)
    return head(c) + (SIDE + f"A big entrance moment that plays once: frame 1 is the neutral ready stance; frames 2 and 3 {p['he']} draws {p['himself']} up to full height, chest "
                             f"swelling, weapon raised high; frames 4 to 6 {p['he']} throws {p['his']} head back and lets out a huge roar, mouth wide open, eyes blazing with "
                             f"menace, and {BOSS_ROAR[c]}; frames 7 and 8 {p['he']} lowers {p['his']} head with a slow wicked grin and settles back into the ready stance of "
                             f"frame 1.") + TAIL


def hurt(c):
    p = pro(c)
    return head(c) + (SIDE + f"A big pained stagger that plays once: frame 1 is the neutral ready stance; frame 2 {p['he']} is rocked by a huge blow: staggers back with a "
                             f"strong squash, eyes bulging, teeth gritted; frame 3 {p['he']} clutches {p['himself']}, wincing; frames 4 and 5 {p['he']} sways, dazed, eyes "
                             f"crossed; frames 6 and 7 {p['he']} shakes {p['his']} head and glares forward, furious; frame 8 is back in the ready stance of frame 1, "
                             f"scowling.") + TAIL


def gloat(c):
    p = pro(c)
    return head(c) + (SIDE + f"A triumphant gloat that plays once: frame 1 is the neutral ready stance; frames 2 and 3 {p['he']} leans forward with a wide wicked grin, rubbing "
                             f"{p['his']} hands together; frames 4 to 6 {p['he']} throws {p['his']} head back and laughs, shoulders shaking, eyes squeezed shut with glee; "
                             f"frames 7 and 8 {p['he']} rests on {p['his']} weapon with a smug, satisfied smirk.") + TAIL


SUMMON = {
    "barleymow": "he shakes his whole haystack body like a wet dog, so that bundles of loose straw burst off him and tumble down to the ground behind him, then he "
                 "settles with a self-satisfied grin",
    "dowse": "he cups one hand to his mouth and bellows an order back over his shoulder, then sweeps his arm forward, waving his crew on with a toothy grin",
    "furnaceking": "he doubles over and coughs hard, his round belly door bangs open and a big puff of soot and sparks bursts out onto the ground in front of him, "
                   "then he straightens up with a smug grin",
    "greatgloom": "he sweeps his vast star cloak wide open with both arms and a swirl of indigo shadow pours out from under it down to the ground, then he closes "
                  "the cloak with a wide grin",
}


def summon(c):
    return head(c) + (SIDE + f"An action that plays once: frame 1 is the neutral ready stance; frames 2 to 7: {SUMMON[c]}; frame 8 is back in the ready stance of "
                             f"frame 1.") + TAIL


RAGE = {
    "gourdbrute": "his yellow eyes flare, he stamps one foot, a jet of steam blows out of the stem of his pumpkin helmet, he snorts, lowers his head and paws the "
                  "ground like a bull about to charge",
    "urnback": "panic: his eyes go wide with fright, he jumps so that the urn rattles, he looks left and right with sweat drops flying off, and he hunches, ready "
               "to run for it",
    "slagback": "he sees red: his eyes flare red in the visor slit, he bellows, bangs the sledgehammer handle on the ground, and steam shoots up out of his "
                "crucible helmet",
    "furnaceking": "the glow in his belly door flares bright orange, flames lick out of his chimney crown, he clenches his iron fists and bellows with rage",
}


def rage(c):
    return head(c) + (SIDE + f"A comic reaction that plays once, with a strong expression on the face: frame 1 is the neutral ready stance; frames 2 to 7: {RAGE[c]}; "
                             f"frame 8 is back in the ready stance of frame 1, fired up.") + TAIL


def heal(c):
    return head(c) + (SIDE + "A spell that plays once: frame 1 is the neutral ready stance; frames 2 and 3 she raises the crooked staff high with both hands, muttering; "
                             "frames 4 to 6 the snuffed candle on top puffs out a soft curling swirl of green-violet smoke that loops around her; frames 7 and 8 she lowers "
                             "the staff again with a sly, satisfied smirk, back in the ready stance of frame 1.") + TAIL


CHEER = {
    "wickguard": "frames 2 to 4 he thrusts his short sword up high and hops with joy, a huge grin, eyes squeezed happily shut, the little lantern on his helmet "
                 "bobbing; frames 5 and 6 he lands and pumps his fist",
    "lamplighter": "frames 2 to 4 he raises the pitchfork high over his head and the hand lantern in the other hand and hops with joy, a huge grin, eyes "
                   "squeezed happily shut; frames 5 and 6 he lands and whoops",
}


def cheer(c):
    return head(c) + (SIDE + f"A joyful victory cheer that plays once: frame 1 is the neutral ready stance; {CHEER[c]}; frames 7 and 8 he settles back into the ready stance "
                             f"of frame 1 with a proud smile.") + TAIL


FACE = {
    "snuffer": "a sneaky, scheming grin with one eyebrow raised", "wickrat": "a greedy buck-toothed leer, whiskers twitching",
    "dampling": "a grumpy pout with puffed cheeks", "ironlid": "a grumpy jutting-jawed scowl under the cauldron helmet",
    "hexer": "a sly, knowing smirk with one eye narrowed", "boss": "a menacing smug grin under heavy-lidded eyes",
    "gloombat": "a wide-eyed mischievous grin, ears perked up",
    "strawjack": "a crooked stitched sneer, one button eye squinting", "thistlekin": "a manic toothy grin, eyes wide with mischief",
    "gourdbrute": "a furious glare with gritted teeth", "rookwing": "a sly beady-eyed smirk, beak tilted",
    "barleymow": "a looming sinister grin through the jagged mouth of his wooden mask",
    "bogtoad": "a sulky grumpy frown, bulging eyes half-lidded", "glimmermoth": "a dreamy sly little smile, antennae curling",
    "muckmaw": "a lazy, smug, heavy-lidded grin with a drooping lower lip",
    "frostling": "a cheeky impish grin, nose red with cold", "rimestoat": "a mean narrow-eyed squint, teeth bared",
    "icehelm": "a cold stern glare through the ice-block visor", "hailwing": "a stern disapproving scowl under feathery eyebrows",
    "yeti": "a fierce snarl under a heavy brow",
    "bilgegob": "a cocky gap-toothed grin and a wink", "scuttler": "a cranky glare on its eye stalks, one claw raised",
    "shellback": "a gruff hook-beaked scowl", "gullsnatch": "a greedy one-eyed squawking grin",
    "dowse": "a booming pirate grin under the walrus moustache",
    "dustcap": "a sneaky grin, eyes peering out of the clay pot", "scarabling": "an angry glare with its horn lowered",
    "urnback": "two angry eyes glaring out of the urn's neck", "kitehawk": "a hungry sidelong leer",
    "colossus": "a stony ancient frown, the hollow eye dark",
    "sootling": "a cheeky rosy-cheeked grin", "slagskink": "a quick sly grin with its tongue flicking",
    "slagback": "a brutish scowl through the crucible slit", "smokewing": "a grumpy cheek-puffed pout",
    "furnaceking": "a furious glare, smoke puffing from his chimney crown",
    "shadeling": "big pale eyes narrowed in a sly smile inside the hood", "duskhound": "a hungry snarl with ears pinned back",
    "nightplate": "two pale eyes glaring from the visor slit", "umbrawing": "a calm, eerie, wide-eyed stare",
    "greatgloom": "a wide sinister crescent grin",
}


def portrait(c):
    return (f"A close-up portrait of {CAST[c]['d']}, from the reference model sheet and the second reference image: head and shoulders only, three-quarter view facing "
            f"right, filling most of the frame, with a strong, funny character expression: {FACE[c]}. Exactly the same character design and colours as the references. "
            + (HOLD[c] + " " if c in HOLD else "") + STYLE + " Only this one character, no text, no frame, no background: transparent background.")


# ------------------------------------------------------------------------------------------------ jobs
def gif_job(name, prompt, c):
    return {"name": name, "endpoint": EDIT, "out": f"art-src/chars/{name}.gif",
            "input": {"prompt": prompt, "image_urls": [CAST[c]["sheet"], f"@{REFS}/{c}_stance.png"], "image_size": {"width": 832, "height": 832},
                      "background": "transparent", "output_format": "gif", "frame_count": 8, "frame_duration_ms": 90, "quality": "medium"}}


def stance_jobs():
    return [{"name": f"{c}_stance", "endpoint": EDIT, "out": f"{REFS}/{c}_stance_new.png",
             "input": {"prompt": stance(c), "image_urls": ["@art-src/chars/snuffer_ref.png" if c == "snuffer" else CAST[c]["sheet"], f"@{REFS}/{c}_walk.png",
                                                           CAST[c]["sheet"]],
                       "image_size": {"width": 832, "height": 832}, "background": "transparent", "output_format": "png", "quality": "medium"}} for c in HOLD]


def jobs():
    out = []
    for c in HOLD:
        out.append(gif_job(f"{c}_attack", attack(c), c))
    for c, k in CAST.items():
        boss = k["kind"] == "boss"
        if not boss:
            out.append(gif_job(f"{c}_hit", hit(c), c))
        if k["body"] != "flyer" and k["kind"] != "soldier":
            out.append(gif_job(f"{c}_ready", ready(c), c))
        if boss:
            out += [gif_job(f"{c}_roar", roar(c), c), gif_job(f"{c}_hurt", hurt(c), c), gif_job(f"{c}_gloat", gloat(c), c)]
        if c in SUMMON:
            out.append(gif_job(f"{c}_summon", summon(c), c))
        if c in RAGE:
            out.append(gif_job(f"{c}_rage", rage(c), c))
        if c == "hexer":
            out.append(gif_job("hexer_heal", heal(c), c))
        if c in CHEER:
            out.append(gif_job(f"{c}_cheer", cheer(c), c))
        if k["kind"] != "soldier":
            out.append({"name": f"{c}_portrait", "endpoint": EDIT, "out": f"art-src/portraits/{c}.png",
                        "input": {"prompt": portrait(c), "image_urls": [k["sheet"], f"@{REFS}/{c}_stance.png"], "image_size": {"width": 768, "height": 768},
                                  "background": "transparent", "output_format": "png", "quality": "high"}})
    return out


def main():
    args = sys.argv[1:]
    if args[:1] == ["refs"]:
        make_refs()
        return
    if args[:1] == ["stance"]:
        for c in HOLD:
            im = Image.open(os.path.join(ROOT, f"art-src/chars/{c}_walk_side.gif"))
            next(ImageSequence.Iterator(im)).convert("RGBA").save(os.path.join(ROOT, REFS, f"{c}_walk.png"))
        path = os.path.join(ROOT, "tools", "specs", "react_stance.json")
        json.dump(stance_jobs(), open(path, "w"), indent=1)
        print("wrote", path)
        return
    spec = jobs()
    if args:
        spec = [j for j in spec if j["name"] in args]
    path = os.path.join(ROOT, "tools", "specs", "react.json")
    json.dump(spec, open(path, "w"), indent=1)
    print("wrote", path, len(spec), "jobs")


if __name__ == "__main__":
    main()

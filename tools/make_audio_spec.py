#!/usr/bin/env python3
"""Turn src/data/sounds.json into a fal batch (tools/specs/audio.json) for tools/gen.py."""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = json.load(open(os.path.join(ROOT, "src/data/sounds.json")))
jobs = []
for name, d in S["sfx"].items():
    for i in range(d["n"]):
        jobs.append({
            "name": f"sfx_{name}_{i + 1}", "endpoint": "elevenlabs/sound-effects/v3", "out": f"art-src/audio/sfx/{name}_{i + 1}.mp3",
            "input": {"text": d["text"], "duration_seconds": max(0.5, d["dur"]), "prompt_influence": 0.45},
        })
for name, d in S["loops"].items():
    jobs.append({
        "name": f"loop_{name}", "endpoint": "elevenlabs/sound-effects/v3", "out": f"art-src/audio/loops/{name}.mp3",
        "input": {"text": d["text"], "duration_seconds": d["dur"], "prompt_influence": d.get("influence", 0.4), "loop": True},
    })
for name, d in S["music"].items():
    jobs.append({
        "name": f"music_{name}", "endpoint": "elevenlabs/music/v2.5", "out": f"art-src/audio/music/{name}.mp3",
        "input": {"prompt": d["text"], "music_length_ms": d["ms"], "force_instrumental": True},
    })
os.makedirs(os.path.join(ROOT, "tools/specs"), exist_ok=True)
json.dump(jobs, open(os.path.join(ROOT, "tools/specs/audio.json"), "w"), indent=1)
print(len(jobs), "jobs")

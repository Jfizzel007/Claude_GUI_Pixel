"""PixelLab-Element-Generator (REST generate-image-pixflux).

Key NICHT hartkodieren — aus Umgebungsvariable PIXELLAB_API_KEY lesen (liegt in der
gitignored .mcp.json). Erzeugt transparente Einzel-Objekte nach tools/scenery/elements/.
"""
import base64
import json
import os
import urllib.request

KEY = os.environ.get("PIXELLAB_API_KEY")
OUT = os.path.join(os.path.dirname(__file__), "elements")


def gen(out, description, w, h, **opts):
    if not KEY:
        raise SystemExit("PIXELLAB_API_KEY fehlt (env). Key liegt in der gitignored .mcp.json.")
    body = {"description": description, "image_size": {"width": w, "height": h},
            "no_background": True, "view": "side"}
    body.update(opts)
    req = urllib.request.Request(
        "https://api.pixellab.ai/v1/generate-image-pixflux",
        data=json.dumps(body).encode(), method="POST",
        headers={"Authorization": "Bearer " + KEY, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=180) as r:
        data = json.load(r)
    b64 = data["image"]["base64"].split(",", 1)[-1]
    open(out, "wb").write(base64.b64decode(b64))
    print("saved", out, "usd", data.get("usage", {}).get("usd"))


# Enum-Hinweis: shading braucht das Wort "shading" (z. B. "detailed shading").
JOBS = [
    ("hut.png", "small cozy wooden log cabin with a glowing warm yellow window and a grey stone chimney with light smoke, autumn, side view, centered, single object", 128, 112),
    ("fire.png", "campfire with three stacked brown logs and bright orange and yellow flames and a few rising embers, side view, centered, single object", 72, 72),
    ("tree_big.png", "tall autumn tree, full round leafy crown in orange rust olive with purple shadow, straight brown trunk, side view, centered, single object", 120, 140),
    ("tree_mid.png", "medium autumn tree, round crown in orange and golden yellow leaves, brown trunk, side view, centered, single object", 92, 116),
    ("bush.png", "small round autumn bush with orange and green leaves, side view, single object", 60, 46),
    ("rocks.png", "a cluster of grey mossy rocks, side view, single object", 56, 38),
    ("stump.png", "short round wooden tree stump, side view, single object", 48, 40),
]

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for fn, desc, w, h in JOBS:
        gen(os.path.join(OUT, fn), desc, w, h,
            shading="detailed shading", detail="medium detail",
            outline="selective outline", text_guidance_scale=7)

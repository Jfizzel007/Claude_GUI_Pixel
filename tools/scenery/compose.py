"""Komponiert die Hintergrundszene aus tools/scenery/elements/ zu einem transparenten
Boden-Streifen (560x120) und schreibt ihn nach src/renderer/src/assets/scenery.png.

Reine PIL-Logik (kein Netz/Key), deterministisch (fester Seed) -> reproduzierbar.
"""
import os
import random

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(__file__)
ELEM = os.path.join(HERE, "elements")
OUT = os.path.normpath(os.path.join(HERE, "..", "..", "src", "renderer", "src", "assets", "scenery.png"))

random.seed(7)


def load_crop(n):
    im = Image.open(os.path.join(ELEM, n + ".png")).convert("RGBA")
    a = np.array(im)[:, :, 3]
    ys, xs = np.where(a > 20)
    return im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))


def scaled(n, th):
    im = load_crop(n)
    w = max(1, round(im.width * th / im.height))
    return im.resize((w, th), Image.NEAREST)


W, H = 560, 120
gy = H - 11  # Bodenlinie
scene = Image.new("RGBA", (W, H), (0, 0, 0, 0))
d = ImageDraw.Draw(scene)

# Bodenband
for y in range(gy, H):
    t = (y - gy) / (H - gy)
    col = (96, 140, 74, 255) if y <= gy + 1 else (58, 92, 56, int(255 * (1 - 0.15 * t)))
    d.line([(0, y), (W, y)], fill=col)
for _ in range(220):
    x = random.randint(0, W - 1); y = random.randint(gy, H - 1)
    scene.putpixel((x, y), random.choice([(112, 156, 86, 255), (46, 76, 48, 255)]))


def place(im, cx, base=gy + 2):
    scene.alpha_composite(im, (int(cx - im.width / 2), int(base - im.height)))


# back-to-front
place(scaled("tree_big", int(H * 0.95)), 64)
place(scaled("tree_mid", int(H * 0.74)), 500)
place(scaled("hut", int(H * 0.66)), 150)
place(scaled("tree_mid", int(H * 0.50)), 452)
place(scaled("rocks", int(H * 0.22)), 300)
place(scaled("stump", int(H * 0.22)), 232)
place(scaled("fire", int(H * 0.38)), 335)
place(scaled("bush", int(H * 0.24)), 400)
place(scaled("bush", int(H * 0.20)), 95)

# Funken über dem Feuer
for _ in range(16):
    x = 335 + random.randint(-10, 12); y = gy - int(H * 0.34) - random.randint(0, 34)
    c = random.choice([(255, 206, 84, 255), (255, 150, 40, 255), (255, 176, 60, 230)])
    scene.putpixel((max(0, min(W - 1, x)), max(0, min(H - 1, y))), c)

# fallende Blätter
for _ in range(22):
    x = random.randint(8, W - 8); y = random.randint(4, gy - 20)
    c = random.choice([(230, 120, 50, 210), (200, 70, 60, 200), (150, 140, 60, 190), (220, 160, 60, 200)])
    scene.putpixel((x, y), c)
    if random.random() < 0.4:
        scene.putpixel((min(W - 1, x + 1), y), c)

scene.save(OUT)
print("geschrieben:", OUT, scene.size)

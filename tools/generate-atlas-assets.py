#!/usr/bin/env python3
"""Derive the four illustrations of the World atlas from their original PNGs.

Usage, from the repository root:

    python3 tools/generate-atlas-assets.py [--source DIR] [--output DIR]

No image API is called. The two scenes are scaled down to JPEG. The two sheets
(markers, terrains) also lose their near-black background: it becomes
transparency, so each theme can put its own colour behind them. The originals
are only read. Every file gets a sibling `<name>.prompt.md` with its origin.

Needs Pillow and numpy.
"""

from __future__ import annotations

import argparse
import datetime
import hashlib
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SOURCE_DIR = ROOT / "assets" / "generated" / "map"
OUTPUT_DIR = ROOT / "apps" / "mobile" / "assets" / "map"

# The atlas shows them up to 400pt wide; this is that at 3x.
WIDTH = 1200
JPEG_QUALITY = 85
# Colours of the PNGs in steps of 5 out of 255: a quarter less file, at most 2 off.
PNG_STEP = 5

# Backdrop grain, as a distance in colour, and how much sooner than its exact share of the
# mix an edge pixel counts as opaque: the shaded folds along an edge are drawing, not gaps.
NOISE = 7
EDGE_GAIN = 1.6
# Between these two distances from the backdrop a dark edge pixel goes from clear to opaque.
DARK_FROM, DARK_TO = 10, 45

SCENES = ("world-overview", "region-detail")
SHEETS = ("marker-atlas", "terrain-atlas")

# Two places where the colour alone cannot tell backdrop from drawing, in pixels of
# the original: the gaps between the tent and its ropes, and the shaded shoulder of
# the iron mine, which is as dark as what is behind it.
GAPS = {"marker-atlas": [(990, 530), (1071, 530), (1071, 575), (990, 575)]}
SOLID = {
    "marker-atlas": [
        (645, 533), (669, 533), (676, 542), (680, 557),
        (685, 565), (689, 578), (689, 588), (645, 588),
    ]
}

# The round stone bases of the markers: centre x, then centre y, width and height radius of
# the ellipse of the top edge, and the same of the foot. Their shaded side is as dark as the
# shadow below it, so the outline is drawn from these, fitted to the original within 1px.
BASES = {
    "marker-atlas": [
        (222.0, (295.5, 166.9, 104.5), (317.5, 168.9, 100.5)),
        (642.6, (295.0, 166.6, 104.0), (318.0, 168.6, 100.0)),
        (1062.6, (294.8, 166.7, 103.1), (317.8, 168.7, 100.1)),
        (1469.3, (300.0, 161.0, 101.4), (323.0, 164.0, 98.4)),
        (223.2, (696.7, 172.8, 113.7), (724.7, 175.8, 109.7)),
        (628.0, (698.7, 170.9, 115.0), (721.7, 173.9, 112.0)),
        (1030.2, (701.2, 180.5, 115.8), (726.2, 182.5, 111.8)),
        (1464.8, (704.0, 183.2, 118.7), (729.0, 186.2, 114.7)),
    ]
}
# How far inside the fitted ellipse the outline runs, to leave the shadow's last pixel out.
BASE_INSET = 0.7

# The pointed heads of the camp's poles, whose shaded side is lost in the backdrop.
POLE_HEADS = {
    "marker-atlas": [
        [
            (897.5, 592.5), (903, 604.5), (902, 608), (901.5, 610), (902, 616), (901, 619),
            (900, 624), (895, 624), (895, 617), (894, 616), (894, 613), (895.2, 611),
            (895, 607), (893, 606), (893, 603),
        ],
        [
            (968, 556.5), (973, 568), (972.5, 571.5), (971.5, 574), (973, 579), (971, 581.5),
            (971, 586), (965, 586), (965, 582), (963.5, 580.5), (964, 577.5), (966, 576),
            (966, 572), (964, 571), (964, 568),
        ],
        [
            (1033.5, 501.5), (1037.5, 512), (1037.5, 515.5), (1036, 517), (1036, 520),
            (1037, 522), (1037, 524), (1035, 525), (1035, 550), (1031, 550), (1031, 526),
            (1029, 523), (1029, 521.5), (1031, 519.5), (1031, 517), (1029, 515), (1029, 511.5),
        ],
        [
            (1091.5, 556), (1096.8, 568), (1096.8, 571.5), (1094, 572.5), (1094, 576),
            (1096, 578), (1096, 581), (1094, 583), (1094, 592), (1088.5, 592), (1088, 580),
            (1088, 578), (1089, 576), (1089, 572), (1087, 570), (1087, 568),
        ],
        [
            (1143.3, 580.3), (1148, 595), (1148, 599), (1145.5, 601), (1145.5, 606),
            (1148, 606.5), (1148, 609), (1143.5, 610), (1143, 614), (1140, 614), (1140, 609),
            (1138, 608.5), (1138, 606), (1140, 605.5), (1140, 600.5), (1138, 599), (1138, 596),
        ],
    ]
}

# The white flag. Its folds are the very sand colour that the light theme puts behind it, so
# they read as holes: they are brought this far towards the light part of the cloth.
CLOTH = {
    "marker-atlas": [
        (611, 74), (690, 74), (752, 130), (752, 160), (690, 160), (650, 136), (611, 138),
    ]
}
CLOTH_LIGHT = np.array([246, 242, 234], np.float32)
CLOTH_LIFT = 0.55

EXTRA = {
    "marker-atlas": "bases redondas com contorno em elipse, dobras da bandeira branca clareadas, "
}

NEIGHBOURS = [(dy, dx) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if (dy, dx) != (0, 0)]


def shifted(a: np.ndarray, dy: int, dx: int) -> np.ndarray:
    """`a` moved by one pixel at most, repeating the edge."""
    pad = [(1, 1), (1, 1)] + [(0, 0)] * (a.ndim - 2)
    h, w = a.shape[:2]
    return np.pad(a, pad, mode="edge")[1 - dy : 1 - dy + h, 1 - dx : 1 - dx + w]


def grow(mask: np.ndarray, steps: int = 1) -> np.ndarray:
    for _ in range(steps):
        mask = np.logical_or.reduce([mask] + [shifted(mask, *n) for n in NEIGHBOURS])
    return mask


def shrink(mask: np.ndarray, steps: int = 1) -> np.ndarray:
    return ~grow(~mask, steps)


def flood(seed: np.ndarray, within: np.ndarray) -> np.ndarray:
    seed = seed & within
    while True:
        # Four directions only, so it cannot slip through a diagonal line.
        reached = seed.copy()
        for n in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            reached |= shifted(seed, *n)
        reached &= within
        if reached.sum() == seed.sum():
            return seed
        seed = reached


def area(points: list[tuple[int, int]] | None, shape: tuple[int, int]) -> np.ndarray:
    canvas = Image.new("1", (shape[1], shape[0]))
    if points:
        ImageDraw.Draw(canvas).polygon(points, fill=1)
    return np.asarray(canvas)


def find_background(rgb: np.ndarray, backdrop: np.ndarray, name: str) -> np.ndarray:
    """The backdrop and the drop shadows on it, without the dark parts of the drawings."""
    high, low = rgb.max(axis=2), rgb.min(axis=2)
    around = [shifted(high, *n) for n in NEIGHBOURS]
    texture = np.maximum.reduce([high, *around]) - np.minimum.reduce([high, *around])
    neutral = (high - low <= 7) & (high <= backdrop.max() + 6)

    border = np.zeros(high.shape, bool)
    border[[0, -1], :] = border[:, [0, -1]] = True
    outside = flood(border, neutral & (texture <= 9))

    distance = np.abs(rgb - backdrop).max(axis=2)
    gaps = area(GAPS.get(name), high.shape) & (distance <= 7)
    solid = area(SOLID.get(name), high.shape)
    found = (outside | grow(shrink(gaps))) & ~solid
    # `texture` stops short of every outline and never enters a narrow corner: take
    # what is left there, up to where the drawing's own dark parts could begin.
    for _ in range(4):
        found = found | (grow(found) & (distance <= 5) & ~solid)
    for _ in range(2):
        found = found | (grow(found) & neutral & ~solid)
    # Specks left on their own, too small to hold a single 3x3 block.
    inside = ~found
    return ~flood(grow(shrink(inside)) & inside, inside)


def coverage(outlines: list, shape: tuple[int, int]) -> np.ndarray:
    """How much of each pixel the outlines cover, from 0 to 1."""
    fine = 4
    canvas = Image.new("L", (shape[1] * fine, shape[0] * fine))
    for outline in outlines:
        ImageDraw.Draw(canvas).polygon([(x * fine, y * fine) for x, y in outline], fill=255)
    small = canvas.resize((shape[1], shape[0]), Image.Resampling.BOX)
    return np.asarray(small).astype(np.float32) / 255


def base_cover(name: str, shape: tuple[int, int]) -> tuple[np.ndarray, np.ndarray]:
    """How much of each pixel a stone base covers, and where nothing but a base can be."""
    outlines = []
    only_base = np.zeros(shape, bool)
    no_base = np.ones(shape, bool)
    angles = np.linspace(0, np.pi, 180)
    for x, top, foot in BASES.get(name, []):
        outline = []
        for (y, rx, ry), turn in ((foot, angles), (top, angles + np.pi)):
            outline += zip(
                x + (rx - BASE_INSET) * np.cos(turn), y + (ry - BASE_INSET) * np.sin(turn)
            )
        outlines.append(outline)
        reach = foot[1] + 25
        # The far end is flatter than the ellipse, and mostly behind the drawing.
        no_base[int(top[0] - top[2] * 0.6) :, int(x - reach) : int(x + reach)] = False
        only_base[int(top[0]) : int(foot[0] + foot[2]) + 25, int(x - reach) : int(x + reach)] = True
    return np.where(no_base, 0, coverage(outlines, shape)), only_base


def brightest_near(rgb: np.ndarray, distance: np.ndarray, steps: int) -> np.ndarray:
    """For each pixel, the colour within `steps` that is furthest from the backdrop."""
    colour, best = rgb, distance
    for _ in range(steps):
        moved = [(shifted(colour, *n), shifted(best, *n)) for n in NEIGHBOURS]
        for other, value in moved:
            better = value > best
            colour = np.where(better[..., None], other, colour)
            best = np.where(better, value, best)
    return colour


def cut_out(image: Image.Image, name: str) -> Image.Image:
    """Turns the backdrop transparent and takes its colour out of the edges."""
    rgb = np.asarray(image.convert("RGB")).astype(np.float32)
    frame = np.concatenate([rgb[:12].reshape(-1, 3), rgb[-12:].reshape(-1, 3)])
    backdrop = np.median(frame, axis=0)

    inside = ~find_background(rgb, backdrop, name)
    edge = grow(inside, 2) & ~shrink(inside, 2)
    distance = np.sqrt(((rgb - backdrop) ** 2).sum(axis=2))

    # Each edge pixel is a mix of backdrop and drawing, whose own colour is the strongest
    # one close by. Thin parts (a rope, the tip of a flag) keep a soft edge this way too.
    span = brightest_near(rgb, distance, 2) - backdrop
    strength = np.sqrt((span**2).sum(axis=2))
    along = ((rgb - backdrop) * span).sum(axis=2) / np.maximum(strength, 1)
    mix = np.clip(EDGE_GAIN * (along - NOISE) / np.maximum(strength - NOISE, 1), 0, 1)
    # A shaded side is far from its lit colour and still drawing. The outermost pixel of all
    # stays a mix, or the outline would turn into dashes.
    flag = area(CLOTH.get(name), inside.shape)
    shaded = ~flag * np.clip((distance - DARK_FROM) / (DARK_TO - DARK_FROM), 0, 1)
    mix = np.maximum(mix, np.where(shrink(distance > DARK_FROM), shaded, 0))
    # Where drawing and backdrop are equally dark the mix says nothing: soften the mask.
    soft = inside.astype(np.float32)
    soft = (soft + sum(shifted(soft, *n) for n in NEIGHBOURS)) / 9
    trust = np.clip((strength - 25) / 25, 0, 1)
    alpha = np.where(edge, trust * mix + (1 - trust) * soft, inside)

    cover, only_base = base_cover(name, inside.shape)
    alpha = np.where(only_base, cover, np.maximum(alpha, cover))
    alpha = np.maximum(alpha, coverage(POLE_HEADS.get(name, []), inside.shape))

    solid = np.maximum(alpha, 0.2)[..., None]
    clean = np.clip((rgb - (1 - alpha[..., None]) * backdrop) / solid, 0, 255)
    cloth = np.clip((clean.min(axis=2) - 70) / 50, 0, 1) * flag
    clean += np.maximum(CLOTH_LIGHT - clean, 0) * (CLOTH_LIFT * cloth)[..., None]
    result = np.where(alpha[..., None] > 0, clean, 0)
    return Image.fromarray(
        np.dstack([result, alpha * 255]).round().astype(np.uint8), "RGBA"
    )


def scale(image: Image.Image) -> Image.Image:
    height = round(WIDTH * image.height / image.width)
    if image.mode != "RGBA":
        return image.resize((WIDTH, height), Image.Resampling.LANCZOS)
    # Premultiplied, so the transparent pixels do not darken the outline.
    small = image.convert("RGBa").resize((WIDTH, height), Image.Resampling.LANCZOS)
    return small.convert("RGBA")


def coarser(image: Image.Image) -> Image.Image:
    pixels = np.asarray(image).astype(np.int16)
    colour = np.clip((pixels[..., :3] + PNG_STEP // 2) // PNG_STEP * PNG_STEP, 0, 255)
    colour[pixels[..., 3] == 0] = 0
    return Image.fromarray(np.dstack([colour, pixels[..., 3]]).astype(np.uint8), "RGBA")


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()[:16]


def write_provenance(original: Path, output: Path, size: tuple[int, int], how: str) -> None:
    output.with_suffix(".prompt.md").write_text(
        f"# {output.name}\n\n"
        "Ilustração do atlas do Mundo, derivada da original sem gerar imagem nova.\n\n"
        f"- **Origem:** `assets/generated/map/{original.name}` (SHA-256 começa em `{digest(original)}`), "
        "gerada por IA em 2026-08-28 e descrita em `assets/generated/README.md`, que não "
        "registra o modelo nem o prompt\n"
        f"- **Script:** `tools/generate-atlas-assets.py` (SHA-256 começa em `{digest(Path(__file__))}`)\n"
        f"- **Data:** {datetime.date.today().isoformat()}\n"
        f"- **Tratamento:** {how}\n"
        f"- **Saída:** {size[0]}x{size[1]}\n",
        encoding="utf-8",
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--source", type=Path, default=SOURCE_DIR)
    parser.add_argument("--output", type=Path, default=OUTPUT_DIR)
    options = parser.parse_args()
    options.output.mkdir(parents=True, exist_ok=True)

    for name in SCENES:
        original = options.source / f"{name}.png"
        output = options.output / f"{name}.jpg"
        image = scale(Image.open(original).convert("RGB"))
        image.save(output, quality=JPEG_QUALITY, optimize=True, progressive=True)
        write_provenance(
            original, output, image.size, f"redução e JPEG de qualidade {JPEG_QUALITY}"
        )
        print(f"{output.name}: {image.size[0]}x{image.size[1]}, {output.stat().st_size} bytes")

    for name in SHEETS:
        original = options.source / f"{name}.png"
        output = options.output / f"{name}-cutout.png"
        image = coarser(scale(cut_out(Image.open(original), name)))
        image.save(output, optimize=True)
        write_provenance(
            original,
            output,
            image.size,
            "fundo quase preto e sombra trocados por transparência, cor do fundo retirada das "
            f"bordas, {EXTRA.get(name, '')}redução e cores em passos de {PNG_STEP}",
        )
        print(f"{output.name}: {image.size[0]}x{image.size[1]}, {output.stat().st_size} bytes")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())

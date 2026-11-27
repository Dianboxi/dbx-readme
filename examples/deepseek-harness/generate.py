"""Draw the whale-girl illustration as a printed-dot (halftone) banner.

The scene is sampled onto a square cell lattice; every cell gets one round dot
whose area follows the picture's brightness, in the picture's own colour. The
title area is masked clean and scrimmed, and the dots thin out gradually into it.

Usage:  python examples/deepseek-harness/generate.py [--cell 9] [--glow 0.22]
"""
import argparse
from math import ceil
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
WIDTH, HEIGHT = 1440, 440
SUPERSAMPLE = 4
# Dot radii as a fraction of the cell: the big end of the official five-step ramp.
RADIUS_MAX = 0.46
# How much of the dot's colour is lifted back as the dot gets smaller (dot-gain).
GAIN_FLOOR, GAIN_SPAN = 0.32, 0.68
# The approved banner uses a uniform lift, not the local v4 highlight treatment.
DEFAULT_LIFT, DEFAULT_DOT_BRIGHTNESS = 0.0, 1.05


def scene_layer(source, art_height=520, top=8):
    """Right-align the art and stretch its own left column across the title area."""
    if top < 0 or art_height <= 0:
        raise ValueError('crop top must be non-negative and art height must be positive')
    # Pillow silently pads an out-of-bounds crop with black. Scale up a short
    # source just enough to cover the banner, keeping its original aspect ratio.
    art_height = max(art_height, top + HEIGHT)
    art_width = max(1, round(source.width * art_height / source.height))
    art = source.resize((art_width, art_height), Image.Resampling.LANCZOS)
    art = art.crop((0, top, art.width, top + HEIGHT))
    scene = art.crop((0, 0, 1, HEIGHT)).resize((WIDTH, HEIGHT), Image.Resampling.BICUBIC)
    scene.paste(art, (WIDTH - art.width, 0))
    return scene


def dot_thresholds(cols, rows):
    """Ordered 8×8 dither: low densities keep the surviving dots evenly spaced."""
    tile = np.array([[0]])
    for _ in range(3):
        a = 4 * tile
        tile = np.block([[a, a + 2], [a + 3, a + 1]])
    return (tile[np.arange(rows)[:, None] % 8, np.arange(cols) % 8] + 0.5) / 64


def reveal_curve(cols, soft_start=0.34, soft_end=0.65):
    """0 over the title area, easing to 1 where the picture takes over."""
    t = np.clip((np.arange(cols) / (cols - 1) - soft_start) / (soft_end - soft_start), 0, 1)
    return (t * t * (3 - 2 * t)).astype(np.float32)


def tone(rgb, gamma=1.15, clarity=1.0):
    """Lift the picture's own detail: local contrast first, then a gentle gamma."""
    lum = 0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]
    plane = Image.fromarray((np.clip(lum, 0, 1) * 255).astype(np.uint8))
    local = np.asarray(plane.filter(ImageFilter.GaussianBlur(2.5)), dtype=np.float32) / 255
    # Unsharp on the sampled grid: this is what brings back eyes, lips and hairlines
    # once the picture is only a few dozen cells wide.
    return np.clip(lum + clarity * (lum - local), 0, 1) ** gamma


def render(scene, cell, glow, gamma=1.15, sat=1.3, radius_max=RADIUS_MAX, sharpen=1.0, hi_pct=99.6,
           lift_amount=DEFAULT_LIFT, dot_brightness=DEFAULT_DOT_BRIGHTNESS):
    cols, rows = ceil(WIDTH / cell), ceil(HEIGHT / cell)
    # Sharpen at full resolution first: lashes, pupils and hairlines are thinner than
    # one cell, so without this they average away into a flat pale patch.
    base = ImageEnhance.Color(scene).enhance(sat)
    if sharpen:
        base = base.filter(ImageFilter.UnsharpMask(radius=2.0, percent=int(170 * sharpen), threshold=0))
    small = base.resize((cols, rows), Image.Resampling.LANCZOS)
    rgb = np.asarray(small, dtype=np.float32) / 255
    level = tone(rgb, gamma)
    # Grade against the picture, not the empty field: a dark background must not set
    # the scale, or the lit face clips into one flat plate of identical dots.
    sub = level[:, int(cols * 0.35):]
    lo, hi = np.percentile(sub, 4), np.percentile(sub, hi_pct)
    level = np.clip((level - lo) / max(1e-3, hi - lo), 0, 1)
    level = level * (1 - 0.22 * level ** 3) * 0.94
    # Ink pass: the darkest pixel of each cell is the line art (lashes, iris, lips,
    # the hair strands). Averaging alone dissolves those lines, so keep them as holes.
    grey = base.convert('L')
    mean_lum = np.asarray(grey.resize((cols, rows), Image.Resampling.LANCZOS), dtype=np.float32) / 255
    size = cell + 1 if cell % 2 == 0 else cell
    ink = grey.filter(ImageFilter.MinFilter(size)).filter(ImageFilter.GaussianBlur(size * 0.45))
    ink = np.asarray(ink.resize((cols, rows), Image.Resampling.BILINEAR), dtype=np.float32) / 255
    ratio = np.clip(ink / np.maximum(mean_lum, 0.06), 0.14, 1.0)
    level = level * (0.42 + 0.58 * ratio)
    reveal = reveal_curve(cols)[None, :]
    noise = dot_thresholds(cols, rows)

    s = cell * SUPERSAMPLE
    canvas = Image.new('RGB', (WIDTH * SUPERSAMPLE, HEIGHT * SUPERSAMPLE), '#040a14')
    dots = Image.new('RGB', canvas.size, '#000000')
    draw = ImageDraw.Draw(dots)
    peak = np.maximum(rgb.max(axis=2), 1e-4)
    for y in range(rows):
        for x in range(cols):
            fade = float(reveal[0, x])
            if fade <= 0 or (fade < 1 and float(noise[y, x]) >= fade):
                continue
            v = float(level[y, x]) * (0.55 + 0.45 * fade)
            if v < 0.012:
                continue
            amt = min(1.0, v)
            # Grow lit subject dots while keeping dark facial contours open.
            subject = fade * float(np.clip((mean_lum[y, x] - 0.12) / 0.38, 0, 1))
            detail = float(ratio[y, x])
            radius_fraction = min(0.47, radius_max * amt ** 0.62 * (1 + 0.18 * lift_amount / 0.36 * subject * detail))
            radius = radius_fraction * s
            cx, cy = (x + 0.5) * s, (y + 0.5) * s
            coverage = min(1.0, 3.14159 * radius_fraction ** 2)
            lift = GAIN_FLOOR + GAIN_SPAN * coverage
            hue = rgb[y, x] / peak[y, x]
            shade = np.clip(hue * (0.55 + 0.45 * reveal[0, x]) * (0.28 + 0.72 * lift ** 0.5), 0, 1)
            # Lift lit surfaces and hold back the dark marks that define the profile.
            gain = 1 + lift_amount * subject * detail
            # Adjust dot ink only, before glow and the unchanged title scrim.
            shade = np.clip(shade * gain * (1 - 0.18 * amt ** 2) * dot_brightness, 0, 1)
            color = tuple(int(round(c * 255)) for c in shade)
            draw.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), fill=color)

    if glow:
        halo = dots.filter(ImageFilter.GaussianBlur(2.6 * SUPERSAMPLE))
        dots = screen(dots, halo, glow)
    canvas = screen(canvas, dots, 1.0)
    canvas = scrim(canvas)
    canvas = canvas.resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
    return vignette(grain(canvas))


def screen(base, layer, amount):
    """Screen blend: light adds, so the dots glow without greying the dark field."""
    b = np.asarray(base, dtype=np.float32) / 255
    l = np.asarray(layer, dtype=np.float32) / 255 * amount
    out = 1 - (1 - b) * (1 - l)
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8))


def scrim(img):
    """Quiet, slightly cooler ground under the title: clean paper for the type."""
    arr = np.asarray(img, dtype=np.float32) / 255
    h, w = arr.shape[:2]
    x = np.linspace(0, 1, w)[None, :]
    t = np.clip((0.57 - x) / 0.24, 0, 1)
    strength = 0.48 * t * t * (3 - 2 * t)
    arr *= (1 - strength[..., None])
    arr[..., 2] *= 1 + 0.10 * strength  # a whisper of blue in the dark
    return Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8))


def vignette(img):
    arr = np.asarray(img, dtype=np.float32) / 255
    h, w = arr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    d = np.sqrt(((xx / w) - 0.5) ** 2 + ((yy / h) - 0.5) ** 2)
    arr *= (1 - 0.22 * np.clip(d * 1.5 - 0.25, 0, 1))[..., None]
    return Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8))


def grain(img, amount=2.2, seed=3):
    arr = np.asarray(img, dtype=np.float32)
    rng = np.random.default_rng(seed)
    arr += rng.normal(0, amount, arr.shape[:2])[..., None]
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


def title(canvas):
    eyebrow = ImageFont.truetype(str(HERE / 'fonts' / 'SpaceGrotesk.ttf'), 20)
    display = ImageFont.truetype(str(HERE / 'fonts' / 'Anton-Regular.ttf'), 82)
    support = ImageFont.truetype(str(HERE / 'fonts' / 'SpaceGrotesk.ttf'), 15)
    chinese = ImageFont.truetype(str(HERE / 'fonts' / 'GlowSansSC-Condensed-Bold.otf'), 26)
    # Use the bottom of each glyph box to keep spacing independent of font ascenders.
    lines = (
        ('>_ DSH', 85, 106, eyebrow, '#6fe0f2'),
        ('DeepSeek', 84, 226, display, '#f2f8ff'),
        ('Harness', 84, 318, display, '#8ec2ff'),
        ('为终端而生的智能体框架', 88, 364, chinese, '#dae9f8'),
        ('AN AGENT HARNESS FOR YOUR TERMINAL', 88, 396, support, '#8fa9c8'),
    )
    items = tuple((text, (x, bottom - font.getbbox(text)[3]), font, fill)
                  for text, x, bottom, font, fill in lines)
    # A soft, cool shadow separates the type from the dots without dulling it.
    shadow = Image.new('RGBA', canvas.size, (0, 0, 0, 0))
    pen = ImageDraw.Draw(shadow)
    for text, xy, font, _ in items:
        pen.text((xy[0] + 1, xy[1] + 3), text, font=font, fill=(2, 6, 14, 235))
    out = Image.alpha_composite(canvas.convert('RGBA'), shadow.filter(ImageFilter.GaussianBlur(5)))
    draw = ImageDraw.Draw(out)
    for text, xy, font, fill in items:
        draw.text(xy, text, font=font, fill=fill)
    pixels = np.array(out.convert('RGB'))
    # Darken the last 60 pixels of each display line within its glyph coverage.
    for text, xy, font, _ in items[1:3]:
        mask = Image.new('L', canvas.size)
        ImageDraw.Draw(mask).text(xy, text, font=font, fill=255)
        left, top, right, bottom = mask.getbbox()
        edge_start = max(left, right - 60)
        coverage = np.asarray(mask.crop((edge_start, top, right, bottom)), dtype=float) / 255
        t = np.linspace(0, 1, right - edge_start)
        strength = 0.10 * t**2 * (3 - 2 * t)
        region = pixels[top:bottom, edge_start:right]
        region[:] = np.rint(region * (1 - coverage * strength)[..., None]).astype(np.uint8)
    return Image.fromarray(pixels)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--cell', type=int, default=6)
    parser.add_argument('--glow', type=float, default=0.21)
    parser.add_argument('--gamma', type=float, default=1.18)
    parser.add_argument('--sat', type=float, default=1.23)
    parser.add_argument('--radius', type=float, default=RADIUS_MAX)
    parser.add_argument('--art-height', type=int, default=520,
                        help='preferred artwork height; raised if needed to cover the crop')
    parser.add_argument('--hi', type=float, default=99.9)
    parser.add_argument('--lift', type=float, default=DEFAULT_LIFT)
    parser.add_argument('--dot-brightness', type=float, default=DEFAULT_DOT_BRIGHTNESS,
                        help='multiply the color of every dot before applying the title scrim')
    parser.add_argument('--out', default=None, help='write <out>.background.png / <out>.png instead')
    args = parser.parse_args()
    with Image.open(HERE / 'art' / 'whale-girl.png') as source:
        scene = scene_layer(source.convert('RGB'), args.art_height)
    art = render(scene, args.cell, args.glow, args.gamma, args.sat, args.radius,
                 hi_pct=args.hi, lift_amount=args.lift, dot_brightness=args.dot_brightness)
    bg = Path(args.out).with_suffix('.background.png') if args.out else HERE / 'whale-girl.dots.background.png'
    out = Path(args.out).with_suffix('.png') if args.out else HERE / 'deepseek-harness.dots.png'
    bg.parent.mkdir(parents=True, exist_ok=True)
    art.save(bg, optimize=True)
    title(art.copy()).save(out, optimize=True)


if __name__ == '__main__':
    main()

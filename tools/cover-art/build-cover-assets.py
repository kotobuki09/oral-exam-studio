"""Cut the cover artwork out of assets/manga.webp at native resolution.

The print sheet is a 1587 × 991 mockup of the whole cover. The page used to stretch it to the
viewport width, which upscaled every letter and line. This script lifts the comic panel and the
three contents illustrations into standalone files: no resampling at 1x, and a sharpened 2x for
high-density screens. Baked-in mockup text (numerals, sun, title leftovers) is removed. The -hd files are the same picture at 1.5x.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'assets'
QUALITY = (90, 80)                 # WebP quality for 1x, 2x


def load():
    return Image.open(ASSETS / 'manga.webp').convert('RGB')


def paper_patch(sheet):
    """A tile of clean paper from the mockup header, with the dot texture kept."""
    return sheet.crop((300, 8, 860, 62))


def erase_red(img, box, tile, rng):
    """Replace the red mockup numeral inside box with tiled paper.

    The eraser follows colour, not geometry: the vermilion numeral vanishes completely while the
    line art that comes close to it stays untouched.
    """
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    region = np.asarray(img.crop(box)).astype(float)
    redness = np.clip(((region[..., 0] - region[..., 1]) - 18) / 30, 0, 1)
    from scipy import ndimage
    redness = ndimage.grey_dilation(redness, size=(3, 3))
    patch = Image.new('RGB', (w, h))
    y = 0
    while y < h:
        offset = int(rng.integers(0, tile.width))
        row = tile.crop((0, 0, tile.width, min(tile.height, h - y)))
        row = Image.fromarray(np.roll(np.asarray(row), offset, axis=1))
        for x in range(0, w, tile.width):
            patch.paste(row, (x, y))
        y += row.height
    blended = region * (1 - redness[..., None]) + np.asarray(patch).astype(float) * redness[..., None]
    blended = np.clip(blended, 0, 255)
    img.paste(Image.fromarray(blended.astype(np.uint8)), (x0, y0))


def drop_beige(arr, paper):
    """Lift the warm beige cloud shapes back to paper; line art and red stay untouched."""
    a = arr.astype(float)
    top, low = a.max(axis=2), a.min(axis=2)
    sat = (top - low) / np.maximum(top, 1)
    weight = np.clip((sat - 0.07) / 0.06, 0, 1) * np.clip((top - 150) / 60, 0, 1)
    weight = weight[..., None]
    return np.clip(a + (paper - np.array([233, 217, 201])) * weight, 0, 255).astype(np.uint8)


def save_set(img, name):
    """Write the 1x file and a sharpened 1.5x companion; report their sizes.

    1.5x is exact for the 150% Windows scaling most laptops use, and still beats a browser upscale
    at 125% and 200%. A 2x file cost 40% more bytes for no visible gain at 150%.
    """
    out = []
    for scale, quality, suffix in ((1, QUALITY[0], ''), (1.5, QUALITY[1], '-hd')):
        frame = img if scale == 1 else img.resize((round(img.width * scale), round(img.height * scale)), Image.LANCZOS)
        if scale != 1:
            rgb = frame.convert('RGB').filter(ImageFilter.UnsharpMask(radius=2.2, percent=55, threshold=2))
            frame = Image.merge('RGBA', (*rgb.split(), frame.getchannel('A')))
        path = ASSETS / f'cover-{name}{suffix}.webp'
        frame.save(path, 'WEBP', quality=quality, method=6)
        out.append((path.name, frame.size, path.stat().st_size // 1024))
    return tuple(out)


def main():
    rng = np.random.default_rng(7)
    sheet = load()
    tile = paper_patch(sheet)
    paper = np.array([251, 247, 244])
    report = []

    # Hero: the comic panel. Everything left of its tilted border (sun, baked title) becomes transparent,
    # so the page can put its own vector sun behind the panel. Coordinates are sheet pixels.
    hero_box = (600, 74, 1587, 728)
    hero = sheet.crop(hero_box)
    ox, oy = hero_box[0], hero_box[1]
    # The mockup sun also peeks out right of the hand; remove that sliver so only the page's own sun shows.
    erase_red(hero, (938 - ox, 78 - oy, 996 - ox, 142 - oy), tile, rng)
    hero = hero.convert('RGBA')
    pixels = np.asarray(hero).copy()
    # The raised hand breaks out of the panel over the mockup sun. Keep it as line art on transparency
    # (ink coverage becomes alpha), so the background of the page shows between the fingers.
    hand = pixels[0:76, 266:346].astype(float)
    r, g, b = hand[..., 0], hand[..., 1], hand[..., 2]
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    over_sun = np.clip(((r - g) - 25) / 30, 0, 1)
    ink = over_sun * np.clip((205 - r) / 175, 0, 1) + (1 - over_sun) * np.clip((247 - lum) / 219, 0, 1)
    hand[..., :3] = (24, 22, 21)
    hand[..., 3] = ink * 255
    pixels[0:76, 266:346] = hand.astype(np.uint8)
    hero = Image.fromarray(pixels)
    alpha = hero.getchannel('A')
    ImageDraw.Draw(alpha).polygon([(x - ox, y - oy) for x, y in [(866, 74), (866, 148), (770, 162), (606, 728), (600, 728), (600, 74)]], fill=0)
    hero.putalpha(alpha)
    report.append(('hero', hero_box) + save_set(hero, 'hero'))

    # Contents illustrations. The baked numerals sit above each one on clean paper.
    thumbs = {
        'bank': ((322, 748, 700, 924), (326, 744, 396, 806)),
        'exam': ((788, 746, 1136, 924), (788, 744, 818, 806)),
        'grades': ((1234, 738, 1562, 929), (1234, 744, 1252, 803)),
    }
    for name, (box, numeral) in thumbs.items():
        img = sheet.crop(box)
        erase_red(img, (numeral[0] - box[0], numeral[1] - box[1], numeral[2] - box[0], numeral[3] - box[1]), tile, rng)
        if name == 'grades':
            img = Image.fromarray(drop_beige(np.asarray(img), paper))
        report.append((name, box) + save_set(img.convert('RGBA'), name))

    for row in report:
        print(row[0], 'sheet box', row[1], '->', row[2])


if __name__ == '__main__':
    sys.exit(main())

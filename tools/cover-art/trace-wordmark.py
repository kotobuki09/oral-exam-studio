"""Trace the brush lettering "Oral Exam Studio" from assets/manga.webp into vector form.

Writes assets/wordmark-brush.svg (the canonical asset) and app/wordmark.js (the module the cover
inlines, because an <img> cannot inherit the theme colour). Run after any change to the sheet.

The lettering is baked into the AI print sheet behind the cover page. The trace gives the
cover real vector type: crisp at any size and re-colourable per theme. Coordinates are
sheet pixels, so the viewBox is the crop box of the traced region.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets' / 'wordmark-brush.svg'

BOX = (104, 118, 762, 458)      # x0, y0, x1, y1 in sheet pixels
EPS = 0.45                      # simplification tolerance in sheet pixels
MIN_LOOP = 120                  # enclosed areas below this are dry-brush pinholes


def ink_alpha(rgb, is_red):
    lum = rgb[..., 0] * 0.299 + rgb[..., 1] * 0.587 + rgb[..., 2] * 0.114
    return np.clip((246 - lum) / (246 - 28), 0, 1) * (~is_red)


def contours(field, level=0.5):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    fig = plt.figure()
    cs = plt.contour(field, levels=[level])
    paths = [seg for seg in cs.allsegs[0]]
    plt.close(fig)
    return paths


def rdp(points, eps):
    points = np.asarray(points, dtype=float)
    keep = np.zeros(len(points), dtype=bool)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        if b <= a + 1:
            continue
        start, end = points[a], points[b]
        seg = end - start
        length = np.hypot(*seg)
        mid = points[a + 1:b]
        if length == 0:
            dist = np.hypot(*(mid - start).T)
        else:
            dist = np.abs(np.cross(seg, mid - start)) / length
        i = int(dist.argmax())
        if dist[i] > eps:
            keep[a + 1 + i] = True
            stack += [(a, a + 1 + i), (a + 1 + i, b)]
    return points[keep]


def fmt(v):
    s = f'{v:.1f}'
    return s[:-2] if s.endswith('.0') else s


def path_d(loop):
    """Closed Catmull-Rom spline through the simplified points, emitted as cubic Beziers.

    Tension 1/8 instead of the classic 1/6: thin brush tails cannot overshoot into their own
    outline. fill-rule nonzero in the outputs then forgives any remaining overlap between strokes.
    """
    n = len(loop)
    out = [f'M{fmt(loop[0][0])} {fmt(loop[0][1])}']
    for i in range(n):
        p0, p1, p2, p3 = (loop[(i - 1) % n], loop[i], loop[(i + 1) % n], loop[(i + 2) % n])
        c1 = p1 + (p2 - p0) / 8
        c2 = p2 - (p3 - p1) / 8
        out.append(f'c{fmt(c1[0] - p1[0])} {fmt(c1[1] - p1[1])} {fmt(c2[0] - p1[0])} {fmt(c2[1] - p1[1])} '
                   f'{fmt(p2[0] - p1[0])} {fmt(p2[1] - p1[1])}')
    return ''.join(out) + 'z'


def to_svg_loops(field, min_area, close=0):
    mask = field >= 0.5
    labels, count = ndimage.label(mask)
    if count:
        areas = ndimage.sum(mask, labels, range(1, count + 1))
        remove = np.zeros(count + 1, dtype=bool)
        remove[1:] = np.asarray(areas) < min_area
        mask = mask & ~remove[labels]
    if close:
        # Close hairline gaps of the dry brush. Letter counters are far wider than this and survive.
        yy, xx = np.mgrid[-close:close + 1, -close:close + 1]
        mask = ndimage.binary_closing(mask, structure=xx * xx + yy * yy <= close * close + 0.5)
    smooth = ndimage.gaussian_filter(mask.astype(float), 0.9)
    loops = []
    for seg in contours(smooth):
        if len(seg) < 12:
            continue
        if np.hypot(*(seg[0] - seg[-1])) > 1.5:
            continue            # open contour touching the crop edge
        loop = rdp(seg[:-1], EPS)
        if len(loop) < 3:
            continue
        x, y = loop[:, 0], loop[:, 1]
        area = abs(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1))) / 2
        if area < MIN_LOOP:     # dry-brush pinhole, not a letter counter
            continue
        loops.append(loop)
    return loops, mask


def main():
    sheet = np.asarray(Image.open(ROOT / 'assets' / 'manga.webp').convert('RGB')).astype(float)
    x0, y0, x1, y1 = BOX
    rgb = sheet[y0:y1, x0:x1]
    red = (rgb[..., 0] - rgb[..., 1]) > 60
    ink_field = ink_alpha(rgb, red)
    # The vermilion underline is already outside the ink field: ink_alpha only keeps non-red
    # pixels. Never blank a whole band below the letters — the S tail reaches under it.
    # The comic panel starts right of the lettering: mask its tilted border and its art.
    yy, xx = np.mgrid[y0:y1, x0:x1]
    panel = xx >= 746 - 0.293 * (yy - 250) - 3
    panel |= (yy < 166) & (xx >= 767 - 0.167 * 0 + 0) & (xx >= 770 - (166 - yy) * 6.0)
    ink_field[panel] = 0
    ink_loops, ink_mask = to_svg_loops(ink_field, min_area=28, close=2)

    # Vermilion brush underline under "Studio": a separate path so the theme can colour it.
    lum = rgb[..., 0] * 0.299 + rgb[..., 1] * 0.587 + rgb[..., 2] * 0.114
    red_field = np.clip(((rgb[..., 0] - rgb[..., 1]) - 70) / 60, 0, 1) * np.clip((235 - lum[..., None][..., 0]) / 80, 0, 1)
    red_field[: 410 - y0, :] = 0
    red_loops, red_mask = to_svg_loops(red_field, min_area=60)

    pts = np.vstack([l for l in ink_loops + red_loops])
    minx, miny = np.floor(pts.min(axis=0)) - 2
    maxx, maxy = np.ceil(pts.max(axis=0)) + 2
    ink_d = ''.join(path_d(l - (minx, miny)) for l in ink_loops)
    red_d = ''.join(path_d(l - (minx, miny)) for l in red_loops)
    w, h = fmt(maxx - minx), fmt(maxy - miny)
    paths = (f'<path class="wordmark-under" fill="currentColor" fill-rule="nonzero" d="{red_d}"/>'
             f'<path class="wordmark-ink" fill="currentColor" fill-rule="nonzero" d="{ink_d}"/>')
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">{paths}</svg>\n'
    # The cover inlines the wordmark so CSS can colour it per theme (an <img> cannot inherit colour).
    module = ('// GENERATED from assets/wordmark-brush.svg by the trace script named in DESIGN.md. Do not edit.\n'
              f"export const WORDMARK='<svg class=\"wordmark\" viewBox=\"0 0 {w} {h}\" width=\"{w}\" height=\"{h}\" "
              f'aria-hidden="true" focusable="false">{paths}</svg>\';\n')
    OUT.write_text(svg, encoding='utf-8')
    (ROOT / 'app' / 'wordmark.js').write_text(module, encoding='utf-8')
    print('ink loops', len(ink_loops), 'points', sum(len(l) for l in ink_loops),
          '| red loops', len(red_loops), 'points', sum(len(l) for l in red_loops))
    print('viewBox', minx, miny, maxx - minx, maxy - miny, '| bytes', len(svg.encode()))
if __name__ == '__main__':
    sys.exit(main())

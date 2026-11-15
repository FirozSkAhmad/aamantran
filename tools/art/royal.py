"""Prepares the owner's eight palace photographs (art/palace/) for Royal Courtyard
(engagement-royal/art/). Run it again whenever a picture is replaced:

    python tools/art/royal.py

What it makes, and why:

- Each picture follows from the one before it (the owner made them in Gemini, each
  from the last), so they line up. This finds exactly how (feature matching, SIFT): the
  door frame 3 shows close is frame 2's door, 1.5 times larger; the gate frame 5 shows
  close is in frame 4's courtyard, 1.7 times larger. The scene flies from one to the
  next at those measures, so nothing jumps. (Frame 7 has too few sharp details to
  match, its garden is soft on purpose; it was measured by hand, from the arch.)
- flowers.webp: frame 1's flowers alone. Frames 1 and 2 are the same entrance with and
  without them, so where they differ is the flowers; frame 1's pixels there, see-through
  everywhere else. The scene slides them apart.
- doors.webp, gates.webp: the closed doors of frame 3 and gates of frame 5, cut out
  where frames 3/4 and 5/6 differ. The scene swings them open on their hinges, in
  perspective, onto courtyard.webp and garden.webp: what lies behind them, cut out of
  frames 4 and 6 the same way. Everywhere else frames 3 and 5 are kept, so nothing
  outside the doorway changes as the doors open.
- petals.webp: frame 8's petals, lifted off its green screen (green spill removed from
  their edges) and packed one to a cell, for the petals that fall on the card.
- royal.json: the measures: where each picture sits inside the one before, the hinges
  and the seams.

Needs numpy, pillow, scipy and opencv (pip install numpy pillow scipy opencv-python-headless).
"""
import json
import os

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, 'art', 'palace')
OUT = os.path.join(ROOT, 'engagement-royal', 'art')
W, H = 941, 1672  # every picture is drawn at this size (two came a pixel or two short)
Q = 84  # webp quality: indistinguishable on a phone, about a tenth of the png


def load(n):
    im = cv2.imread(os.path.join(SRC, f'palace-{n}.png'), cv2.IMREAD_COLOR)
    return cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA)


def similarity(a, b, mask_a=None, mask_b=None):
    """The scale and shift that lay picture b onto picture a (rotation ignored: none was found)."""
    det = cv2.SIFT_create(6000)
    ka, da = det.detectAndCompute(cv2.cvtColor(a, cv2.COLOR_BGR2GRAY), mask_a)
    kb, db = det.detectAndCompute(cv2.cvtColor(b, cv2.COLOR_BGR2GRAY), mask_b)
    good = [x for x, y in cv2.BFMatcher().knnMatch(db, da, k=2) if x.distance < 0.75 * y.distance]
    pb = np.float32([kb[g.queryIdx].pt for g in good])
    pa = np.float32([ka[g.trainIdx].pt for g in good])
    M, inl = cv2.estimateAffinePartial2D(pb, pa, method=cv2.RANSAC, ransacReprojThreshold=4, maxIters=20000, confidence=0.999)
    s = float(np.hypot(M[0, 0], M[1, 0]))
    return {'s': round(s, 5), 'x': round(float(M[0, 2]), 2), 'y': round(float(M[1, 2]), 2), 'agree': int(inl.sum())}


def box(x0, y0, x1, y1):
    m = np.zeros((H, W), np.uint8)
    m[int(y0 * H):int(y1 * H), int(x0 * W):int(x1 * W)] = 255
    return m


def changed(a, b, threshold=26):
    """Where two pictures of the same place differ: one solid, soft-edged region."""
    d = np.abs(cv2.GaussianBlur(a, (0, 0), 2).astype(np.float32) - cv2.GaussianBlur(b, (0, 0), 2).astype(np.float32)).mean(2)
    m = ndi.binary_opening(d > threshold, iterations=2)
    lab, n = ndi.label(m)
    if n > 1:  # the biggest piece, and anything large beside it
        sizes = ndi.sum(m, lab, range(1, n + 1))
        m = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s > 0.02 * sizes.max()])
    m = ndi.binary_closing(m, iterations=8)
    return ndi.binary_fill_holes(m)


def opening(a, b, material, limit=None):
    """A doorway or gateway: where the closed and open pictures differ, made solid and
    symmetrical (the doors are a mirrored pair), with a soft edge. `material` picks the
    doors' own pixels (the wood, the gold): the cut stops where they stop, so the floor in
    front (whose reflections differ too) never swings with them."""
    m = changed(a, b)
    own = material(a.astype(int))
    rows = np.where(own.mean(1) > 0.25)[0]
    cols = np.where(own.mean(0) > 0.25)[0]
    m[: rows.min()] = False
    m[rows.max() + 1:] = False
    m[:, : cols.min()] = False
    m[:, cols.max() + 1:] = False
    if limit:  # measured by eye where the material test can't tell (gold lattice, gold-lit floor)
        x0, y1 = limit
        m[:, :x0] = False
        m[:, W - x0:] = False
        m[y1:] = False
    m = m | m[:, ::-1]  # mirror: the doorway is symmetrical about the picture's centre line
    # the opening's outline, row by row, so an inner gap (a dark lattice hole that
    # matched) never stays behind
    filled = np.zeros_like(m)
    for y in range(H):
        xs = np.where(m[y])[0]
        if len(xs) > 4:
            filled[y, xs.min():xs.max() + 1] = True
    return filled


def soft(m, px=1.5):
    return np.clip(ndi.gaussian_filter(m.astype(np.float32), px), 0, 1)


def save_rgba(bgr, alpha, name, crop=None):
    rgba = np.dstack([cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB), (alpha * 255).astype(np.uint8)])
    if crop:
        x0, y0, x1, y1 = crop
        rgba = rgba[y0:y1, x0:x1]
    Image.fromarray(rgba, 'RGBA').save(os.path.join(OUT, name), quality=Q, method=6, alpha_quality=90)


def save_rgb(bgr, name):
    Image.fromarray(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)).save(os.path.join(OUT, name), quality=Q, method=6)


def extent(m):
    ys, xs = np.where(m > 0.5)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def petals(path):
    """Frame 8: the petals, each cut off the green screen into its own cell."""
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    green = g - np.maximum(r, b)  # how green each pixel is, over its other colours
    alpha = np.clip(1 - (green - 40) / 120, 0, 1)
    alpha = ndi.gaussian_filter(alpha, 0.6)
    # the green that clings to each petal's edge: take it back to the petal's own colour
    g2 = np.minimum(g, np.maximum(r, b) + 6)
    rgb = np.dstack([r, g2, b])
    lab, n = ndi.label(alpha > 0.5)
    sizes = ndi.sum(alpha > 0.5, lab, range(1, n + 1))
    cells = []
    CELL = 160
    keep = [i + 1 for i, s in enumerate(sizes) if s > 1500]
    cols = 6
    rows = -(-len(keep) // cols)
    atlas = np.zeros((rows * CELL, cols * CELL, 4), np.uint8)
    slices = ndi.find_objects(lab)
    for k, i in enumerate(keep):
        sl = slices[i - 1]
        y0, y1, x0, x1 = sl[0].start - 4, sl[0].stop + 4, sl[1].start - 4, sl[1].stop + 4
        y0, x0 = max(0, y0), max(0, x0)
        a = alpha[y0:y1, x0:x1] * (ndi.binary_dilation(lab[y0:y1, x0:x1] == i, iterations=4))
        piece = np.dstack([rgb[y0:y1, x0:x1], a * 255]).astype(np.uint8)
        h, w = piece.shape[:2]
        f = (CELL - 8) / max(h, w)
        piece = np.asarray(Image.fromarray(piece, 'RGBA').resize((max(1, int(w * f)), max(1, int(h * f))), Image.LANCZOS))
        cy, cx = (k // cols) * CELL + (CELL - piece.shape[0]) // 2, (k % cols) * CELL + (CELL - piece.shape[1]) // 2
        atlas[cy:cy + piece.shape[0], cx:cx + piece.shape[1]] = piece
        cells.append([(k % cols) * CELL, (k // cols) * CELL, CELL, CELL])
    Image.fromarray(atlas, 'RGBA').save(os.path.join(OUT, 'petals.webp'), quality=88, method=6, alpha_quality=95)
    return {'cell': CELL, 'count': len(keep), 'cols': cols}


def main():
    os.makedirs(OUT, exist_ok=True)
    F = {n: load(n) for n in range(1, 8)}
    centre = box(0.22, 0.2, 0.78, 0.75)

    # frame 2, laid exactly onto frame 1 (it came out 21 px higher)
    m12 = similarity(F[1], F[2], centre, centre)
    M = np.float32([[m12['s'], 0, m12['x']], [0, m12['s'], m12['y']]])
    F2 = cv2.warpAffine(F[2], M, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    save_rgb(F2, 'entrance.webp')

    # The flowers: where frame 1 differs from frame 2. Two corrections:
    # - Between the flowers frame 1 shows its own steps, and frame 2's steps are not
    #   quite the same, so they differ a little too; there only a strong difference (a
    #   flower against marble) counts, or the steps would slide away with the flowers.
    # - A cream rose against cream marble differs only a little; along the edges, where
    #   the flowers are, gaps inside the flower masses are closed up.
    d = np.abs(cv2.GaussianBlur(F[1], (0, 0), 2).astype(np.float32) - cv2.GaussianBlur(F2, (0, 0), 2).astype(np.float32)).mean(2)
    fl = changed(F[1], F2, threshold=22)
    steps = np.zeros((H, W), bool)
    steps[int(0.74 * H):int(0.86 * H), int(0.2 * W):int(0.8 * W)] = True
    fl[steps] = (d > 48)[steps]
    edge = np.ones((H, W), bool)
    edge[int(0.16 * H):int(0.86 * H), int(0.2 * W):int(0.8 * W)] = False
    # (the picture's own border counts as flower, so a rose cut by the edge is closed in too)
    closed = ndi.binary_fill_holes(np.pad(ndi.binary_closing(fl, iterations=22), 1, constant_values=True))[1:-1, 1:-1]
    fl = np.where(edge, closed, fl)
    # The two vases beside the doors belong to the palace and stay behind: around them,
    # as on the steps, only a strong difference counts (a flower passing in front).
    for x0, x1 in ((0.04, 0.24), (0.76, 0.96)):
        vase = np.zeros((H, W), bool)
        vase[int(0.5 * H):int(0.78 * H), int(x0 * W):int(x1 * W)] = True
        fl[vase] = (d > 48)[vase] & changed(F[1], F2, threshold=22)[vase]
    fl = ndi.binary_dilation(fl, iterations=3)
    save_rgba(F[1], soft(fl, 2.5), 'flowers.webp')

    # the doors and what lies behind them
    # (OpenCV's pictures are blue, green, red)
    wood = lambda p: (p[..., 2] > 80) & (p[..., 2] < 215) & (p[..., 1] < 125) & (p[..., 0] < 95) & (p[..., 2] - p[..., 0] > 55)
    gold = lambda p: (p[..., 2] > 195) & (p[..., 1] > 135) & (p[..., 0] < 125) & (p[..., 2] - p[..., 0] > 90)
    door = opening(F[3], F[4], wood)
    dx0, dy0, dx1, dy1 = extent(door)
    save_rgb(F[3], 'doors-closed.webp')
    save_rgba(F[3], soft(door), 'doors.webp', (dx0, dy0, dx1, dy1))
    save_rgba(F[4], soft(ndi.binary_dilation(door, iterations=2)), 'courtyard.webp', (dx0, dy0, dx1, dy1))

    # the gates and the garden behind them
    # (the floor before the gates is lit gold too, so the gates' foot is given: 1495 px,
    # and their sides, 268 px in from each edge)
    gate = opening(F[5], F[6], gold, limit=(268, 1495))
    gx0, gy0, gx1, gy1 = extent(gate)
    save_rgb(F[5], 'gate-closed.webp')
    save_rgba(F[5], soft(gate), 'gates.webp', (gx0, gy0, gx1, gy1))
    save_rgba(F[6], soft(ndi.binary_dilation(gate, iterations=2)), 'garden.webp', (gx0, gy0, gx1, gy1))

    save_rgb(F[7], 'arch.webp')

    # where each picture sits in the one before (frame 3's door in frame 2's, and so on)
    m23 = similarity(F2, F[3])
    m45 = similarity(F[4], F[5], box(0.08, 0.1, 0.92, 0.9))
    # frame 7, measured by hand: its arch's inner opening (140 to 800 px across, its
    # crown at 150) is the gateway of frame 6 (275 to 665, crown at 750)
    m67 = {'s': 0.61, 'x': 183.0, 'y': 656.0, 'agree': 0}

    info = {
        'size': [W, H],
        'flights': {'entrance-door': m23, 'courtyard-gate': m45, 'garden-arch': m67},
        'doors': {'box': [dx0, dy0, dx1, dy1], 'seam': W / 2},
        'gates': {'box': [gx0, gy0, gx1, gy1], 'seam': W / 2},
        # frame 7's arch: its pillars' inner edges, the crown of the opening, where its curve meets the pillars
        'arch': {'left': 140 / W, 'right': 800 / W, 'apex': 150 / H, 'spring': 560 / H},
        'petals': petals(os.path.join(SRC, 'palace-8.png')),
    }
    with open(os.path.join(OUT, 'royal.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump(info, f, indent=1)
    for k, v in info['flights'].items():
        print(k, v)
    print('doors', info['doors'], 'gates', info['gates'], 'petals', info['petals'])
    for f in sorted(os.listdir(OUT)):
        print(f'  {f:20s} {os.path.getsize(os.path.join(OUT, f)) // 1024} KB')


if __name__ == '__main__':
    main()

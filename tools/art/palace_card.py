"""Finishes the arch that holds the card in Palace Courtyard (engagement-palace/art/).

The owner's report (15 Nov 2026): the card's edge in the arch was uneven, at the arch and
beside the flower pots. The cause: the hole in the palace wall's picture
(royalWall-detail.webp) had been cut to the golden gate's outline, which does not follow
the carved stone rib around it. A band of the gate's orange glow was left between them,
wider in some places than others, and beside the pots the edge was speckled.

    python tools/art/palace_card.py

It reads the wall as it first was (art/palace/royalWall-detail.webp, not deployed) and
writes the finished one into the template, so it can be run again safely. What it does:

1. Recuts the arch of the hole to the stone: it grows through the orange band (strongly
   coloured, bright) until it meets the pale rib, then is made symmetrical and smooth.
2. Gives the whole opening one clean, slightly soft edge. Down the jambs, beside the
   pots, the old edge was speckled with stray red and half see-through pixels where
   the roses touch it. (The picture the wall was made from, royalWall-six-domes.png, is
   a different drawing of the pots, so their roses can't be taken from it.)
   Then the golden gates (royalLeaves.webp): only they may swing, so the pale face of
   the arch's inner frame round their lattice moves into the stone, carried in evenly
   from its edge, and the gates' gold is grown out to meet it with no gap.
3. Bakes the card's ground, cardWash.webp, to that exact outline: the ivory wash; a soft
   warm shadow just inside the stone, so the card reads as set back into the arch. It
   fades out towards the floor, where the garden shows through.

Needs numpy, pillow and scipy.
"""
import os

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ART = os.path.join(ROOT, 'engagement-palace', 'art')
# the card's plane in stage.js, in the wall picture's pixels: 2.56 gate half-widths wide
# and 1.09 gate heights tall, standing on the wall's bottom edge, about its centre line
GATE_W, GATE_H = 405, 731
PLANE_W, PLANE_H = 1.28 * GATE_W, 1.09 * GATE_H
SCALE = 2  # the ground is baked at twice the wall's pixels: it is seen close


def disk(n):
    return np.hypot(*np.mgrid[-n:n + 1, -n:n + 1]) <= n


def main():
    # (always from the wall as it first was, kept beside the owner's other pictures, so
    # running this twice never cuts twice)
    wall = Image.open(os.path.join(ROOT, 'art', 'palace', 'royalWall-detail.webp')).convert('RGBA')
    W, H = wall.size
    A = np.asarray(wall).astype(np.float32).copy()
    cx = W // 2
    # work in a window round the opening
    x0, x1, y0 = cx - 330, cx + 330, 700
    P = A[y0:H, x0:x1]
    r, g, b, a = P[..., 0], P[..., 1], P[..., 2], P[..., 3]
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    sat = (mx - mn) / np.maximum(mx, 1)
    hole = a < 128

    # 1. grow through the orange band to the pale stone rib
    band = (ndi.gaussian_filter(sat, 1.5) > 0.44) & (mx > 205)
    apex = np.where(hole[:, hole.shape[1] // 2])[0].min()
    band[: apex - 6] = False  # (nothing above the arch's point: the finial's notch is orange too)
    # Only the arch is recut. Below it the opening's sides are already the straight stone
    # jambs, and the pots' roses lean on them: growing there would eat into the roses.
    half = hole.sum(1) / 2
    jambs = int(np.argmax(half >= half.max() - 2)) + 10
    band[jambs:] = False
    grown = hole.copy()
    for _ in range(40):
        nxt = ndi.binary_dilation(grown) & (band | grown)
        if (nxt == grown).all():
            break
        grown = nxt
    grown |= grown[:, ::-1]
    grown = ndi.binary_fill_holes(ndi.binary_opening(ndi.binary_closing(grown, structure=disk(5)), structure=disk(7)))
    grown |= ndi.binary_dilation(hole, iterations=2)  # the thin pale halo down the sides
    grown = ndi.binary_dilation(grown, iterations=2)  # and the last slivers of orange on the rib
    # A smooth outline (owner's ask: smooth, not stepped). The opening is blurred into a
    # soft field whose half-way line is the new edge; each pixel's coverage then comes
    # from how far it lies from that line (the field's value over its slope), so the
    # curves of the scallops are drawn anti-aliased, as a vector shape would be.
    field = ndi.gaussian_filter(grown.astype(np.float32), 3.5)
    gy, gx = np.gradient(field)
    dist = (field - 0.5) / np.maximum(np.hypot(gx, gy), 1e-3)  # in pixels, + inside the opening
    open_ = np.clip(0.5 + dist / 1.2, 0, 1)
    # The opening never reaches past the golden gates' own rectangle (405 x 731 pixels,
    # on the wall's centre line, standing on its foot): a pixel wider, at the sides or the
    # tip, and the scene behind showed as a hairline beside the closed gates.
    gx0 = int(round(cx + 0.5 - GATE_W / 2)) - x0
    gy0 = H - GATE_H - y0
    room = np.zeros_like(open_)
    room[gy0 + 2:, gx0 + 2:gx0 + GATE_W - 2] = 1
    open_ = np.minimum(open_, ndi.gaussian_filter(room, 0.8))
    alpha = 1 - open_
    # where the wall closes over what used to be opening, it takes the stone beside it
    was = P[..., 3] < 128
    _, (iy, ix) = ndi.distance_transform_edt(was, return_indices=True)
    fill = was & (alpha > 0.02)
    for c in range(3):
        P[..., c] = np.where(fill, P[..., c][iy, ix], P[..., c])
    P[..., 3] = np.where(ndi.binary_dilation(open_ > 0.5, iterations=6) | fill, alpha * 255, P[..., 3])

    # 2. The golden gates. They are their own picture (royalLeaves.webp, the gate's
    # 405 x 731 pixels of the wall) so that they can swing, and only they may swing (owner's
    # report: the gates "pulled the frame's edges" with them). The picture holds more than
    # the gates: round their lattice and its dark gold moulding lies the scalloped face of
    # the arch's inner frame, pale where it meets the stone. Closed, that face reads as the
    # arch. So the stone takes it over and the gates keep only their gold.
    assert gx0 >= 0 and gy0 >= 0
    gate = (slice(gy0, gy0 + GATE_H), slice(gx0, gx0 + GATE_W))  # the gates' place in the window
    leaves = Image.open(os.path.join(ROOT, 'art', 'palace', 'royalLeaves.webp')).convert('RGBA')
    L = np.asarray(leaves.resize((GATE_W, GATE_H), Image.LANCZOS)).astype(np.float32)
    cover = open_[gate].copy()
    inside = cover >= 0.5

    # The face, as the picture has it: spread in from the stone over everything lighter
    # than the moulding. Only the right half is traced (on the left the moulding has a
    # break and the spread leaked into the lattice) and mirrored.
    lmx = np.maximum(np.maximum(L[..., 0], L[..., 1]), L[..., 2])
    lsat = (lmx - np.minimum(np.minimum(L[..., 0], L[..., 1]), L[..., 2])) / np.maximum(lmx, 1)
    dark = (ndi.gaussian_filter(lmx, 0.8) < 175) & (L[..., 3] > 200)
    reach = ndi.distance_transform_edt(inside) <= 45
    traced = ~inside
    for _ in range(80):
        nxt = ndi.binary_dilation(traced) & ((~dark & reach) | traced)
        if (nxt == traced).all():
            break
        traced = nxt
    traced &= inside
    mid = GATE_W // 2
    traced[:, :mid] = traced[:, mid + 1:][:, ::-1]
    # (and the pale lip at the picture's own edge, down the sides too)
    traced |= (ndi.distance_transform_edt(L[..., 3] > 128) < 7) & (lsat < 0.55)

    # The stone's new edge is not that trace, which is ragged at the cusps, but the stone's
    # own edge carried in evenly: 17 pixels round the arch, where the face is widest, and
    # 4 down the straight sides, so it runs parallel to the scallops, smooth and even.
    depth = ndi.distance_transform_edt(inside)
    t = np.clip((190 - np.arange(GATE_H)) / 50, 0, 1)
    reachIn = (4 + 13 * t * t * (3 - 2 * t))[:, None]
    solid = ndi.gaussian_filter(((depth < reachIn) | ~inside).astype(np.float32), 1.2)
    gy, gx = np.gradient(solid)
    solid = np.clip(0.5 + (solid - 0.5) / np.maximum(np.hypot(gx, gy), 1e-3) / 1.2, 0, 1)
    shut = np.minimum(cover, 1 - solid)  # the gates' outline
    part = cover - shut  # how much of each pixel the stone now fills

    # The gates' gold, out to their outline and over whatever of the face is left on them
    # (where the face reaches deeper than the stone now does), from the moulding inside it.
    gold = (L[..., 3] > 200) & ~traced
    src = ndi.binary_erosion(gold, iterations=2)
    _, (iy, ix) = ndi.distance_transform_edt(~src, return_indices=True)
    grow = (shut > 0.02) & ~gold
    # (copied straight out, each pixel from its nearest, it showed streaks; a little blur
    # along it makes it read as a plain gold edge)
    soft = np.stack([ndi.gaussian_filter(L[..., c][iy, ix], 2.2) for c in range(3)], -1)
    for c in range(3):
        L[..., c] = np.where(grow, soft[..., c], L[..., c])

    # The stone carried in: its colour from the rib beside it, a few pixels back from its
    # edge (the edge's own soft pixels are part see-through), softened the same way.
    Pg = P[gate]
    rib = ndi.binary_erosion(cover < 0.02, iterations=3)
    _, (iy, ix) = ndi.distance_transform_edt(~rib, return_indices=True)
    stoneCol = np.stack([ndi.gaussian_filter(Pg[..., c][iy, ix], 2.5) for c in range(3)], -1)
    keep = Pg[..., 3] / 255
    lay = np.maximum(keep + part, 1e-4)
    for c in range(3):
        Pg[..., c] = np.where(part > 0.002, (Pg[..., c] * keep + stoneCol[..., c] * part) / lay, Pg[..., c])
    Pg[..., 3] = np.where(part > 0.002, np.minimum(keep + part, 1) * 255, Pg[..., 3])
    A[y0:H, x0:x1] = P
    Image.fromarray(A.astype(np.uint8), 'RGBA').save(os.path.join(ART, 'royalWall-detail.webp'), quality=92, method=6)
    open_[gate] = shut
    stone = open_ > 0.5

    # The gates: their outline and one pixel more, under the frame's soft edge (they stand
    # just in front of the wall, and stopping exactly at its edge left a hairline of the
    # scene behind showing through). Nothing of them lies over the stone.
    L[..., 3] = ndi.grey_dilation(shut, size=(3, 3)) * 255
    Image.fromarray(L.astype(np.uint8), 'RGBA').save(os.path.join(ART, 'royalLeaves.webp'), quality=92, method=6, alpha_quality=95)
    print('gates: gold grown over', int(grow.sum()), 'pixels; the stone carried in over', int((part > 0.5).sum()))

    # 3. the card's ground, to the same outline
    px0 = cx + 0.5 - PLANE_W / 2
    py0 = H - PLANE_H
    w2, h2 = int(round(PLANE_W * SCALE)), int(round(PLANE_H * SCALE))
    full = np.zeros((H, W), bool)
    full[y0:H, x0:x1] = stone
    # the opening at the ground's own size (the stone is whatever is not the opening)
    op = Image.fromarray((full * 255).astype(np.uint8)).transform((w2, h2), Image.AFFINE, (1 / SCALE, 0, px0, 0, 1 / SCALE, py0), Image.BICUBIC)
    inside = np.asarray(op, np.float32) / 255 > 0.5
    # how far each point is from the stone (not from the floor: the opening stands open at its foot)
    d = ndi.distance_transform_edt(np.pad(inside, ((0, 200), (0, 0)), mode='edge'))[:h2] / SCALE  # in wall pixels
    yy, xx = np.mgrid[0:h2, 0:w2].astype(np.float32)
    u, v = xx / w2, yy / h2
    # the wash: fullest round the names, a little thinner towards the edges
    rr = np.hypot((u - 0.5) * 1.05, (v - 0.44) * 0.9)
    wash = 0.78 - 0.16 * np.clip(rr / 0.55, 0, 1) ** 2
    layers = [((255, 251, 244), wash)]
    # the stone's shadow on the card, deepest at the edge
    layers.append(((122, 84, 40), 0.30 * np.exp(-d / 9.0)))
    # (no rules drawn on it: a double gold line along the scallops was tried, and the
    # owner preferred the stone's edge alone)
    pre = np.zeros((h2, w2, 3), np.float32)  # colour times alpha, so see-through layers mix truly
    al = np.zeros((h2, w2), np.float32)
    for colour, k in layers:  # each over the last
        k = np.clip(k, 0, 1)
        for c in range(3):
            pre[..., c] = pre[..., c] * (1 - k) + colour[c] * k
        al = al + k * (1 - al)
    rgb = pre / np.maximum(al, 1e-4)[..., None]
    # it fades towards the floor, where the garden's path shows through, and has no edge
    # of its own anywhere: outside the opening it lies behind the stone
    foot = np.clip((1 - v) / 0.2, 0, 1) ** 1.3
    al *= foot
    al = np.clip(al + (np.random.default_rng(3).random(al.shape) - 0.5) / 255, 0, 1)  # (a grain's worth, so the soft fade never bands)
    Image.fromarray(np.dstack([rgb, al * 255]).astype(np.uint8), 'RGBA').save(os.path.join(ART, 'cardWash.webp'), quality=90, method=6, alpha_quality=95)
    print('opening recut; ground', (w2, h2))
    for f in ('royalWall-detail.webp', 'cardWash.webp'):
        print(f' {f}: {os.path.getsize(os.path.join(ART, f)) // 1024} KB')


if __name__ == '__main__':
    main()

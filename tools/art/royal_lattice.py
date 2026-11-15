"""Trace the openings in the approved gold artwork for the modeled gate leaves."""
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image


def trace_openings(rgba):
    r, g, b, opacity = rgba.astype(np.int16).transpose(2, 0, 1)
    plate = np.pad((opacity > 200).astype(np.uint8), 1)
    distance = cv2.distanceTransform(plate, cv2.DIST_L2, 5)[1:-1, 1:-1]
    bright = (g >= 193) & ((b >= 115) | ((r - g) <= 42))

    # The artwork includes a band of shaded garden behind the grille. There,
    # real openings are the dark recesses between the brighter metal bars.
    green = rgba[:, :, 1].copy()
    ambient = cv2.GaussianBlur(green, (0, 0), 11)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17))
    recess = cv2.morphologyEx(green, cv2.MORPH_BLACKHAT, kernel)
    rows = np.arange(rgba.shape[0])[:, None]
    shaded = (rows > 690) & (rows < 1187) & (ambient < 176)
    dark = shaded & (recess >= 18) & (((r - b) < 131) | (g < 136))

    clear = (bright | dark) & (distance > 26)
    cross = cv2.getStructuringElement(cv2.MORPH_CROSS, (3, 3))
    clear = cv2.morphologyEx(clear.astype(np.uint8), cv2.MORPH_OPEN, cross)
    contours, _ = cv2.findContours(clear, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    result = []
    for contour in contours:
        area = cv2.contourArea(contour)
        if not 6 <= area <= 550:
            continue
        polygon = cv2.approxPolyDP(contour, 0.92, True).reshape(-1, 2)
        if len(polygon) >= 3:
            result.append(polygon.reshape(-1).tolist())
    return result


def main():
    art = Path(__file__).resolve().parents[2] / "engagement-palace" / "art"
    pixels = np.asarray(Image.open(art / "royalLeaves-arch.webp").convert("RGBA"))
    height, width, _ = pixels.shape
    half = width // 2
    leaves = [trace_openings(pixels[:, :half]), trace_openings(pixels[:, half:])]
    model = {"width": half, "height": height, "leaves": leaves}
    (art / "royalLattice.json").write_text(json.dumps(model, separators=(",", ":")), encoding="utf-8")
    print("Pierced openings per leaf:", *(len(leaf) for leaf in leaves))


if __name__ == "__main__":
    main()


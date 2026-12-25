"""Build in-memory orthographic input tensors from our existing contact sheet."""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
LAB = ROOT / 'dist/lab'
OUT = ROOT / 'art/shell-lab'
OUT.mkdir(parents=True, exist_ok=True)


def views():
    rgb = np.asarray(Image.open(ROOT/'art/concepts/shell-turnaround.png').convert('RGB'))
    # The illustrated side faces left, as in Hunyuan's example assets/example_mv_images/1.
    for key, (a, b) in zip(('front', 'left', 'back'), ((0, .339), (.345, .656), (.66, 1))):
        arr = rgb[:, round(a * rgb.shape[1]):round(b * rgb.shape[1])]
        # Suppress drafting rules and the paper outside the creature. Keep the original
        # RGB values and fine holes between appendages; pass the mask to the MV encoder.
        mask = np.uint8((arr.min(axis=2) < 172) | (np.ptp(arr, axis=2) > 42))
        mask[round(.934 * len(mask)):] = 0
        mask[:round(.043 * len(mask))] = 0
        mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
        n, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
        keep = stats[:, 4] >= 80
        keep[0] = False
        alpha = np.uint8(keep[labels]) * 255
        yield key, Image.fromarray(np.dstack((arr, alpha)))


if __name__ == '__main__':
    for key, img in views():
        print(key, img.size, img.getbbox(), np.mean(np.asarray(img)[..., 3] > 0))


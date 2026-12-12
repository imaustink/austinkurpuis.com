# Builds public/assets/moon.bin, the heightfield under the hero.
#
# Source: LRO LOLA LDEM_16, the Moon's elevation at 16 pixels per degree
# (~1.9 km), from NASA's Planetary Data System. Only the band of latitudes
# around the equator is fetched, by HTTP range request (~3.7 MB).
#
# Output: ROWS x COLS uint8, row-major. Rows step in longitude away from the
# viewer (row 0 is nearest), columns step in latitude across the view. The
# values are local relief (craters and ridges, not the large maria), scaled so
# 0..255 covers the 0.5th..99.5th percentile of the whole equatorial loop.
# Lone one-cell pits and peaks are clamped to their neighbours.
#
#   uv run --no-project --with numpy python scripts/moon.py

import subprocess
import sys
from pathlib import Path

import numpy as np

URL = ("https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/"
       "data/lola_gdr/cylindrical/img/ldem_16.img")
SAMPLES = 360 * 16                 # one line = all longitudes, int16 LSB, x 0.5 m
LINES = range(1269, 1590)          # latitudes +10.6 .. -9.3
ROWS, COLS = 128, 160

OUT = Path(__file__).resolve().parent.parent / "public" / "assets" / "moon.bin"


def fetch():
    first, last = LINES[0] * SAMPLES * 2, (LINES[-1] + 1) * SAMPLES * 2 - 1
    # curl rather than urllib: it uses the system's certificates
    body = subprocess.run(["curl", "-fsSL", "-r", f"{first}-{last}", URL],
                          check=True, capture_output=True).stdout
    assert len(body) == len(LINES) * SAMPLES * 2, "server ignored the range request"
    return np.frombuffer(body, dtype="<i2").reshape(len(LINES), SAMPLES).astype(np.float64) * 0.5


def box_blur(a, k):
    # separable box blur, three passes (close to a gaussian); longitude wraps
    for _ in range(3):
        a = sum(np.roll(a, s, axis=0) for s in range(-k, k + 1)) / (2 * k + 1)
        pad = np.pad(a, ((0, 0), (k, k)), mode="reflect")
        a = sum(pad[:, k + s: k + s + a.shape[1]] for s in range(-k, k + 1)) / (2 * k + 1)
    return a


def despike(a, tol):
    # single-cell pits and peaks (lone bad samples): clamp each cell to within
    # tol of its eight neighbours. The search finds the lowest cell, and on a
    # lone pit its marker would sit on a dot hanging below the surface.
    # Edges reflect, as the page mirrors the patch.
    p = np.pad(a, 1, mode="reflect")
    nb = np.stack([p[1 + dr: 1 + dr + a.shape[0], 1 + di: 1 + di + a.shape[1]]
                   for dr in (-1, 0, 1) for di in (-1, 0, 1) if dr or di])
    return np.clip(a, nb.min(0) - tol, nb.max(0) + tol)


def main():
    moon = fetch().T                                   # longitude x latitude
    moon = np.roll(moon, -int(23.473 * 16), axis=0)    # start at Tranquility Base
    moon = moon - box_blur(moon, 6)                    # local relief
    r, c = moon.shape[0] // 2 * 2, moon.shape[1] // 2 * 2
    moon = moon[:r, :c].reshape(r // 2, 2, c // 2, 2).mean(axis=(1, 3))   # 2x2 average
    lo, hi = np.percentile(moon, [0.5, 99.5])
    moon = np.clip((moon - lo) / (hi - lo), 0, 1)
    patch = despike(moon[260:260 + ROWS, :COLS], 0.06)
    OUT.write_bytes(np.round(patch * 255).astype(np.uint8).tobytes())
    print(f"wrote {OUT} ({ROWS}x{COLS}, {OUT.stat().st_size} bytes)", file=sys.stderr)


if __name__ == "__main__":
    main()

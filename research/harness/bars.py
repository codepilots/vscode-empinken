#!/usr/bin/env python3
"""Pixel-level check for the probe's left bars (exact category colours, tolerance 4).
usage: bars.py IMG.png [min_height_px]
Prints vertical runs (>= min_height) of each category colour, with x-range and y-range (screenshot px)."""
import sys
from PIL import Image
import os
# probe.js (v1) used these hex colours; cue.js (v2) uses the contributed --vscode-empinken-*Icon theme colours (dark default below).
PROBE = {'activity': (0x2b, 0x7b, 0xd6), 'solution': (0x2e, 0x9e, 0x4f), 'learner': (0xd4, 0xa0, 0x17), 'tutor': (0xd6, 0x40, 0x9f)}
ICON_DARK = {'activity': (0xad, 0xd8, 0xe6), 'solution': (0x90, 0xee, 0x90), 'learner': (0xff, 0xff, 0xe0), 'tutor': (0xff, 0xb6, 0xc1)}
COL = {'probe': PROBE, 'dark': ICON_DARK}[os.environ.get('BARS', 'dark')]

def runs(path, minh=40, tol=4):
    im = Image.open(path).convert('RGB'); W, H = im.size; px = im.load()
    out = []
    for name, c in COL.items():
        cols = {}
        for x in range(W):
            y = 0
            while y < H:
                p = px[x, y]
                if all(abs(p[i] - c[i]) <= tol for i in range(3)):
                    y0 = y
                    while y < H and all(abs(px[x, y][i] - c[i]) <= tol for i in range(3)): y += 1
                    if y - y0 >= minh: cols.setdefault((y0, y), []).append(x)
                else: y += 1
        for (y0, y1), xs in sorted(cols.items(), key=lambda kv: kv[0]):
            out.append((name, min(xs), max(xs), y0, y1))
    return sorted(out, key=lambda r: r[3])

if __name__ == '__main__':
    for r in runs(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 40):
        print('%-9s x=%d-%d y=%d-%d (h=%d)' % (r[0], r[1], r[2], r[3], r[4], r[4] - r[3]))

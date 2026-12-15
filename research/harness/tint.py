#!/usr/bin/env python3
"""Colour-run scanner: tint.py IMG x1,x2,... [min_run_px]
For each x, walk down the screenshot and print runs of constant colour (>= min_run_px tall, default 12) as '#rrggbb y0-y1'.
Used to measure which rows/columns a decoration actually colours (no model involved)."""
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB'); W, H = im.size; px = im.load()
xs = [int(v) for v in sys.argv[2].split(',')]; minrun = int(sys.argv[3]) if len(sys.argv) > 3 else 12
def near(a, b, t=3): return all(abs(a[i] - b[i]) <= t for i in range(3))
for x in xs:
    runs = []; y = 0
    while y < H:
        c = px[x, y]; y0 = y
        while y < H and near(px[x, y], c): y += 1
        if y - y0 >= minrun: runs.append(('#%02x%02x%02x' % c, y0, y))
    print('x=%d: ' % x + '  '.join('%s %d-%d' % r for r in runs))

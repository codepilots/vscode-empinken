#!/usr/bin/env python3
"""tintrows.py IMG [x=1500]: list tinted row spans at column x (colours other than plain editor/notebook chrome)."""
import sys
from PIL import Image
im=Image.open(sys.argv[1]).convert('RGB'); x=int(sys.argv[2]) if len(sys.argv)>2 else 1500; H=im.height; px=im.load()
BG={(0x18,0x18,0x18),(0x1f,0x1f,0x1f),(0x2b,0x2b,0x2b),(0x1e,0x1e,0x1e),(0x28,0x28,0x28),(255,255,255),(0xf8,0xf8,0xf8),(0xf3,0xf3,0xf3),(0,0,0)}
runs=[];y=0
while y<H:
    c=px[x,y]; y0=y
    while y<H and px[x,y]==c: y+=1
    if c not in BG and y-y0>=6: runs.append('#%02x%02x%02x %d-%d(h%d)'%(c+(y0,y,y-y0)))
print('  '.join(runs))

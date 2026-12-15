#!/usr/bin/env python3
"""hscan.py IMG Y x0 x1 -> colour runs along row Y (all runs, min 1px)"""
import sys
from PIL import Image
im=Image.open(sys.argv[1]).convert('RGB'); y=int(sys.argv[2]); x0=int(sys.argv[3]); x1=int(sys.argv[4]); px=im.load()
runs=[]; x=x0
while x<x1:
    c=px[x,y]; s=x
    while x<x1 and px[x,y]==c: x+=1
    runs.append('#%02x%02x%02x x%d-%d'%(c+(s,x-1)))
print('  '.join(runs[:40]))

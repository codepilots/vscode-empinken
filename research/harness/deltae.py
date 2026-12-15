import sys, math, itertools
from PIL import Image
def lab(c):
    r,g,b=[(v/255)/12.92 if v/255<=0.04045 else ((v/255+0.055)/1.055)**2.4 for v in c]
    x=(0.4124*r+0.3576*g+0.1805*b)/0.95047; y=0.2126*r+0.7152*g+0.0722*b; z=(0.0193*r+0.1192*g+0.9505*b)/1.08883
    f=lambda t:t**(1/3) if t>0.008856 else 7.787*t+16/116
    return (116*f(y)-16,500*(f(x)-f(y)),200*(f(y)-f(z)))
def de(a,b): return math.dist(lab(a),lab(b))
im=Image.open(sys.argv[1]).convert('RGB'); px=im.load()
rows=[int(v) for v in sys.argv[2].split(',')]; names=['activity','solution','learner','tutor']; bgy=int(sys.argv[3])
bg=px[1500,bgy]; cols=dict(zip(names,[px[1500,y] for y in rows]))
print('bg',bg,'tints',cols)
print(' dE(tint,bg):',{n:round(de(c,bg),1) for n,c in cols.items()})
print(' min pairwise dE between categories:',min((round(de(cols[a],cols[b]),1),a,b) for a,b in itertools.combinations(names,2)))

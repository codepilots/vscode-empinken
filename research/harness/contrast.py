import json,os,re,subprocess,sys
R=os.environ.get('EMPINKEN_RESEARCH') or os.path.expanduser('~/empinken-research')
def parse(c):
    m=re.findall(r'[\d.]+',c); v=[float(x) for x in m]; return (v+[1.0])[:4] if len(v)==3 else v
def lum(rgb):
    f=lambda u:(u/255/12.92) if u/255<=0.03928 else (((u/255)+0.055)/1.055)**2.4
    return 0.2126*f(rgb[0])+0.7152*f(rgb[1])+0.0722*f(rgb[2])
def over(top,bot): a=top[3]; return [top[i]*a+bot[i]*(1-a) for i in range(3)]
def cr(a,b): la,lb=lum(a),lum(b); hi,lo=max(la,lb),min(la,lb); return (hi+0.05)/(lo+0.05)
out=subprocess.run(['python3',os.path.join(R,'cdp2.py'),'dom',open(os.path.join(R,'contrast.js')).read()],capture_output=True,text=True).stdout
for line in out.splitlines():
    if not line.startswith('['): continue
    items=json.loads(line); base=next((i for i in items if 'bodyBg' in i),None)
    if not base: continue
    eb=base['editorBg'].strip()
    bg=[int(eb[1:3],16),int(eb[3:5],16),int(eb[5:7],16),1.0] if eb.startswith('#') else parse(eb)

    for i in items:
        if 'cat' in i:
            cell=over(parse(i['bg']),bg); lab=parse(i['label'])[:3]; txt=parse(i['text'])[:3]
            print('  %-8s label/cellbg %.1f:1  body-text/cellbg %.1f:1  (editorbg %s)'%(i['cat'],cr(lab,cell),cr(txt,cell),eb))

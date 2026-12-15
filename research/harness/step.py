#!/usr/bin/env python3
"""usage: step.py LABEL '<json step>' [--settle SECONDS] [--no-shot]
Appends the step (with id=LABEL) to driver/cmd.jsonl, waits for its ack (sequential, with timeout),
settles, then captures a CDP screenshot to evidence2/LABEL.png. Prints the ack."""
import json, sys, time, os, subprocess
R = os.environ.get('EMPINKEN_RESEARCH') or os.path.expanduser('~/empinken-research')
label, raw = sys.argv[1], sys.argv[2]
settle = float(sys.argv[sys.argv.index('--settle') + 1]) if '--settle' in sys.argv else 1.5
step = json.loads(raw); step['id'] = label
if os.path.exists(f'{R}/driver/ack.jsonl') and any(json.loads(l)['id'] == label for l in open(f'{R}/driver/ack.jsonl')):
    print(json.dumps({'id': label, 'ok': False, 'error': 'duplicate id (stale ack) - use a unique label'})); sys.exit(2)
with open(f'{R}/driver/cmd.jsonl', 'a') as f:
    f.write(json.dumps(step) + '\n')
deadline = time.time() + step.get('timeout', 20000) / 1000 + 10
ack = None
while time.time() < deadline and ack is None:
    time.sleep(0.2)
    if os.path.exists(f'{R}/driver/ack.jsonl'):
        for line in open(f'{R}/driver/ack.jsonl'):
            a = json.loads(line)
            if a['id'] == label:
                ack = a
if ack is None:
    print(json.dumps({'id': label, 'ok': False, 'error': 'no ack'})); sys.exit(1)
time.sleep(settle)
if '--no-shot' not in sys.argv:
    os.makedirs(f'{R}/evidence2', exist_ok=True)
    subprocess.run(['python3', f'{R}/cdp.py', 'shot', f'{R}/evidence2/{label}.png'], capture_output=True)
import sys as _s; _s.path.insert(0,R)
summary={}
try:
    out=subprocess.run(['python3',f'{R}/cdp2.py','dom',open(f'{R}/cells2.js').read()],capture_output=True,text=True,timeout=40).stdout
    allv=[]; diags=[]
    for line in out.splitlines():
        if line.startswith('{'):
            o=json.loads(line); cs=sorted(o['cells'],key=lambda c:c['y'])
            allv.append([(c['cat'] or ('blank' if c['blank'] else '-'))+('/'+c['label'] if c['label'] else '') for c in cs])
            if o.get('diag'): diags.append({k:o['diag'][k] for k in ('renders','applied','messages','helloSent','configAfterMs','hasPostMessage','hasHook','lastError')})
            st=[i for i,c in enumerate(cs) if not c['cat'] and c['aria']]
            if st: summary.setdefault('STALE_ARIA',[]).append(st)
            summary.setdefault('hash',[]).append(sorted(set(c['hash'] for c in cs if not c['blank'])))
    summary['dom']=allv[0] if len(allv)==1 else allv
    if diags: summary['diag']=diags[0] if len(diags)==1 else diags
except Exception as e: summary['dom']='ERR '+str(e)
if '--no-shot' not in sys.argv:
    import bars; summary['bars']=[(r[0],r[3],r[4]) for r in bars.runs(f'{R}/evidence2/{label}.png')]
ack['summary']=summary
print(json.dumps(ack))

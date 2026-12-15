#!/usr/bin/env python3
"""bisect.py VERSION... : download+extract each VS Code release, launch it with the driver, open fx/settings.ipynb,
report cell-0 metadata shape. Terminates only the process it started."""
import sys as _s; _s.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__))); import hostquit
import json, os, subprocess, sys, time, signal, urllib.request
R = os.environ.get('EMPINKEN_RESEARCH') or os.path.expanduser('~/empinken-research')
def run(ver):
    name = 'v' + ver.replace('.', '')
    d = f'{R}/vsc/{name}'
    if not os.path.exists(f'{d}/code'):
        tgz = f'{R}/vsc/{name}.tar.gz'
        if not os.path.exists(tgz):
            urllib.request.urlretrieve(f'https://update.code.visualstudio.com/{ver}/linux-x64/stable', tgz)
        os.makedirs(d, exist_ok=True); subprocess.run(['tar', 'xzf', tgz, '-C', d, '--strip-components=1'], check=True)
    for f in ('cmd.jsonl', 'ack.jsonl', 'events.log'):
        try: os.remove(f'{R}/driver/{f}')
        except FileNotFoundError: pass
    open(f'{R}/driver/cmd.jsonl', 'w').close()
    p = subprocess.Popen([f'{R}/launch.sh', name], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, preexec_fn=os.setsid)
    try:
        t = time.time()
        while time.time() - t < 90 and not os.path.exists(f'{R}/driver/events.log'): time.sleep(1)
        if not os.path.exists(f'{R}/driver/events.log'): return ver, 'driver never activated'
        time.sleep(3)
        with open(f'{R}/driver/cmd.jsonl', 'a') as f:
            f.write(json.dumps({'id': 'b-' + name, 'open': f'{R}/fx/settings.ipynb', 'sleep': 3500, 'timeout': 30000}) + '\n')
        t = time.time(); ack = None
        while time.time() - t < 60 and not ack:
            time.sleep(1)
            if os.path.exists(f'{R}/driver/ack.jsonl'):
                for l in open(f'{R}/driver/ack.jsonl'):
                    a = json.loads(l)
                    if a['id'] == 'b-' + name: ack = a
        if not ack or not ack['ok']: return ver, f'no ack / error: {ack}'
        r = ack['result']; m = r.get('rawMeta0', '')
        keys = list(json.loads(m).keys()) if m.endswith('}') else m[:60]
        return ver, f"vscode {r.get('vscodeVersion')}: cell0 metadata keys {keys}; metadata.metadata.tags -> {r['cellTags'][0]}"
    finally:
        hostquit.quit(p)
for v in sys.argv[1:]:
    print(*run(v), flush=True)

#!/usr/bin/env python3
"""flash.py N : N fresh dev-host launches; open settings.ipynb; report how long after the renderer started the extension's settings arrived
(= how long a cell can show no cue) and how many hello retries were needed."""
import sys as _s; _s.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__))); import hostquit
import json, os, signal, subprocess, sys, time, shutil
R = os.environ.get('EMPINKEN_RESEARCH') or os.path.expanduser('~/empinken-research'); BUILD = 'stable'
JS = "(function(){for(const f of document.querySelectorAll('iframe')){try{const d=f.contentWindow.__empinkenDiag;if(d)return JSON.stringify({configAfterMs:d.configAfterMs,helloSent:d.helloSent,messages:d.messages})}catch(e){}}return ''})()"
for i in range(int(sys.argv[1])):
    if i == 0: shutil.rmtree(f'{R}/profile-{BUILD}', ignore_errors=True); os.makedirs(f'{R}/profile-{BUILD}/User')
    d = {k: v for k, v in json.load(open(f'{R}/profile/User/settings.json')).items() if not k.startswith('empinken')}; d['workbench.colorTheme'] = 'Default Dark Modern'
    json.dump(d, open(f'{R}/profile-{BUILD}/User/settings.json', 'w'))
    if i == 0 and os.environ.get('CLI'): os.environ['CLI_SAVE'] = '1'
    for f in ('cmd.jsonl', 'ack.jsonl', 'events.log'):
        try: os.remove(f'{R}/driver/{f}')
        except FileNotFoundError: pass
    open(f'{R}/driver/cmd.jsonl', 'w').close()
    p = subprocess.Popen([f'{R}/launch.sh', BUILD] + ([f'{R}/fx/settings.ipynb'] if os.environ.get('CLI') and i > 0 else []), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, preexec_fn=os.setsid)
    try:
        t = time.time()
        while time.time() - t < 90 and not os.path.exists(f'{R}/driver/events.log'): time.sleep(0.3)
        time.sleep(float(sys.argv[2]) if len(sys.argv) > 2 else 6)
        if not os.environ.get('CLI') or i == 0: open(f'{R}/driver/cmd.jsonl', 'a').write(json.dumps({'id': 'fl', 'open': f'{R}/fx/settings.ipynb', 'sleep': 3000, 'timeout': 30000}) + '\n')
        res = []; t = time.time()
        if os.environ.get('CLI') and i == 0: print('warm-up launch (not counted)', flush=True); time.sleep(5); continue
        while time.time() - t < 60 and not res:
            time.sleep(2)
            out = subprocess.run(['python3', f'{R}/cdp2.py', 'dom', JS], capture_output=True, text=True).stdout
            res = [l for l in out.splitlines() if l.startswith('{')]
        print(i, res, flush=True)
    finally:
        hostquit.quit(p)

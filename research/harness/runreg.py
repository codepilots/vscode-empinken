#!/usr/bin/env python3
"""runreg.py BUILD : fresh profile, launch BUILD with settings.ipynb + other.ipynb, wait, run regress.py, terminate only our process."""
import sys as _s; _s.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__))); import hostquit
import os, subprocess, sys, time, signal, shutil, json
R = os.environ.get('EMPINKEN_RESEARCH') or os.path.expanduser('~/empinken-research'); B = sys.argv[1]
shutil.rmtree(f'{R}/profile-{B}', ignore_errors=True)
for f in ('cmd.jsonl', 'ack.jsonl', 'events.log'):
    try: os.remove(f'{R}/driver/{f}')
    except FileNotFoundError: pass
open(f'{R}/driver/cmd.jsonl', 'w').close()
os.makedirs(f'{R}/profile-{B}/User', exist_ok=True)
d = json.load(open(f'{R}/profile/User/settings.json')); d = {k: v for k, v in d.items() if not k.startswith('empinken')}; d['workbench.colorTheme'] = 'Default Dark Modern'
json.dump(d, open(f'{R}/profile-{B}/User/settings.json', 'w'), indent=1)
p = subprocess.Popen([f'{R}/launch.sh', B], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, preexec_fn=os.setsid)
try:
    t = time.time()
    while time.time() - t < 90 and not os.path.exists(f'{R}/driver/events.log'): time.sleep(1)
    time.sleep(8)
    def drive(label, step, wait=40):
        with open(f'{R}/driver/cmd.jsonl', 'a') as f: f.write(json.dumps(dict(step, id=label)) + '\n')
        t = time.time()
        while time.time() - t < wait:
            time.sleep(0.5)
            if os.path.exists(f'{R}/driver/ack.jsonl') and any(json.loads(l)['id'] == label for l in open(f'{R}/driver/ack.jsonl')): return
        raise SystemExit('no ack for ' + label)
    drive('rr-open-1', {'open': f'{R}/fx/settings.ipynb', 'sleep': 2500, 'timeout': 30000})
    drive('rr-open-2', {'open': f'{R}/fx/other.ipynb', 'sleep': 1500, 'timeout': 30000})
    drive('rr-back-1', {'cmd': 'workbench.action.previousEditor', 'sleep': 1500})
    time.sleep(3)
    env = dict(os.environ, PROFILE_DIR=f'{R}/profile-{B}')
    r = subprocess.run(['python3', f'{R}/regress.py'], capture_output=True, text=True, env=env, timeout=400)
    print(r.stdout[-3500:], r.stderr[-800:])
    open(f'{R}/evidence2/regress-{B}.log', 'w').write(r.stdout)
    print('exit', r.returncode)
finally:
    hostquit.quit(p)

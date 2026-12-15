#!/usr/bin/env python3
"""perfhost.py REPS : main-thread cost of the editor-decoration refresh strategies, measured with CDP Performance.getMetrics
on the workbench page while the driver performs 40 text edits and then 40 scroll steps in a 500-cell notebook.
Scenarios: noext (driver only), eager, coalesced, coalesced+visible. Interleaved reps. Appends to evidence2/perf-main-thread.jsonl"""
import sys as _s; _s.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__))); import hostquit
import asyncio, json, os, signal, subprocess, sys, time, shutil, urllib.request, websockets
R = os.environ.get('EMPINKEN_RESEARCH') or os.path.expanduser('~/empinken-research'); BUILD = 'stable'
REPS = int(sys.argv[1]) if len(sys.argv) > 1 else 2
SCEN = ['noext', 'eager', 'coalesced', 'coalesced+visible']

def fresh(mode):
    shutil.rmtree(f'{R}/profile-{BUILD}', ignore_errors=True); os.makedirs(f'{R}/profile-{BUILD}/User')
    d = {k: v for k, v in json.load(open(f'{R}/profile/User/settings.json')).items() if not k.startswith('empinken')}
    d['workbench.colorTheme'] = 'Default Dark Modern'
    if mode not in ('noext', 'eager'): d['empinken.research.refresh'] = mode
    json.dump(d, open(f'{R}/profile-{BUILD}/User/settings.json', 'w'), indent=1)
    for f in ('cmd.jsonl', 'ack.jsonl', 'events.log'):
        try: os.remove(f'{R}/driver/{f}')
        except FileNotFoundError: pass
    open(f'{R}/driver/cmd.jsonl', 'w').close()

def drive(label, step, wait=90):
    with open(f'{R}/driver/cmd.jsonl', 'a') as f: f.write(json.dumps(dict(step, id=label)) + '\n')
    t = time.time()
    while time.time() - t < wait:
        time.sleep(0.5)
        if os.path.exists(f'{R}/driver/ack.jsonl'):
            for l in open(f'{R}/driver/ack.jsonl'):
                a = json.loads(l)
                if a['id'] == label: return a
    raise SystemExit('no ack ' + label)

async def metrics_during(action):
    ver = json.load(urllib.request.urlopen('http://localhost:9333/json/version'))
    async with websockets.connect(ver['webSocketDebuggerUrl'], max_size=2**26) as ws:
        n = [0]
        async def call(m, p=None, sid=None):
            n[0] += 1; my = n[0]; msg = {'id': my, 'method': m, 'params': p or {}}
            if sid: msg['sessionId'] = sid
            await ws.send(json.dumps(msg))
            while True:
                r = json.loads(await ws.recv())
                if r.get('id') == my: return r
        tg = (await call('Target.getTargets'))['result']['targetInfos']
        page = next(t for t in tg if t['type'] == 'page' and 'workbench' in t['url'])
        sid = (await call('Target.attachToTarget', {'targetId': page['targetId'], 'flatten': True}))['result']['sessionId']
        await call('Performance.enable', {}, sid)
        get = lambda: call('Performance.getMetrics', {}, sid)
        keys = ('TaskDuration', 'ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration')
        a = {m['name']: m['value'] for m in (await get())['result']['metrics']}
        t0 = time.time(); await asyncio.get_event_loop().run_in_executor(None, action); wall = time.time() - t0
        b = {m['name']: m['value'] for m in (await get())['result']['metrics']}
        return {k: round((b[k] - a[k]) * 1000) for k in keys}, round(wall, 2)

def run(mode):
    fresh(mode)
    env = dict(os.environ, **({'NOREPO': '1'} if mode == 'noext' else {}))
    p = subprocess.Popen([f'{R}/launch.sh', BUILD], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, preexec_fn=os.setsid, env=env)
    try:
        t = time.time()
        while time.time() - t < 90 and not os.path.exists(f'{R}/driver/events.log'): time.sleep(1)
        time.sleep(6)
        drive('p-open', {'open': f'{R}/fx/big500.ipynb', 'sleep': 4000, 'timeout': 60000})
        drive('p-select', {'select': 1, 'sleep': 1500})
        res = {'mode': mode}
        for kind in ('edit', 'scroll'):
            m, wall = asyncio.run(metrics_during(lambda: drive('p-' + kind, {'burst': {'kind': kind, 'n': 40, 'gap': 50, 'cell': 1, 'stride': 7}, 'sleep': 500, 'timeout': 60000})))
            res[kind] = {'busy_ms': m, 'wall_s': wall}
        snap = drive('p-snap', {'sleep': 100})['result']
        res['visibleCellEditors'] = snap.get('cellEditors')
        return res
    finally:
        hostquit.quit(p)

for rep in range(REPS):
    for mode in SCEN:
        r = run(mode); r['rep'] = rep
        print(json.dumps(r), flush=True)
        open(f'{R}/evidence2/perf-main-thread.jsonl', 'a').write(json.dumps(r) + '\n')

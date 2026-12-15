#!/usr/bin/env python3
"""func2.py [BUILD] : remaining behavioural checks for the Markdown cue, asserted on the rendered DOM.
 A  retag / clear / settings change while the cell is scrolled out of view, then scroll back (60-cell notebook)
 B  an unsaved (dirty) tag is shown by a newly created webview (second pane)
 C  split view: same notebook in two panes, retag in one, both panes update
 D  accessibility tree: the cue is exposed as a named group when set and absent when cleared
Exit 0 only if all pass."""
import sys as _s; _s.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__))); import hostquit
import asyncio, json, os, signal, subprocess, sys, time, shutil, urllib.request, websockets
R = os.environ.get('EMPINKEN_RESEARCH') or os.path.expanduser('~/empinken-research'); BUILD = sys.argv[1] if len(sys.argv) > 1 else 'stable'
fails = []
def check(name, got, want):
    ok = got == want; print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else f'  got={got} want={want}'), flush=True)
    if not ok: fails.append(name)

def drive(label, step, wait=60):
    with open(f'{R}/driver/cmd.jsonl', 'a') as f: f.write(json.dumps(dict(step, id=label)) + '\n')
    t = time.time()
    while time.time() - t < wait:
        time.sleep(0.4)
        if os.path.exists(f'{R}/driver/ack.jsonl'):
            for l in open(f'{R}/driver/ack.jsonl'):
                a = json.loads(l)
                if a['id'] == label: return a
    raise SystemExit('no ack ' + label)

def lists():
    """all rendered Markdown-cell lists (one per webview), each a list of (txt, cat, label) sorted by y"""
    out = subprocess.run(['python3', f'{R}/cdp2.py', 'dom', open(f'{R}/cells2.js').read()], capture_output=True, text=True).stdout
    res = []
    for line in out.splitlines():
        if line.startswith('{'):
            cs = sorted(json.loads(line)['cells'], key=lambda c: c['y'])
            res.append([(c['txt'], c['cat'], c['label'], c['aria']) for c in cs])
    return res

def cat_of(prefix_txt):
    """category of the first cell whose text starts with prefix, across all webviews; None if absent -> 'ABSENT'"""
    for L in lists():
        for txt, cat, label, aria in L:
            if txt.startswith(prefix_txt): return cat
    return 'ABSENT'

# ---- launch
shutil.rmtree(f'{R}/profile-{BUILD}', ignore_errors=True); os.makedirs(f'{R}/profile-{BUILD}/User')
d = {k: v for k, v in json.load(open(f'{R}/profile/User/settings.json')).items() if not k.startswith('empinken')}
d['workbench.colorTheme'] = 'Default Dark Modern'; d['files.hotExit'] = 'onExitAndWindowClose'
json.dump(d, open(f'{R}/profile-{BUILD}/User/settings.json', 'w'), indent=1)
for f in ('cmd.jsonl', 'ack.jsonl', 'events.log'):
    try: os.remove(f'{R}/driver/{f}')
    except FileNotFoundError: pass
open(f'{R}/driver/cmd.jsonl', 'w').close()
p = subprocess.Popen([f'{R}/launch.sh', BUILD], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, preexec_fn=os.setsid)
try:
    t = time.time()
    while time.time() - t < 90 and not os.path.exists(f'{R}/driver/events.log'): time.sleep(1)
    time.sleep(8)
    drive('f-open', {'open': f'{R}/fx/long_md.ipynb', 'sleep': 3500, 'timeout': 40000})
    time.sleep(2)
    check('A0 cell 000 shows learner at start', cat_of('Cell 000'), 'learner')
    # A: scroll away, retag while out of view
    away = drive('f-away', {'reveal': 55, 'at': 'top', 'sleep': 1500})['result']
    vr = away['visibleRanges']
    check('A1 cell 0 is outside the visible range while scrolled away (API)', all(not (a <= 0 < b) for a, b in vr), True)
    print('   visibleRanges while away:', vr, '| cell 000 still present in the webview DOM (hidden):', cat_of('Cell 000') != 'ABSENT')
    drive('f-retag', {'setMetadata': {'index': 0, 'metadata': {'metadata': {'tags': ['style-tutor']}}}, 'sleep': 800})
    drive('f-back', {'reveal': 0, 'at': 'top', 'sleep': 2500})
    check('A2 retag while scrolled away shows after scrolling back', cat_of('Cell 000'), 'tutor')
    drive('f-away2', {'reveal': 55, 'at': 'top', 'sleep': 1500})
    drive('f-clear', {'setMetadata': {'index': 0, 'metadata': {}}, 'sleep': 800})
    drive('f-back2', {'reveal': 0, 'at': 'top', 'sleep': 2500})
    check('A3 clear while scrolled away shows no cue after scrolling back', cat_of('Cell 000'), None)
    drive('f-away3', {'reveal': 55, 'at': 'top', 'sleep': 1500})
    drive('f-cfg', {'config': 'empinken.tags.tutor', 'value': 'teacher', 'sleep': 800})
    drive('f-retag3', {'setMetadata': {'index': 0, 'metadata': {'metadata': {'tags': ['style-teacher']}}}, 'sleep': 800})
    drive('f-back3', {'reveal': 0, 'at': 'top', 'sleep': 2500})
    check('A4 settings change + retag while away: custom tag recognised after scroll back', cat_of('Cell 000'), 'tutor')
    drive('f-cfg-reset', {'config': 'empinken.tags.tutor', 'value': 'tutor', 'sleep': 800})
    check('A5 resetting the setting un-cues the custom tag', cat_of('Cell 000'), None)
    drive('f-undo-all', {'cmd': 'undo', 'sleep': 600}); drive('f-undo-all2', {'cmd': 'undo', 'sleep': 600}); drive('f-undo-all3', {'cmd': 'undo', 'sleep': 600})
    # D: accessibility tree for a cued cell
    async def ax():
        ver = json.load(urllib.request.urlopen('http://localhost:9333/json/version'))
        async with websockets.connect(ver['webSocketDebuggerUrl'], max_size=2**27) as ws:
            n = [0]
            async def call(m, pr=None, sid=None):
                n[0] += 1; my = n[0]; msg = {'id': my, 'method': m, 'params': pr or {}}
                if sid: msg['sessionId'] = sid
                await ws.send(json.dumps(msg))
                while True:
                    r = json.loads(await ws.recv())
                    if r.get('id') == my: return r
            out = []
            for t in (await call('Target.getTargets'))['result']['targetInfos']:
                if t['type'] != 'iframe': continue
                sid = (await call('Target.attachToTarget', {'targetId': t['targetId'], 'flatten': True}))['result']['sessionId']
                await call('Page.enable', {}, sid); await call('Accessibility.enable', {}, sid)
                frames = []
                def walk(x): frames.append(x['frame']['id']); [walk(c) for c in x.get('childFrames', [])]
                walk((await call('Page.getFrameTree', {}, sid))['result']['frameTree'])
                for fid in frames:
                    r = await call('Accessibility.getFullAXTree', {'frameId': fid}, sid)
                    for nd in r.get('result', {}).get('nodes', []):
                        name = (nd.get('name') or {}).get('value', ''); role = (nd.get('role') or {}).get('value', '')
                        if name.endswith(' cell') and name.split()[0] in ('Learner', 'Tutor', 'Activity', 'Solution'): out.append((role, name, bool(nd.get('ignored'))))
            return out
    drive('f-top', {'reveal': 0, 'at': 'top', 'sleep': 2000})
    nodes = asyncio.run(ax())
    check('D1 AX tree exposes cued cells as named, non-ignored groups', (len(nodes) > 0, all(r == 'group' and not ig for r, _, ig in nodes)), (True, True))
    print('   AX nodes (first 6):', nodes[:6])
    drive('f-clear0', {'setMetadata': {'index': 0, 'metadata': {}}, 'sleep': 1500})
    nodes0 = asyncio.run(ax())
    check('D2 cleared cell leaves no AX node named Learner/Tutor cell (cell 0 was the learner one)', sum(1 for _, nm, _ in nodes0 if nm == 'Learner cell') < sum(1 for _, nm, _ in nodes if nm == 'Learner cell'), True)
    drive('f-undo0', {'cmd': 'undo', 'sleep': 1200})
    # B: dirty (unsaved) model -> a new webview instance (second pane) renders the unsaved tag
    drive('f-dirty', {'setMetadata': {'index': 1, 'metadata': {'metadata': {'tags': ['style-solution']}}}, 'sleep': 1200})
    a = drive('f-dirty-snap', {'sleep': 200})['result']
    check('B0 notebook is dirty with unsaved solution tag on cell 1', (a['isDirty'], a['cellTags'][1]), (True, ['style-solution']))
    # C: split view
    drive('f-split', {'cmd': 'workbench.action.splitEditorRight', 'sleep': 3000})
    time.sleep(2)
    Ls = [L for L in lists() if len(L) >= 3]
    check('C0 two webviews are rendering the notebook', len(Ls) >= 2, True)
    got = [cat for L in lists() for txt, cat, label, aria in L if txt.startswith('Cell 001')]
    check('B1 a NEW webview created from the dirty model shows the unsaved tag (both panes)', (a['isDirty'], got), (True, ['solution', 'solution']))
    drive('f-split-retag', {'setMetadata': {'index': 2, 'metadata': {'metadata': {'tags': ['style-activity']}}}, 'sleep': 1500})
    time.sleep(2)
    got = []
    for L in lists():
        for txt, cat, label, aria in L:
            if txt.startswith('Cell 002'): got.append(cat)
    check('C1 retag shows in both panes', got, ['activity', 'activity'])
    drive('f-split-undo', {'cmd': 'undo', 'sleep': 1500}); time.sleep(2)
    got = [cat for L in lists() for txt, cat, label, aria in L if txt.startswith('Cell 002')]
    check('C2 undo clears it in both panes', got, ['tutor', 'tutor'])
finally:
    hostquit.quit(p)
print('\nRESULT:', 'ALL PASS' if not fails else f'{len(fails)} FAILED: {fails}')
sys.exit(1 if fails else 0)

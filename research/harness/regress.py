#!/usr/bin/env python3
"""Regression run for the Markdown-preview cue prototype. Drives a running dev host (port 9333, driver extension loaded)
with fx/settings.ipynb (tab 1) and fx/other.ipynb (tab 2) and asserts the *rendered DOM* after each step.
Exit code 0 only if every assertion passes."""
import json, subprocess, sys, time, os
R = os.path.dirname(os.path.abspath(__file__))
n = [0]
RUN = int(time.time())

def step(label, obj, settle=1.2):
    n[0] += 1
    lab = f'r{RUN}-{n[0]:02d}-{label}'
    out = subprocess.run(['python3', f'{R}/step.py', lab, json.dumps(obj), '--no-shot', '--settle', str(settle)], capture_output=True, text=True).stdout
    return json.loads(out)

def dom():
    out = subprocess.run(['python3', f'{R}/cdp2.py', 'dom', open(f'{R}/cells2.js').read()], capture_output=True, text=True).stdout
    best = None
    for line in out.splitlines():
        if line.startswith('{'):
            cs = sorted(json.loads(line)['cells'], key=lambda c: c['y'])
            if len(cs) == 8: best = cs          # settings.ipynb has 8 markdown cells
    return best

fails = []
def check(name, got, want):
    ok = got == want
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else f'  got={got} want={want}'))
    if not ok: fails.append(name)

cats = lambda: [c['cat'] for c in dom()]
stale_aria = lambda: [i for i, c in enumerate(dom()) if c['hasEl'] and not c['cat'] and c['aria']]
BASE = ['learner', None, 'tutor', None, None, 'activity', None, None]

time.sleep(1)
check('initial cues (default settings)', cats(), BASE)
step('select0', {'select': 0}); step('clear', {'cmd': 'empinken.clearTags'}, 2)
check('clear removes the cue', cats()[0], None)
check('clear leaves no stale aria-label', stale_aria(), [])
step('undo', {'cmd': 'undo'}, 2); check('undo restores cue', cats(), BASE)
step('prefix', {'config': 'empinken.tagPrefix', 'value': 'lesson-', 'sleep': 600})
check('custom prefix: only lesson-learner matches', cats(), [None, 'learner', None, None, None, None, None, None])
check('prefix change leaves no stale aria-label', stale_aria(), [])
step('prefix-reset', {'config': 'empinken.tagPrefix', 'value': 'style-', 'sleep': 600}); check('prefix reset', cats(), BASE)
step('hl-off', {'config': 'empinken.highlight.tutor', 'value': False, 'sleep': 600})
check('highlight.tutor=false hides tutor cue only', cats(), ['learner', None, None, None, None, 'activity', None, None])
step('hl-on', {'config': 'empinken.highlight.tutor', 'value': True, 'sleep': 600}); check('highlight.tutor restored', cats(), BASE)
step('tab2', {'cmd': 'workbench.action.openEditorAtIndex2', 'sleep': 500})
step('hidden-retag', {'setMetadata': {'notebook': 'settings.ipynb', 'index': 3, 'metadata': {'metadata': {'tags': ['style-solution']}}}, 'sleep': 600})
step('tab1', {'cmd': 'workbench.action.openEditorAtIndex1', 'sleep': 500}, 2)
check('retag while hidden shows after switching back', cats(), ['learner', None, 'tutor', 'solution', None, 'activity', None, None])
step('undo2', {'cmd': 'undo'}, 2)
check('undo of hidden retag clears it', cats(), BASE)
bar_dark = [c['bar'] for c in dom() if c['cat']][0]
subprocess.run([f'{R}/theme.sh', 'Default Light Modern'])
bar_light = [c['bar'] for c in dom() if c['cat']][0]
subprocess.run([f'{R}/theme.sh', 'Default Dark Modern'])
check('bar colour follows theme (dark != light)', bar_dark != bar_light, True)
ATTR_JS = "(function(){const out=[];function walk(r){for(const el of r.querySelectorAll('*')){if(el.shadowRoot){el.shadowRoot.querySelectorAll('empinken-cue').forEach(c=>{out.push({attrs:[...c.attributes].map(a=>a.name).sort(),bad:c.querySelectorAll('script,b').length,handlers:[...c.querySelectorAll('*')].filter(x=>[...x.attributes].some(a=>a.name.startsWith('on'))).length,stylePure:!/<|>|script|expression|url\\(/i.test(c.getAttribute('style')||'')});});} if(el.tagName==='IFRAME'){try{walk(el.contentDocument)}catch(e){}}}}walk(document);return out.length?JSON.stringify(out):'';})()"
raw = subprocess.run(['python3', f'{R}/cdp2.py', 'dom', ATTR_JS], capture_output=True, text=True).stdout
items = [x for l in raw.splitlines() if l.startswith('[') for x in json.loads(l)]
ALLOWED = {'data-eid', 'style', 'aria-label', 'role', 'data-category'}
check('wrapper has only allowlisted attributes, no script/b/handlers, pure style (hostile tags present)', (len(items) > 0, all(set(i['attrs']) <= ALLOWED and i['bad'] == 0 and i['handlers'] == 0 and i['stylePure'] for i in items)), (True, True))
hashes = {c['hash'] for c in dom() if not c['blank']}
check('rendered content identical across tagged/untagged/malformed/hostile cells', len(hashes), 1)
step('open-mdout', {'open': f'{R}/fx/mdout.ipynb', 'sleep': 2500}, 3)
cnt = subprocess.run(['python3', f'{R}/cdp2.py', 'dom', open(f'{R}/count.js').read()], capture_output=True, text=True).stdout
res = [json.loads(l) for l in cnt.splitlines() if l.startswith('{') and '"outs"' in l and json.loads(l)['outs']]
check('Markdown outputs (incl. lookalike output metadata) get no cue and still render', (res[0]['cues'], len(res[0]['outs'])) if res else None, (0, 3))
print('\nRESULT:', 'ALL PASS' if not fails else f'{len(fails)} FAILED: {fails}')
sys.exit(1 if fails else 0)

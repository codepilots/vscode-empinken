#!/usr/bin/env python3
"""CDP v2: reach webview content DOM through the browser-level websocket (flattened sessions).
usage: cdp2.py targets | cdp2.py shot OUT.png | cdp2.py dom 'JS expr'
dom: evaluates the JS in every attachable target; prints results that are non-empty."""
import asyncio, json, sys, base64, urllib.request, websockets
PORT = 9333

async def main():
    ver = json.load(urllib.request.urlopen(f'http://localhost:{PORT}/json/version'))
    async with websockets.connect(ver['webSocketDebuggerUrl'], max_size=2**27) as ws:
        n = 0
        async def call(method, params=None, sid=None):
            nonlocal n
            n += 1; my = n
            msg = {'id': my, 'method': method, 'params': params or {}}
            if sid: msg['sessionId'] = sid
            await ws.send(json.dumps(msg))
            while True:
                r = json.loads(await ws.recv())
                if r.get('id') == my: return r
        cmd = sys.argv[1]
        tg = (await call('Target.getTargets'))['result']['targetInfos']
        if cmd == 'targets':
            for t in tg: print(t['type'], t['targetId'][:8], t['url'][:110], '|', t['title'][:40])
            return
        if cmd == 'shot':
            page = next(t for t in tg if t['type'] == 'page' and 'workbench' in t['url'])
            s = (await call('Target.attachToTarget', {'targetId': page['targetId'], 'flatten': True}))['result']['sessionId']
            r = await call('Page.captureScreenshot', {'format': 'png'}, s)
            open(sys.argv[2], 'wb').write(base64.b64decode(r['result']['data'])); print('saved', sys.argv[2]); return
        js = sys.argv[2]
        for t in tg:
            if t['type'] not in ('iframe', 'webview', 'page', 'other'): continue
            a = await call('Target.attachToTarget', {'targetId': t['targetId'], 'flatten': True})
            if 'result' not in a: continue
            s = a['result']['sessionId']
            r = await call('Runtime.evaluate', {'expression': js, 'returnByValue': True}, s)
            v = r.get('result', {}).get('result', {}).get('value')
            if v not in (None, '', []):
                print('##', t['type'], t['url'][:90]); print(v if isinstance(v, str) else json.dumps(v, indent=1))
asyncio.run(main())

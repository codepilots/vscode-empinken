#!/bin/bash
# meta.sh LABEL -> open settings.ipynb in the running host, print version + cell-0 raw metadata keys + cue state
L=$1; cd "${EMPINKEN_RESEARCH:-$HOME/empinken-research}"
./run.sh $L "{\"open\":\"$PWD/fx/settings.ipynb\",\"sleep\":3500}" --no-shot | head -4
python3 - $L <<'PY'
import json,sys
for l in open('driver/ack.jsonl'):
    a=json.loads(l)
    if a['id']==sys.argv[1]:
        r=a.get('result',{}); m=r.get('rawMeta0','')
        print('version',r.get('vscodeVersion'),'| cell0 metadata top-level keys:',list(json.loads(m).keys()) if m.endswith('}') else m[:80],'| tags via metadata.metadata.tags:',r.get('cellTags',[None])[0])
PY

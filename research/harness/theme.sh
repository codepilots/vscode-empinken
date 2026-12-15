#!/bin/bash
python3 - "$1" <<'PY'
import json,sys
import os; p=os.environ.get('PROFILE_DIR', (os.environ.get('EMPINKEN_RESEARCH') or os.path.expanduser('~/empinken-research'))+'/profile')+'/User/settings.json'; d=json.load(open(p)); d['workbench.colorTheme']=sys.argv[1]; json.dump(d,open(p,'w'),indent=1)
PY
sleep 5

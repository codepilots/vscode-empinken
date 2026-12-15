#!/bin/bash
# run.sh LABEL 'json' -> compact line
python3 "${EMPINKEN_RESEARCH:-$HOME/empinken-research}/step.py" "$1" "$2" "${@:3}" | python3 -c "
import sys,json
d=json.loads(sys.stdin.read()); r=d.get('result') or {}; s=d.get('summary',{})
print('%-26s ok=%s %4dms nb=%s dirty=%s tags0=%s' % (d['id'],d['ok'],d['ms'],r.get('activeNotebook'),r.get('isDirty'),(r.get('cellTags') or [None])[0]) + (' ERR '+d.get('error','') if not d['ok'] else ''))
print('    dom :',s.get('dom')); print('    bars:',s.get('bars')); print('    diag:',s.get('diag')) if s.get('diag') else None; print('    !! STALE_ARIA',s['STALE_ARIA']) if s.get('STALE_ARIA') else None"

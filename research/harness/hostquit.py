"""hostquit.quit(popen): close a dev host the way a user would (File > Quit via the driver), falling back to SIGTERM on the process group.
SIGTERM on the group kills the GPU helper first and VS Code's main process then hits 'FATAL: GPU process isn't usable. Goodbye' -> int3 -> SIGTRAP -> a ~20 MB coredump per launch."""
import json, os, signal, time
R = os.environ.get('EMPINKEN_RESEARCH') or os.path.expanduser('~/empinken-research')
def quit(p, wait=15):
    try:
        with open(f'{R}/driver/cmd.jsonl', 'a') as f: f.write(json.dumps({'id': f'quit-{time.time():.0f}', 'cmd': 'workbench.action.quit', 'timeout': 3000}) + '\n')
    except OSError: pass
    t = time.time()
    while time.time() - t < wait and p.poll() is None: time.sleep(0.5)
    if p.poll() is None:
        os.killpg(os.getpgid(p.pid), signal.SIGTERM); time.sleep(3)
        try: os.killpg(os.getpgid(p.pid), signal.SIGKILL)
        except ProcessLookupError: pass
        return 'sigterm-fallback'
    return 'graceful'

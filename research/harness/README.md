# Research harness (not part of the extension)

Drives a real VS Code window and asserts on what a user would see. Written for one machine; read `docs/fragile-points.md` section E first.

- The root directory defaults to `~/empinken-research` and can be set with the `EMPINKEN_RESEARCH` environment variable. The DevTools port `9333` is still hard-coded in several scripts.
- The scripts expect these sibling directories under `R`: `repo/` (this repository), `driver/` (copy of `driver/` here), `fx/` (copy of `fixtures/` here), `vsc/` (downloaded VS Code builds, only for version tests), `evidence2/`.
- Needs Python 3 with `websockets` and `Pillow`, and a graphical session (`DISPLAY`, `WAYLAND_DISPLAY`, `XDG_RUNTIME_DIR`).
- Never save the fixtures; several steps leave them dirty on purpose.

| Script | What it does |
|---|---|
| `runreg.py BUILD` | Fresh profile, launch `stable`, `insider` or a `vNNNN` build, run `regress.py`, quit gracefully. 15 DOM checks. |
| `func2.py [BUILD]` | Scrolled-out-of-view, accessibility tree, unsaved state in a new pane, split view. |
| `flash.py N` | How long after a window opens the first cue can appear. |
| `perfhost.py N` | Main-thread time per edit and scroll step, with and without the extension. |
| `vsbisect.py VERSION...` | Downloads each VS Code version and reports the cell-metadata shape. |
| `cdp2.py`, `cells2.js`, `step.py`, `run.sh`, `theme.sh`, `hostquit.py`, `driver/` | The plumbing: DevTools access to the webview, step runner, theme switch, graceful quit, the polling driver extension. |
| `bars.py`, `tint.py`, `tintrows.py`, `hscan.py`, `deltae.py`, `contrast.py` | Pixel, colour-difference and contrast measurements. |

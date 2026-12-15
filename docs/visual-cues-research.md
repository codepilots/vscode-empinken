# Visual cues for tagged cells: what was done

Branch: `research/visual-cues`, based on `f5eec178f2bd82de627d8da55bf3eaa52013538e` (branch `cell-highlight`). Dates: 15 Dec 2026. Nothing here is released, merged or pushed.

Companion documents:
- `docs/fragile-points.md` lists what is hacky and may fail in future.
- `docs/simulating-a-cell-background-api.md` explains the approach for other extension authors.
- `research/harness/` holds the test harness (research-grade, see its README).

## The question

Can a student reading a Jupyter notebook in VS Code's native editor tell Activity (blue), Learner (yellow), Solution (green) and Tutor (pink) cells at a glance, without selecting a cell or opening the sidebar, given that VS Code has no cell-background API and Microsoft has declined to add one?

## What the branch contains

| Path | Status | What it is |
|---|---|---|
| `renderer/cue.js` | new, ships if adopted | Markdown-preview cue. A renderer extension that wraps tagged Markdown cells in a bar, tint and text label. |
| `src/rendererConfig.ts` | new, ships | Builds the settings message sent to the renderer: resolved tag names per category (including the legacy `style-student` and `style-commentate`) and the highlight switches. |
| `src/plan.ts` | new, ships | Pure function that decides a cell editor's category and decoration range. Extracted from `decorations.ts` so it can be unit tested. |
| `src/extension.ts` | changed | Creates renderer messaging, pushes settings on change, answers the renderer's `hello`. |
| `src/decorations.ts` | changed | Uses `plan.ts`. Also contains **research-only** code (stripe variants, refresh scheduler, counters). |
| `package.json` | changed | `notebookRenderer` entry, `engines.vscode` raised from `^1.85.0` to `^1.89.0`, two **research-only** settings. |
| `test/unit/plan.test.ts`, `test/unit/renderer-parity.test.ts` | new | Category, range and clearing; parity of `cue.js` with `src/tags.ts`; memory-cap behaviour. |
| `test/suite/perf.test.ts` | new, research only | Counts refreshes per user action. Skipped unless `EMPINKEN_PERF=1`. |

The existing editor tint, status labels, sidebar and tagging commands are unchanged apart from the refactor into `plan.ts`.

## How it works

Two surfaces, one data source (the cell's tags):

1. **Code and raw cells.** The existing text decoration tints the cell's input lines. Unchanged in behaviour.
2. **Markdown cells (rendered).** A notebook renderer that extends `vscode.markdown-it-renderer` reads each cell's metadata, wraps the rendered content in `<empinken-cue>`, and styles it with the extension's theme colours. The extension sends the resolved tag settings to the renderer by renderer messaging, so custom `tagPrefix`, `tags.*` and `highlight.*` settings apply to the preview too.

Details and code: `docs/simulating-a-cell-background-api.md`.

## Results

Evidence was taken three ways: the rendered DOM, exact pixel colours in screenshots, and the notebook change events. A small local vision model was used only as a sanity check and was wrong about colours more than once, so no result depends on it.

**Markdown preview cue**
- Shows on tagged cells, not on identical untagged text. Rendered content (attachment image, list, maths, link, fenced code) is unchanged.
- Follows retag, clear, undo and redo without a reload; also edit mode, close and reopen, a hidden notebook, a notebook scrolled out of view, a second notebook with the same cell ids, and two panes of one notebook. A new pane created from an unsaved notebook shows the unsaved tag.
- Follows `tagPrefix`, `tags.*` and `highlight.*`, also while hidden, with no re-render.
- Malformed, missing and hostile tags produce no cue and no markup injection. Markdown **outputs** get no cue.
- Colours follow the theme. Contrast of the label against the cell background: 6.5 to 9.1 (dark), 7.1 to 7.5 (light), 7.7 to 10.3 (high contrast), 7.1 to 7.5 (high contrast light), where 4.5 is the usual minimum.
- Accessibility tree exposes a cued cell as a `group` named for its category and removes it when the tag is cleared. A real screen reader was not run.
- Passes the 15-check DOM regression on VS Code 1.89.0, 1.149.0 and 1.151.0-insider.

**Editor tint**
- Works and stays correct through typing, clearing, undo, collapse, scrolling and edit mode. Weak in dark and high-contrast themes. Neither stripe variant is adoptable (see below).

**Cost**
- With 500 cells open the extension adds about 5 ms of main-thread time per edit or scroll step (2 repetitions, 8 visible editors). Coalescing refreshes did not change that measurably, so the scheduler should not ship.

**Version support (found as a side effect)**
- On VS Code 1.85 to 1.88 the extension cannot read any tags, because cell metadata was delivered as `custom.metadata.tags` before 1.89. This affected the whole existing extension. `engines.vscode` is now `^1.89.0`. A fallback to the old location was not built.

**Stripe variants (not adopted)**
- `borderWidth: '0 0 0 3px'`: continuous, but the first character is drawn over the stripe.
- Inline `before` bar: no overlap, but text shifts 9 px right and wrapped lines have no stripe.

## Recommendation

Hybrid highlighting is justified on the measurements: add the Markdown-preview cue, keep the editor tint, keep the labels and sidebar, do not add a stripe. Before release:
1. Remove everything listed in `docs/fragile-points.md` section D.
2. Decide whether the dependence on undocumented VS Code behaviour (section A) is acceptable. The fallback is safe: if VS Code changes, the cue disappears and nothing else is affected.
3. Run a human check. No student or tutor has looked at the result, so "at a glance" is supported by contrast and colour-difference figures and the text label, not by observation.

## How to run what is here

```bash
npm ci
npm test                                   # 21 unit tests
# integration (needs a graphical session; use the Electron binary, not the `code` wrapper)
VSCODE_EXECUTABLE_PATH=/usr/share/code/code VSCODE_EXTENSIONS_DIR=<dir with ms-toolsai.jupyter> npm run test:integration
EMPINKEN_PERF=1 ...                         # also run the measurement
```

The DOM regression, version checks and measurements are in `research/harness/`; see its README. Expected results as of this write-up: 21 unit tests pass; 4 integration tests pass and 1 is pending (the measurement); the 15-check regression passes on the three builds named above.

## How this was produced, and where the first attempt went wrong

The work was done in three passes. The first pass overstated its results: a "reopen" test never actually closed the editor, the test driver could run steps out of order, and some visual verdicts rested on a vision model. The second pass replaced those with DOM and pixel checks, added the settings messaging, and found two bugs in the prototype (cues on Markdown outputs, stale `aria-label`). The third pass added version testing, scrolled-out-of-view, unsaved-state, split-view, accessibility-tree and main-thread measurements, and fixed a latent cache-eviction bug found while writing these documents.

The full per-surface verdict table and raw evidence (screenshots, logs, patches) are in a research bundle kept outside this repository on the machine that ran the tests. It is not published here.

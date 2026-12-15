# Fragile points: what is hacky and may fail in future

Status: research branch `research/visual-cues`, not released. Read with `docs/visual-cues-research.md`.

"Hacky" here means one of three things: we depend on something VS Code does not promise, we work around a race or limitation instead of fixing it, or the code is there for the research and should not ship. Each entry says what breaks it and how you would notice. "Notice" means a check that exists in this repo or its harness, unless it says otherwise.

The cue is built to fail closed. In every case below where VS Code changes under us, the expected result is that the Markdown-preview cue disappears. It should not show the wrong category. That claim was tested for the missing-tags case only (VS Code 1.85, where no tags were visible and no cue was drawn). It was not tested for each failure listed here.

## A. Undocumented VS Code behaviour the shipped code depends on

| # | What we rely on | Why it is hacky | What would break it | How you would notice |
|---|---|---|---|---|
| A1 | The built-in renderer `vscode.markdown-it-renderer` exposes `extendMarkdownIt`, and an extension renderer can extend it with `"extends": "vscode.markdown-it-renderer"` in `package.json`. | Not in the public API docs. Microsoft's own ipynb extension uses it for attachments, which is the only reason we think it will stay. | Microsoft renames the renderer, drops the hook, or moves Markdown cells off markdown-it. | `renderer/cue.js` sets `hasHook=false` and does nothing. All cues vanish. The 15-check DOM regression fails at its first check. |
| A2 | For a Markdown cell the renderer receives `state.env.outputItem.metadata`, which is the cell's metadata. | Not documented. Read from `MarkupCell` in `webviewPreloads.ts` (checked at commit `fd90a6de`). | Microsoft stops passing metadata into the renderer, or passes a cut-down copy. | Same as A1. |
| A3 | The tag path is `metadata.metadata.tags`. | This is the ipynb serializer's shape. It changed between 1.88 and 1.89 (before: `custom.metadata.tags`). It may change again. | A future serializer change. | `readNotebookCellTags` returns `[]`, so everything the extension does goes quiet, not just the cue. This also broke the pre-existing extension on 1.85 to 1.88. `engines.vscode` is now `^1.89.0` for that reason. |
| A4 | A Markdown cell's metadata has no `outputType` key; a Markdown output's metadata does. We use that to avoid cueing outputs. | A heuristic on an undocumented key. | The key is renamed. Then a Markdown output whose own metadata carries lookalike tags would get a cue. Ordinary outputs have no such tags, so impact is low. | A unit test (`renderer-parity.test.ts`) and the regression's `mdout` check. |
| A5 | The webview's HTML sanitiser lets a custom element (`<empinken-cue>`) with `data-eid`, `style`, `role` and `aria-label` through `html_block` tokens. | Sanitiser behaviour is not a contract. Tested on 1.89, 1.149 and 1.151 only. | A stricter sanitiser. | Wrapper missing from the DOM. The regression's attribute-allowlist check and first check fail. |
| A6 | Colours contributed by the extension are visible inside the webview as CSS variables named `--vscode-empinken-<name>`. | Mapping from colour id to variable name (dots become dashes) is known behaviour, not a documented promise for extension colours. User overrides in `workbench.colorCustomizations` were **not** tested. | A change in how colour variables are injected. | Computed colours in the DOM would be empty. The theme-colour check in the regression compares dark and light bar colours. |
| A7 | Cell input editors appear in `window.visibleTextEditors` with the `vscode-notebook-cell` scheme, so whole-line decorations can tint them. | Pre-existing design. Not guaranteed by the API. | Notebook cells stop being text editors in the editor model. | The existing integration tests and the editor-tint measurements. |
| A8 | Markdown cell previews are rendered inside shadow roots in a webview iframe. | Only matters to the test harness, see D1. | DOM restructure. | Harness reports no cells. |

## B. Workarounds and shortcuts inside `renderer/cue.js` and its wiring

1. **Lost first message (race).** When a notebook is already open as the window starts, the renderer's first `hello` reaches the extension host before the extension is listening and is dropped. The renderer retries at 250 ms, 500 ms, 1 s, 2 s, 4 s and 8 s, then gives up. Measured result: the cue appears about 255 ms after open in that case (2 to 5 ms when the notebook is opened later). We tried having the extension push its settings on activation; it made no difference (285, 253, 278 ms) and was removed. If the extension is disabled or fails to start, no cue ever appears.
   *Why it is a hack:* a retry loop standing in for a handshake. A cleaner design would have the extension push config when the renderer reports ready, but `requiresMessaging` gives no ready signal we could find.
2. **Fail-closed means no cue until settings arrive.** Chosen on purpose. The alternative, drawing cues with default tag names first, would show a wrong category for users with custom tag names. This is the right trade-off, but it is the cause of the 255 ms gap above.
3. **Tags are held in a JavaScript `Map` keyed by a counter.** The HTML only carries the counter (`data-eid`), never tag text, so notebook content cannot inject markup. The map is pruned past 5000 entries. The first version evicted the oldest entry even if that cell was still on screen, which would have removed its cue on the next settings change. Found while writing this document, fixed (`pruneRecords`, only entries not attached to a live element are dropped) and covered by a test that fails on the old code. State is module-global, so it is shared by every notebook open in the window.
4. **Logic duplicated from `src/tags.ts`.** Category order, legacy aliases (resolved by the extension and sent as data) and the precedence rule exist twice. `test/unit/renderer-parity.test.ts` checks every subset of 7 tags under 3 enabled-sets, which is the only protection against drift.
5. **Labels are English, hard-coded** in `cue.js` (`Learner`, `Tutor`, ...) and in the `aria-label` (`Learner cell`). The extension's `categoryLabels` are not sent. Not localised.
6. **Test hooks in production code.** `window.__empinkenDiag` (counters, a keys log capped at 50 entries) exists for the harness. It should be removed or put behind a build flag before release.
7. **Not type-checked, linted or bundled.** `cue.js` is a hand-written ES module outside the TypeScript project. The unit test loads it by reading the file, stripping `export` with a string replace, and running it in `vm` with hand-made stand-ins for `HTMLElement` and `customElements`. If the file gains `import`s, a second `export`, or newer DOM calls, the test breaks before the feature does.
8. **Layout side effects not measured.** The cue adds a 4 px border, 8 px padding, a label line and a 2 px margin to every tagged Markdown cell. That changes cell height. We saw no problem, but did not test scroll position stability on large notebooks.
9. **Accessibility is checked only to the accessibility tree.** Cued cells are exposed as `group` nodes named "Learner cell" and so on. No screen reader was run. A notebook with many tagged cells may be noisy for assistive technology, which is untested.
10. **Blank and collapsed cells get no cue.** A blank Markdown cell skips markdown-it entirely, so the hook never runs. A cell with its input collapsed hides the editor tint too.

## C. Editor-tint code (pre-existing, plus what we added)

1. The tint covers only the text lines of each cell input, not the cell frame. Selected rows lose the tint colour.
2. In dark and high-contrast themes the closest two categories are about 7.2 and 10.4 apart on the CIE colour-difference scale (about 2 is just noticeable). They are distinguishable but weak, so the label matters.
3. `CellHighlighter.refresh()` rebuilds a map of every open notebook cell on every event. With 1,020 cells open it costs about 5 ms of main-thread time per edit or scroll step. Small, but it grows with open cells. The research branch has a coalescing option; it saved work counts but not measurable time, so do not ship it.

## D. Research-only code that must come out before any release

| Item | Where |
|---|---|
| Settings `empinken.research.stripe` and `empinken.research.refresh` | `package.json`, `src/decorations.ts` |
| `CellHighlighter.stats` static counters, the scheduler (`schedule()`, `refreshMode()`), the `border` and `before` stripe variants | `src/decorations.ts` |
| `test/suite/perf.test.ts` (skipped unless `EMPINKEN_PERF=1`) and its line in `test/suite/index.ts` | `test/suite/` |
| `window.__empinkenDiag` | `renderer/cue.js` |

Keep: `src/plan.ts`, `src/rendererConfig.ts`, `renderer/cue.js` (after the diag hook), the two new unit-test files and the `engines.vscode` bump.

## E. The test harness is a hack by design (`research/harness/`)

None of this ships. It is described so the next person does not mistake it for a supported test setup.

1. **It drives VS Code through a debug port.** A launched dev host exposes Chrome DevTools on port 9333, and the scripts read the notebook webview's DOM through nested iframes and shadow roots. They depend on class names such as `.monaco-tokenized-source` and `.emptyMarkdownCell`. Any VS Code DOM change breaks them. Only one host can run at a time because the port is fixed.
2. **A second extension (`driver/`) polls a file.** It reads `cmd.jsonl` every 250 ms and runs commands, edits and settings changes, writing an acknowledgement per step. Two bugs in the first version were fixed: steps ran without waiting for each other, and a window reload replayed the whole step file, so the reload step re-ran itself in a loop. Step ids must be unique; the runner refuses a reused id.
3. **Commands used are not all public contracts.** `undo`, `redo`, `workbench.action.openEditorAtIndexN` (1-based), `notebook.cell.edit`, `notebook.cell.quitEdit` and `workbench.action.quit` are used by name.
4. **Fixed root directory and port.** Scripts assume a working directory (default `~/empinken-research`, override with `EMPINKEN_RESEARCH`) laid out as in `research/harness/README.md`, and the DevTools port `9333`. Port 9333 is still hard-coded in several scripts.
5. **Fixed sleeps.** Steps wait a fixed time before sampling. A slower machine may need longer.
6. **Pixel checks assume the setup used.** Screenshot scans assume the dark theme colours seen here and a 1882 px wide window.
7. **Teardown used to cause coredumps.** The first scripts stopped VS Code with SIGTERM on its process group. That kills the GPU helper first, VS Code then aborts with `FATAL: GPU process isn't usable. Goodbye.` and the kernel records a SIGTRAP coredump. This produced 51 coredumps (about 20 MB each; 41 of `/usr/share/code/code`, 10 of the downloaded builds) between 07:30 and 11:10 on 15 Dec 2026. The ones I lined up against run times (10:44 to 10:58) match harness teardowns; I did not individually match the earlier ones. They look like VS Code crashes but are our teardown. `hostquit.py` now quits through the driver instead (tested: exit code 0, no new dump). Existing dumps are in `/var/lib/systemd/coredump` and need `sudo` to clear.
8. **`--disable-gpu`.** Used because an earlier host died with "GPU process isn't usable". Cause not investigated. A local vision model was holding about 5.5 GB of the 8 GB GPU at the time, but that link is unverified.
9. **Isolation.** Hosts run with their own `HOME`, profile and extensions directory. The first pass did not set `HOME`, and VS Code wrote to `~/.vscode-shared/sharedStorage/state.vscdb`, which the normal VS Code also uses. That file was changed once (09:53:24) and not touched since.
10. **Fixtures are edited in memory only.** Several steps leave notebooks dirty on purpose. Never save them.
11. **Old builds are downloaded tarballs** from `update.code.visualstudio.com`, about 4.4 GB extracted. The repo's own integration harness cannot run on them (mocha 12 is an ES module and fails in their extension host), so DOM checks are the only coverage on 1.89.

## F. Not tested

A real screen reader, a keyboard-only session, VS Code builds between those listed (1.89, 1.90, 1.93, 1.96, 1.100, 1.149, 1.151-insider), macOS and Windows, user colour overrides, very large notebooks beyond 500 cells, and a human recognition test. No student or tutor has looked at it.

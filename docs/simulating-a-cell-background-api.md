# Simulating a "colour this notebook cell" API

Audience: extension authors who want to show a per-cell visual cue in VS Code's native notebook editor and found that the API does not let them.

Background: Autumn asked Microsoft for an API to set a notebook cell's background colour. As relayed by Autumn, Microsoft said they will not add one because there is too little interest. There is no stable API for it today. This document describes the workaround this repo uses, what it can and cannot do, and how to copy it. Everything here was verified on VS Code 1.89.0, 1.149.0 and 1.151.0-insider (see `docs/fragile-points.md` for what is not guaranteed).

## What was missing, and what stands in for it

An ideal API would look like "for this cell, apply this style (background, border, label), using theme colours". Without it, a notebook cell has two separate visual surfaces, and each needs its own mechanism:

| Surface | What the user sees | Mechanism used | What it can do |
|---|---|---|---|
| Code and raw cell **input** | The editable text area | `TextEditorDecorationType` applied to the cell's text editor (public API) | Tint the text lines. Cannot tint the cell frame, toolbar or gutter. |
| Markdown cell **preview** (rendered) | HTML in the notebook webview | A `notebookRenderer` that extends VS Code's built-in Markdown renderer (semi-public, see below) | Wrap the rendered content in your own element: border, background, label. |
| Code cell **outputs** | Output area | Not done. An output renderer could draw something, but it would add an output to the notebook. | n/a |

The data that decides the style is whatever you can read from `NotebookCell.metadata`. Here it is Jupyter cell tags, but nothing in the method depends on tags.

## Surface 1: the editor decoration (public API)

Each cell input is a normal `TextEditor` whose document uses the scheme `vscode-notebook-cell`. Find it and decorate the whole range:

```ts
const type = vscode.window.createTextEditorDecorationType({
  isWholeLine: true,
  backgroundColor: new vscode.ThemeColor('myext.learnerBackground'),
});
for (const editor of vscode.window.visibleTextEditors) {
  if (editor.document.uri.scheme !== 'vscode-notebook-cell') continue;
  const cell = notebook.getCells().find(c => c.document.uri.toString() === editor.document.uri.toString());
  editor.setDecorations(type, cell && shouldStyle(cell) ? [fullRange(editor.document)] : []);
}
```

Re-run it on: visible editors change, cell text change (the cell scheme), notebook document change (this covers metadata edits, moves, deletes), and configuration change. Always pass an empty array for non-matching types so a cleared tag clears the tint.

Measured limits (VS Code 1.149, Dark/Light/High Contrast):
- Only text lines are tinted, so an empty cell is one line.
- A collapsed input shows no tint.
- Selected rows show the selection colour, not your tint.
- A stripe is not available. `borderWidth: '0 0 0 3px'` draws a bar but paints the first character over it. An inline `before` bar avoids the overlap but pushes text 9 px right and skips wrapped lines. Neither was adopted.
- `overviewRulerLane: Left` is not a left border on the cell.
- Pick theme colours with alpha, with separate light, dark and high-contrast values, so users can override them in `workbench.colorCustomizations`.

## Surface 2: the Markdown preview (the part that needs a trick)

### How it works

The preview renders inside the notebook webview using markdown-it. Microsoft's own ipynb extension extends that renderer to resolve cell attachments (`extensions/ipynb/notebook-src/cellAttachmentRenderer.ts`). The same door lets you add a markdown-it rule that sees each cell's metadata:

1. **Manifest.** Contribute a renderer that extends the built-in one:
   ```json
   "notebookRenderer": [{
     "id": "myext.cell-cue",
     "displayName": "My cell cue",
     "entrypoint": { "extends": "vscode.markdown-it-renderer", "path": "./renderer/cue.js" },
     "requiresMessaging": "optional"
   }]
   ```
2. **Renderer module** (a browser ES module, not your extension host code). In `activate(ctx)` get the built-in renderer and register a rule:
   ```js
   export async function activate(ctx) {
     const md = await ctx.getRenderer('vscode.markdown-it-renderer');
     if (!md || !md.extendMarkdownIt) return;               // fail closed
     md.extendMarkdownIt(mdit => {
       mdit.core.ruler.push('my_cue', state => {
         const item = state.env && state.env.outputItem;
         const meta = item && item.metadata;                // the CELL's metadata, for Markdown cells
         ...decide category from meta...
         state.tokens.unshift(htmlBlock('<my-cue data-eid="1"><div></div>\n'));
         state.tokens.push(htmlBlock('</my-cue>\n'));
       });
     });
   }
   ```
   `htmlBlock` makes a `new state.Token('html_block', '', 0)` with `content` set and `block = true`. Wrapping the existing token stream, rather than replacing the renderer, keeps links, lists, maths, fenced code and attachments working. We compared rendered content between tagged and untagged copies of the same text and found it identical.
3. **Data stays out of HTML.** Do not put notebook-supplied strings into HTML or CSS. Keep the cell's data in a JavaScript `Map` in the renderer and put only a counter in the markup (`data-eid`). A custom element then looks its data up (see `renderer/cue.js`). Hostile tag text such as `<script>…` and `style-</empinken-cue><b>` produced no markup change in testing.
4. **Style with theme variables.** Colours you contribute in `package.json` `contributes.colors` reach the webview as `--vscode-<id with dots replaced by dashes>`, for example `var(--vscode-empinken-learnerIcon)`. They change live with the theme. This avoids hard-coded hex values.
5. **Settings reach the webview by messaging, not by reading configuration.** A renderer cannot read workspace settings. Extension side:
   ```ts
   const messaging = vscode.notebooks.createRendererMessaging('myext.cell-cue');
   const push = () => messaging.postMessage(resolvedSettings());          // to every webview
   vscode.workspace.onDidChangeConfiguration(e => { if (e.affectsConfiguration('myext')) push(); });
   messaging.onDidReceiveMessage(ev => { if (ev.message?.type === 'hello') messaging.postMessage(resolvedSettings(), ev.editor); });
   ```
   Send the *resolved* settings (the final list of tag names per category, the enabled switches), not raw configuration, so the renderer has no logic to keep in step. On the renderer side keep one live set of your elements and re-evaluate them all when a message arrives: previews then follow setting changes with no re-render.
6. **Handshake workaround.** A renderer that boots before the extension is listening has its first message dropped. Send `hello` again with backoff (this repo uses 250 ms, 500 ms, 1 s, 2 s, 4 s, 8 s) until config arrives, and draw nothing until then. Measured: the cue appears at about 255 ms for a notebook open at window start, 2 to 5 ms otherwise.

### Things that went wrong, so you can avoid them

- **Markdown outputs go through the same renderer.** Their metadata has an `outputType` key; a Markdown cell's does not. Skip anything with `outputType`, or an output with lookalike metadata gets styled. The first version of this renderer got that wrong.
- **Clear everything you set.** When a category goes away, remove `data-category`, `aria-label` and `role` as well as the colours. Settings changes left a stale "Learner cell" label on cleared cells until this was fixed.
- **Do not cap your cache by age alone.** An element that stays on screen keeps its record for as long as it exists. Evict only records whose element is gone. (The first version evicted the oldest record at 5000 entries, which would have un-cued a long-lived cell.)
- **Blank Markdown cells skip the renderer.** The built-in one does not run markdown-it on whitespace-only text, so a blank tagged cell has no cue. There is no way around that from this hook.
- **The metadata path differs by VS Code version.** Before 1.89, tags were at `custom.metadata.tags`; from 1.89 they are at `metadata.tags` (read as `meta.metadata.tags` inside the renderer). Set `engines.vscode` accordingly or support both.
- **Whole-line decoration of editor and preview must agree.** Keep one precedence rule and test the two copies against each other (this repo's `renderer-parity.test.ts` checks every combination of tags).

## How to test something like this

You cannot judge this from unit tests or from screenshots alone. This repo's harness (`research/harness/`) did the following:

1. Launch VS Code with an isolated profile, extensions directory and `HOME`, plus `--remote-debugging-port`, loading your extension and a small "driver" extension through `--extensionDevelopmentPath`.
2. The driver runs commands, edits cell metadata through `WorkspaceEdit` + `NotebookEdit.updateCellMetadata` (the same event path as user edits), changes settings, and writes a per-step acknowledgement including the notebook state.
3. Read the notebook webview through the Chrome DevTools Protocol. The webview is an iframe target; Markdown previews live in shadow roots inside it. Assert on the rendered DOM: category attribute, computed colours, `aria-label`, and a hash of the cell's content with the wrapper removed.
4. Take exact-pixel measurements from CDP screenshots for the editor surface (tinted row spans, bar columns). Do not rely on a small vision model for colours; ours invented a bar on an untagged cell.
5. Query the accessibility tree for each frame (`Page.getFrameTree`, then `Accessibility.getFullAXTree {frameId}`); the default call returns only the outer frame.
6. For cost, compare `Performance.getMetrics` `TaskDuration` on the workbench page before and after a burst of scripted edits, with and without your extension.
7. Quit the host through a command, not a signal (see `docs/fragile-points.md`, E7).
8. Run the same suite on several VS Code builds downloaded as tarballs. This is how the 1.88 to 1.89 metadata change was found.

## If an official API appears

Delete `renderer/`, the `notebookRenderer` entry, `src/rendererConfig.ts` and the messaging code, and replace `src/decorations.ts` with the official call. The pure decision code in `src/plan.ts` and the tag logic stay. The harness checks in `research/harness/regress.py` can be reused against the new implementation, since they assert on what the user sees.

## What this cannot do

Colour the cell frame or gutter; colour code-cell outputs; draw a stripe beside code input without side effects; cue a blank Markdown cell; show a cue before the extension has started (about a quarter of a second at window start); and it depends on three behaviours VS Code does not promise (see `docs/fragile-points.md`, A1 to A3).

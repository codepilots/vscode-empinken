# Empinken for VS Code

Empinken adds category indicators to VS Code's native Jupyter notebook editor. It uses the notebook's existing cell metadata tags; it does not install a kernel or replace the notebook editor. VS Code has no cell-background API, so it tints each tagged cell's editor area using text decorations (not the full cell frame). Rendered Markdown cells have no editor in preview mode, so they get a coloured bar, a light tint and a text label (Activity, Solution, Learner or Tutor) from a notebook renderer instead.

It is a VS Code companion to the [JupyterLab Empinken extension](https://github.com/innovationOUtside/jupyterlab_empinken_extension), which colours cell backgrounds from the same tags. Notebooks tagged in either editor work in the other.

## Install

Download or build `empinken-<version>.vsix`, then either:

- In VS Code, open **Extensions**, choose **…** › **Install from VSIX...**, and select the file; or
- Run `code --install-extension empinken-<version>.vsix`.

The [Jupyter extension](https://marketplace.visualstudio.com/items?itemName=ms-toolsai.jupyter) must also be installed.

Requires VS Code 1.89 or later. Before 1.89, VS Code supplied cell tags in a different place and Empinken could not see them.

## Use

Open an `.ipynb` file with the `jupyter-notebook` editor. Use the **Activity**, **Solution**, **Learner**, or **Tutor** buttons on the right side of a cell's status bar to tag that cell. To tag selected cells together, use the Command Palette or enable the notebook toolbar or editor title bar buttons in Settings. Run **Empinken: Clear Empinken Tags** to remove Empinken tags. Commands are undoable and do not save the notebook automatically.

The cell status bar and the **Empinken: Tagged Cells** Explorer view show tagged categories. The main status bar reports the focused cell's category. Cells carrying more than one recognized category display every category and are not changed unless a tag command is invoked.

Open the sidebar with **Ctrl+Shift+E** and expand **Empinken: Tagged Cells**, or run **View: Open View...** from the Command Palette and choose **Empinken: Tagged Cells**. The view stays available even when no notebook is active; activate a Jupyter notebook to populate it.

The sidebar groups cells under expandable category headings with cell counts, preserving notebook order within each group. Only categories with matching cells are shown. Cells with multiple categories appear in each matching group; malformed tags remain visible as warning entries.

Each category has a distinct icon: a lightbulb for Activity, a checkmark for Solution, a mortarboard for Learner, and a person for Tutor. Cell status-bar icons use the editor's foreground colour; VS Code's public API does not support individual colours there. Category colours appear in the sidebar and main status bar.

Learner also recognizes `style-student`; Tutor also recognizes `style-commentate`. Choosing either category on a legacy-tagged cell replaces its legacy tag with the canonical tag. Merely opening a notebook never changes its metadata.

## Settings

In VS Code Settings, look under **Extensions → Empinken**. Existing setting keys and your saved preferences are unchanged.

### Tag Buttons

| Location | Setting | Default |
| --- | --- | --- |
| Right side of each cell's status bar | `empinken.showToolbar.cellStatusBar` | On |
| Toolbar at the top of the notebook | `empinken.showToolbar.notebook` | Off |
| Editor title bar next to the tabs | `empinken.showToolbar.editorTitle` | Off |

The cell buttons appear only where VS Code shows a status bar (`notebook.showCellStatusBar`). Use `empinken.showToolbar.activity`, `.solution`, `.learner`, and `.tutor` to choose which buttons appear in the enabled locations. The Command Palette is unaffected.

### Cell Labels

`empinken.inlineIndicators.*` controls the category labels on the left side of each cell's status bar, separately from the buttons. The sidebar and main status bar are unaffected. Customize their colours with `empinken.activityIcon`, `empinken.solutionIcon`, `empinken.learnerIcon`, and `empinken.tutorIcon` in VS Code's `workbench.colorCustomizations`.

### Cell Highlights

`empinken.highlight.*` controls the cell editor tint and Markdown preview cue per category. Set tint colours with `empinken.activityBackground`, `empinken.solutionBackground`, `empinken.learnerBackground`, and `empinken.tutorBackground` in `workbench.colorCustomizations`. Cells with several categories use the first in the order Activity, Solution, Learner, Tutor.

### Tag Names

`empinken.tagPrefix` is prepended to the suffix set by `empinken.tags.activity`, `.solution`, `.learner`, or `.tutor`. The defaults produce `style-activity`, `style-solution`, `style-learner`, and `style-tutor`.

Changing settings does not edit notebooks. To use non-default tags in JupyterLab, configure matching cell tags and CSS there; the existing Empinken Lab stylesheet targets the default tags.

## Development

Run `npm install`, open this folder in VS Code, and press **F5**. The build runs automatically and a new Extension Development Host window opens. Open an `.ipynb` notebook in that window to try Empinken; use a copy of the test fixture if you want to experiment without changing it. Set breakpoints in the TypeScript source to debug. Restart the debug session after changing the source to rebuild it.

Run `npm run test:unit` for unit tests. `npm run test:integration` launches a VS Code extension host and requires the Jupyter extension/serializer to be available there. Set `VSCODE_EXECUTABLE_PATH` to an existing VS Code executable and `VSCODE_EXTENSIONS_DIR` to an extensions directory containing `ms-toolsai.jupyter` to use local installations.

Run `npm run package` to build an installable `dist/empinken-<version>.vsix`.

To publish a GitHub release, follow [RELEASING.md](RELEASING.md). In short, update `version`, commit and push to `main`, then run `npm run release`. Use `npm run release -- --dry-run` to check and build without publishing.

## Licence

MIT. See [LICENSE](LICENSE).

## Markdown preview cue

In the rendered preview of a Markdown cell, Empinken wraps tagged cells in a bar, tint and label that use the same colours as the editor tint (`empinken.*Icon` for the bar and label, `empinken.*Background` for the tint). The cue follows tag edits, undo and redo, and the `empinken.tagPrefix`, `empinken.tags.*` and `empinken.highlight.*` settings, without reloading the notebook. It never changes notebook content.

Known limits:

- It relies on VS Code behaviour that is not part of the documented extension API (the built-in Markdown renderer's `extendMarkdownIt` hook, and the cell metadata passed to it). If a VS Code update changes that, the cue disappears; the editor tint, status labels and sidebar are unaffected.
- A blank Markdown cell, or a cell whose input is collapsed, shows no cue.
- When a window opens with a notebook already restored, the cue appears about a quarter of a second after the notebook, because it waits for the extension to start.
- Labels are in English.

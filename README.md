# Empinken for VS Code

Empinken adds category indicators to VS Code's native Jupyter notebook editor. It uses the notebook's existing cell metadata tags; it does not install a kernel or replace the notebook editor. VS Code has no cell-background API, so it tints each tagged cell's editor area using text decorations (not the full cell frame).

It is a VS Code companion to the [JupyterLab Empinken extension](https://github.com/innovationOUtside/jupyterlab_empinken_extension), which colours cell backgrounds from the same tags. Notebooks tagged in either editor work in the other.

## Install

Download or build `empinken-<version>.vsix`, then either:

- In VS Code, open **Extensions**, choose **…** › **Install from VSIX...**, and select the file; or
- Run `code --install-extension empinken-<version>.vsix`.

The [Jupyter extension](https://marketplace.visualstudio.com/items?itemName=ms-toolsai.jupyter) must also be installed.

## Use

Open an `.ipynb` file with the `jupyter-notebook` editor. Use **Activity**, **Solution**, **Learner**, or **Tutor** in the notebook toolbar or Command Palette to tag the selected cells. Run **Empinken: Clear Empinken Tags** to remove Empinken tags. Commands are undoable and do not save the notebook automatically.

The cell status bar and the **Empinken: Tagged Cells** Explorer view show tagged categories. The main status bar reports the focused cell's category. Cells carrying more than one recognized category display every category and are not changed unless a tag command is invoked.

Open the sidebar with **Ctrl+Shift+E** and expand **Empinken: Tagged Cells**, or run **View: Open View...** from the Command Palette and choose **Empinken: Tagged Cells**. The view stays available even when no notebook is active; activate a Jupyter notebook to populate it.

The sidebar groups cells under expandable category headings with cell counts, preserving notebook order within each group. Only categories with matching cells are shown. Cells with multiple categories appear in each matching group; malformed tags remain visible as warning entries.

Each category has a distinct icon: a lightbulb for Activity, a checkmark for Solution, a mortarboard for Learner, and a person for Tutor. Cell status-bar icons use the editor's foreground colour; VS Code's public API does not support individual colours there. Category colours appear in the sidebar and main status bar.

Learner also recognizes `style-student`; Tutor also recognizes `style-commentate`. Choosing either category on a legacy-tagged cell replaces its legacy tag with the canonical tag. Merely opening a notebook never changes its metadata.

## Settings

- `empinken.highlight.activity`, `.solution`, `.learner`, and `.tutor` toggle the cell tint per category. Tint colours are `empinken.activityBackground`, `empinken.solutionBackground`, `empinken.learnerBackground` and `empinken.tutorBackground` in `workbench.colorCustomizations`. Cells with several categories use the first in the order Activity, Solution, Learner, Tutor.

- `empinken.tagPrefix` is prepended to each configured tag-name suffix. The default prefix and suffixes produce `style-activity`, `style-solution`, `style-learner`, and `style-tutor`.
- `empinken.tags.activity`, `.solution`, `.learner`, and `.tutor` set those suffixes.
- `empinken.showToolbar.*` controls each corresponding notebook-toolbar command.
- `empinken.inlineIndicators.*` controls each corresponding cell status-bar indicator. The sidebar and main status bar remain available.
- Customize sidebar and main status-bar colours with `empinken.activityIcon`, `empinken.solutionIcon`, `empinken.learnerIcon`, and `empinken.tutorIcon` in VS Code `workbench.colorCustomizations`.

Changing display settings does not edit notebooks. To use non-default tags in JupyterLab, configure matching cell tags and CSS there; the existing Empinken Lab stylesheet targets the default tags.

## Development

Run `npm install`, open this folder in VS Code, and press **F5**. The build runs automatically and a new Extension Development Host window opens. Open an `.ipynb` notebook in that window to try Empinken; use a copy of the test fixture if you want to experiment without changing it. Set breakpoints in the TypeScript source to debug. Restart the debug session after changing the source to rebuild it.

Run `npm run test:unit` for unit tests. `npm run test:integration` launches a VS Code extension host and requires the Jupyter extension/serializer to be available there. Set `VSCODE_EXECUTABLE_PATH` to an existing VS Code executable and `VSCODE_EXTENSIONS_DIR` to an extensions directory containing `ms-toolsai.jupyter` to use local installations.

Run `npm run package` to build an installable `dist/empinken-<version>.vsix`.

To publish a GitHub release, follow [RELEASING.md](RELEASING.md). In short, update `version`, commit and push to `main`, then run `npm run release`. Use `npm run release -- --dry-run` to check and build without publishing.

## Licence

MIT. See [LICENSE](LICENSE).

## Research notes

A branch-local study of how to show a cell's category at a glance in the Markdown preview (a notebook-renderer cue) is written up in [`docs/visual-cues-research.md`](docs/visual-cues-research.md). Known fragile points are in [`docs/fragile-points.md`](docs/fragile-points.md); the technique for other extension authors is in [`docs/simulating-a-cell-background-api.md`](docs/simulating-a-cell-background-api.md). This is research, not released behaviour.

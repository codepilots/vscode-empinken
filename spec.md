# Specification: Empinken for VS Code

## Goal

Add Empinken’s notebook categories to VS Code’s **native Jupyter editor**, using labels and coloured indicators rather than cell backgrounds.

**Limitation:** VS Code’s public notebook API does not expose per-cell background colours. Indicators will therefore not reproduce JupyterLab’s full-cell colouring.

## Categories and compatibility

Use the existing Jupyter cell metadata tags:

| Category | Tag | Legacy tag | JupyterLab light / dark |
|---|---|---|---|
| Activity | `style-activity` | — | `#ADD8E6` / `#284B63` |
| Solution | `style-solution` | — | `#90EE90` / `#285C38` |
| Learner | `style-learner` | `style-student` | `#FFFFE0` / `#605322` |
| Tutor | `style-tutor` | `style-commentate` | `#FFB6C1` / `#713640` |

Tags are stored in the notebook’s existing cell metadata:

```json
"metadata": {
  "tags": ["existing-tag", "style-activity"]
}
```

Opening a notebook must not modify it. Legacy tags are recognised without being rewritten automatically.

## User interface

- Provide four tag buttons: **Activity**, **Solution**, **Learner** and **Tutor**. Show them in the cell status bar by default; allow them in the notebook toolbar and editor title bar as opt-in placements. Also expose the commands in the Command Palette.
- Show the category as a label and distinct icon in the cell status bar where VS Code displays it: lightbulb for Activity, checkmark for Solution, mortarboard for Learner, and person for Tutor.
- Show the focused cell’s category in the main VS Code status bar.
- Provide an **Empinken: Tagged Cells** sidebar grouping tagged cells by category under expandable headings with cell counts. Omit empty groups and preserve notebook order within each group. Cells with multiple categories appear in every matching group; malformed tags remain visible as warning entries. Each entry has a category label and coloured category icon; selecting it reveals the cell.

Cell status bars can be hidden by VS Code, including when Markdown is rendered. The main status bar and sidebar provide alternatives.

Sidebar icon colours use the existing palette’s darker shades on light themes and lighter shades on dark themes for contrast. Labels must remain understandable without colour.

## Editing behaviour

- Toolbar and Command Palette commands operate independently on every selected cell. A cell status-bar button operates only on its own cell.
- If the chosen current tag exists, remove it. Otherwise remove the other recognised Empinken tags and add the chosen tag.
- Selecting **Learner** on a cell with `style-student` replaces it with `style-learner`; Tutor behaves likewise for `style-commentate`.
- Offer a **Clear Empinken Tags** command.
- Preserve unrelated tags, metadata, source, outputs and attachments.
- Apply a multi-cell action as one undoable edit. Do not save automatically.
- If tags are malformed or an edit fails, report the problem without silently overwriting data.

If a cell already has conflicting Empinken tags, show all recognised categories and leave them unchanged until the user acts.

## Settings

Provide settings for:

- Tag prefix, defaulting to `style-`, and the four tag names.
- Visibility of each tag button location, category button, cell label and highlight, grouped by purpose in the Settings editor.
- Sidebar indicator colours through VS Code theme colour customisation.

Changing display settings must not change notebook metadata. Non-default tags require matching JupyterLab configuration and CSS; the existing Lab stylesheet targets the default tags.

## Technical requirements

- Implement in TypeScript using stable VS Code notebook APIs.
- Target `.ipynb` notebooks using the existing `jupyter-notebook` editor and serializer; do not replace the editor or implement a kernel.
- Use notebook metadata edits, not direct file rewrites.
- Refresh indicators when cells, tags, selections, settings or the active notebook change.
- Support code, Markdown and raw cells. Preserve normal VS Code save, undo and execution workflows.
- No network access or telemetry is required.

## Acceptance criteria

1. Existing canonical and legacy tags appear correctly without making the notebook dirty.
2. Tagging one or several cells preserves unrelated metadata and supports undo/redo.
3. A notebook edited in VS Code retains its tags and displays the corresponding colours when opened in JupyterLab with default settings.
4. Labels remain available through the sidebar when an inline status bar is hidden.
5. Theme and visibility changes update indicators without changing notebook contents.
6. Automated tests cover tag mapping, aliases, conflicts, multi-cell edits, error handling and notebook round-tripping; integration tests run in a VS Code extension host.

**References:** existing `README.md`, `settings`, `tag commands`, and the [VS Code Notebook API](https://code.visualstudio.com/api/extension-guides/notebook).
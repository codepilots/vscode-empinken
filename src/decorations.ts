import * as vscode from 'vscode';
import { Category, TagConfiguration, categories, getRecognizedCategories, pickHighlightCategory, readNotebookCellTags } from './tags';

const notebookType = 'jupyter-notebook';
const cellScheme = 'vscode-notebook-cell';

export const categoryBackgrounds: Record<Category, string> = {
  activity: 'empinken.activityBackground',
  solution: 'empinken.solutionBackground',
  learner: 'empinken.learnerBackground',
  tutor: 'empinken.tutorBackground'
};

/**
 * VS Code has no per-cell background API, but each notebook cell's input is an ordinary
 * TextEditor, so whole-line text decorations colour the cell's editor area.
 */
export class CellHighlighter implements vscode.Disposable {
  private readonly types: Record<Category, vscode.TextEditorDecorationType>;

  constructor(private readonly getConfig: () => TagConfiguration) {
    const make = (category: Category): vscode.TextEditorDecorationType =>
      vscode.window.createTextEditorDecorationType({
        isWholeLine: true,
        backgroundColor: new vscode.ThemeColor(categoryBackgrounds[category]),
        overviewRulerColor: new vscode.ThemeColor(categoryBackgrounds[category]),
        overviewRulerLane: vscode.OverviewRulerLane.Left
      });
    this.types = {
      activity: make('activity'),
      solution: make('solution'),
      learner: make('learner'),
      tutor: make('tutor')
    };
  }

  refresh(): void {
    const configuration = vscode.workspace.getConfiguration('empinken');
    const enabled = new Set(categories.filter(c => configuration.get<boolean>(`highlight.${c}`, true)));
    const config = this.getConfig();

    const cells = new Map<string, vscode.NotebookCell>();
    for (const notebook of vscode.workspace.notebookDocuments) {
      if (notebook.notebookType !== notebookType) {
        continue;
      }
      for (const cell of notebook.getCells()) {
        cells.set(cell.document.uri.toString(), cell);
      }
    }

    for (const editor of vscode.window.visibleTextEditors) {
      if (editor.document.uri.scheme !== cellScheme) {
        continue;
      }
      const cell = cells.get(editor.document.uri.toString());
      let chosen: Category | undefined;
      if (cell) {
        try {
          chosen = pickHighlightCategory(getRecognizedCategories(readNotebookCellTags(cell.metadata), config), enabled);
        } catch {
          chosen = undefined; // malformed tags: leave unhighlighted
        }
      }
      const last = editor.document.lineAt(Math.max(0, editor.document.lineCount - 1));
      const range = new vscode.Range(0, 0, last.lineNumber, last.range.end.character);
      for (const category of categories) {
        editor.setDecorations(this.types[category], category === chosen ? [range] : []);
      }
    }
  }

  dispose(): void {
    for (const category of categories) {
      this.types[category].dispose();
    }
  }
}

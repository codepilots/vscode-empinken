import * as vscode from 'vscode';
import { Category, TagConfiguration, categories } from './tags';
import { planCellDecoration } from './plan';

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
      const last = editor.document.lineAt(Math.max(0, editor.document.lineCount - 1));
      const plan = planCellDecoration(cell?.metadata, config, enabled, editor.document.lineCount, last.range.end.character);
      const range = plan.range ? new vscode.Range(plan.range[0], plan.range[1], plan.range[2], plan.range[3]) : undefined;
      for (const category of categories) {
        editor.setDecorations(this.types[category], category === plan.category && range ? [range] : []);
      }
    }
  }

  dispose(): void {
    for (const category of categories) {
      this.types[category].dispose();
    }
  }
}

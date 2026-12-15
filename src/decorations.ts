import * as vscode from 'vscode';
import { Category, TagConfiguration, categories, categoryColors } from './tags';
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
  private types!: Record<Category, vscode.TextEditorDecorationType>;
  private mode = '';

  constructor(private readonly getConfig: () => TagConfiguration) {
    this.rebuildTypes();
  }

  /** Research switch (empinken.research.stripe): none = shipped tint only, border = 3px border, before = inline 'before' bar per line. */
  private currentMode(): string {
    return vscode.workspace.getConfiguration('empinken').get<string>('research.stripe', 'none');
  }

  private rebuildTypes(): void {
    if (this.types) {
      for (const category of categories) {
        this.types[category].dispose();
      }
    }
    this.mode = this.currentMode();
    const make = (category: Category): vscode.TextEditorDecorationType => {
      const options: vscode.DecorationRenderOptions = {
        isWholeLine: true,
        backgroundColor: new vscode.ThemeColor(categoryBackgrounds[category]),
        overviewRulerColor: new vscode.ThemeColor(categoryBackgrounds[category]),
        overviewRulerLane: vscode.OverviewRulerLane.Left
      };
      if (this.mode === 'border') {
        options.borderStyle = 'solid';
        options.borderWidth = '0 0 0 3px';
        options.borderColor = new vscode.ThemeColor(categoryColors[category]);
      }
      if (this.mode === 'before') {
        options.before = {
          contentText: '\u200b',
          backgroundColor: new vscode.ThemeColor(categoryColors[category]),
          width: '3px',
          margin: '0 6px 0 0'
        };
      }
      return vscode.window.createTextEditorDecorationType(options);
    };
    this.types = { activity: make('activity'), solution: make('solution'), learner: make('learner'), tutor: make('tutor') };
  }

  /** Research instrumentation: counters read by test/suite/perf.test.ts. */
  static stats = { refreshes: 0, cellsMapped: 0, editorsVisited: 0, setDecorationsCalls: 0 };

  private timer: ReturnType<typeof setTimeout> | undefined;

  /** Research: 'eager' = shipped behaviour, 'coalesced' = one refresh per event burst, 'coalesced+visible' = also map only notebooks with a visible editor. */
  private refreshMode(): string {
    return vscode.workspace.getConfiguration('empinken').get<string>('research.refresh', 'eager');
  }

  schedule(): void {
    if (this.refreshMode() === 'eager') {
      this.refresh();
      return;
    }
    if (!this.timer) {
      this.timer = setTimeout(() => {
        this.timer = undefined;
        this.refresh();
      }, 0);
    }
  }

  refresh(): void {
    CellHighlighter.stats.refreshes++;
    if (this.currentMode() !== this.mode) {
      this.rebuildTypes();
    }
    const configuration = vscode.workspace.getConfiguration('empinken');
    const enabled = new Set(categories.filter(c => configuration.get<boolean>(`highlight.${c}`, true)));
    const config = this.getConfig();

    const cells = new Map<string, vscode.NotebookCell>();
    const visibleOnly = this.refreshMode() === 'coalesced+visible';
    const visibleNotebooks = new Set(vscode.window.visibleNotebookEditors.map(e => e.notebook));
    for (const notebook of vscode.workspace.notebookDocuments) {
      if (notebook.notebookType !== notebookType || (visibleOnly && !visibleNotebooks.has(notebook))) {
        continue;
      }
      for (const cell of notebook.getCells()) {
        cells.set(cell.document.uri.toString(), cell);
        CellHighlighter.stats.cellsMapped++;
      }
    }

    for (const editor of vscode.window.visibleTextEditors) {
      if (editor.document.uri.scheme !== cellScheme) {
        continue;
      }
      const cell = cells.get(editor.document.uri.toString());
      const lastLine = editor.document.lineAt(Math.max(0, editor.document.lineCount - 1));
      const plan = planCellDecoration(cell?.metadata, config, enabled, editor.document.lineCount, lastLine.range.end.character);
      let ranges: vscode.Range[] = [];
      if (plan.range) {
        ranges = this.mode === 'before'
          ? Array.from({ length: editor.document.lineCount }, (_, line) => new vscode.Range(line, 0, line, 0))
          : [new vscode.Range(plan.range[0], plan.range[1], plan.range[2], plan.range[3])];
      }
      for (const category of categories) {
        editor.setDecorations(this.types[category], category === plan.category ? ranges : []);
        CellHighlighter.stats.setDecorationsCalls++;
      }
      CellHighlighter.stats.editorsVisited++;
    }
  }

  dispose(): void {
    if (this.timer) {
      clearTimeout(this.timer);
    }
    for (const category of categories) {
      this.types[category].dispose();
    }
  }
}

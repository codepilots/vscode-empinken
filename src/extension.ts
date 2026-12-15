import * as vscode from 'vscode';
import {
  Category,
  MalformedTagsError,
  TagConfiguration,
  categories,
  categoryColors,
  categoryIcons,
  categoryLabels,
  changeCategoryTags,
  getRecognizedCategories,
  readNotebookCellTags,
  updateNotebookCellTags
} from './tags';
import { CellHighlighter } from './decorations';
import { buildRendererConfig } from './rendererConfig';

const notebookType = 'jupyter-notebook';

function getTagConfiguration(): TagConfiguration {
  const configuration = vscode.workspace.getConfiguration('empinken');
  const prefix = configuration.get<string>('tagPrefix', 'style-');
  return {
    activity: `${prefix}${configuration.get<string>('tags.activity', 'activity')}`,
    solution: `${prefix}${configuration.get<string>('tags.solution', 'solution')}`,
    learner: `${prefix}${configuration.get<string>('tags.learner', 'learner')}`,
    tutor: `${prefix}${configuration.get<string>('tags.tutor', 'tutor')}`
  };
}

function isNotebookEditor(editor: vscode.NotebookEditor | undefined): editor is vscode.NotebookEditor {
  return editor?.notebook.notebookType === notebookType;
}

function selectedCellIndexes(editor: vscode.NotebookEditor): number[] {
  const indexes = new Set<number>();
  for (const range of editor.selections) {
    const end = Math.min(range.end, editor.notebook.cellCount);
    for (let index = Math.max(0, range.start); index < end; index++) {
      indexes.add(index);
    }
  }
  if (indexes.size === 0 && editor.notebook.cellCount > 0) {
    indexes.add(Math.min(editor.selection.start, editor.notebook.cellCount - 1));
  }
  return [...indexes].sort((a, b) => a - b);
}

function isCategory(value: unknown): value is Category {
  return categories.some(category => category === value);
}

function showMalformedTagsError(cellIndex: number): void {
  void vscode.window.showErrorMessage(
    `Empinken could not update cell ${cellIndex + 1}: metadata "tags" must be an array of strings. No cells were changed.`
  );
}

async function updateNotebookCells(
  notebook: vscode.NotebookDocument,
  indexes: number[],
  category: Category | undefined
): Promise<void> {
  const config = getTagConfiguration();
  const edit = new vscode.WorkspaceEdit();
  const notebookEdits: vscode.NotebookEdit[] = [];

  try {
    for (const index of indexes) {
      const cell = notebook.cellAt(index);
      const tags = readNotebookCellTags(cell.metadata);
      const updatedTags = changeCategoryTags(tags, category, config);
      if (updatedTags.length === tags.length && updatedTags.every((tag, i) => tag === tags[i])) {
        continue;
      }

      const metadata = updateNotebookCellTags(cell.metadata, updatedTags);
      notebookEdits.push(vscode.NotebookEdit.updateCellMetadata(index, metadata));
    }
  } catch (error) {
    if (error instanceof MalformedTagsError) {
      const malformedIndex = indexes.find(index => {
        try {
          readNotebookCellTags(notebook.cellAt(index).metadata);
          return false;
        } catch (readError) {
          return readError instanceof MalformedTagsError;
        }
      });
      showMalformedTagsError(malformedIndex ?? indexes[0] ?? 0);
      return;
    }
    void vscode.window.showErrorMessage(`Empinken could not prepare the notebook edit: ${String(error)}`);
    return;
  }

  if (notebookEdits.length === 0) {
    return;
  }

  try {
    edit.set(notebook.uri, notebookEdits);
    const applied = await vscode.workspace.applyEdit(edit);
    if (!applied) {
      void vscode.window.showErrorMessage('Empinken could not apply the notebook edit. No changes were saved.');
    }
  } catch (error) {
    void vscode.window.showErrorMessage(`Empinken could not apply the notebook edit: ${String(error)}`);
  }
}

async function updateSelectedCells(category: Category | undefined): Promise<void> {
  const editor = vscode.window.activeNotebookEditor;
  if (!isNotebookEditor(editor)) {
    void vscode.window.showInformationMessage('Open a Jupyter notebook to use Empinken tag commands.');
    return;
  }
  await updateNotebookCells(editor.notebook, selectedCellIndexes(editor), category);
}

async function updateCellByUri(notebookUri: string, cellUri: string, categoryValue: unknown): Promise<void> {
  if (!isCategory(categoryValue)) {
    throw new Error('Empinken received an invalid category for a cell status bar action.');
  }
  const notebook = vscode.workspace.notebookDocuments.find(document =>
    document.uri.toString() === notebookUri && document.notebookType === notebookType
  );
  if (!notebook) {
    void vscode.window.showInformationMessage('Open the Jupyter notebook again to use this Empinken cell action.');
    return;
  }
  const index = Array.from({ length: notebook.cellCount }, (_, cellIndex) => cellIndex)
    .find(cellIndex => notebook.cellAt(cellIndex).document.uri.toString() === cellUri);
  if (index === undefined) {
    void vscode.window.showInformationMessage('This Empinken cell action is no longer available.');
    return;
  }
  await updateNotebookCells(notebook, [index], categoryValue);
}

type TaggedTreeItem = TaggedCellGroup | TaggedCellItem;

export class TaggedCellsProvider implements vscode.TreeDataProvider<TaggedTreeItem> {
  private readonly changeEmitter = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changeEmitter.event;
  private document: vscode.NotebookDocument | undefined;

  setDocument(document: vscode.NotebookDocument | undefined): void {
    this.document = document?.notebookType === notebookType ? document : undefined;
    this.refresh();
  }

  refresh(): void {
    this.changeEmitter.fire();
  }

  getTreeItem(element: TaggedTreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(element?: TaggedTreeItem): TaggedTreeItem[] {
    if (element) {
      return element instanceof TaggedCellGroup ? element.children : [];
    }
    if (!this.document) {
      return [];
    }
    const config = getTagConfiguration();
    const groups = new Map<Category, TaggedCellItem[]>();
    const malformedItems: TaggedCellItem[] = [];
    for (let index = 0; index < this.document.cellCount; index++) {
      const cell = this.document.cellAt(index);
      try {
        const taggedCategories = getRecognizedCategories(readNotebookCellTags(cell.metadata), config);
        for (const category of taggedCategories) {
          const item = new TaggedCellItem(this.document, index, taggedCategories, category);
          const children = groups.get(category);
          if (children) {
            children.push(item);
          } else {
            groups.set(category, [item]);
          }
        }
      } catch (error) {
        if (!(error instanceof MalformedTagsError)) {
          throw error;
        }
        malformedItems.push(new TaggedCellItem(this.document, index, [], undefined));
      }
    }
    return [
      ...categories.flatMap(category => {
        const children = groups.get(category);
        return children ? [new TaggedCellGroup(category, children)] : [];
      }),
      ...malformedItems
    ];
  }

  dispose(): void {
    this.changeEmitter.dispose();
  }
}

class TaggedCellGroup extends vscode.TreeItem {
  constructor(category: Category, readonly children: TaggedCellItem[]) {
    super(categoryLabels[category], vscode.TreeItemCollapsibleState.Expanded);
    this.id = `empinken.category.${category}`;
    this.description = String(children.length);
    this.iconPath = new vscode.ThemeIcon(categoryIcons[category], new vscode.ThemeColor(categoryColors[category]));
  }
}

class TaggedCellItem extends vscode.TreeItem {
  constructor(
    document: vscode.NotebookDocument,
    index: number,
    taggedCategories: Category[],
    category: Category | undefined
  ) {
    const malformed = category === undefined;
    const labels = taggedCategories.map(category => categoryLabels[category]);
    super(
      malformed ? `Malformed tags · Cell ${index + 1}` : `${labels.join(' / ')} · Cell ${index + 1}`,
      vscode.TreeItemCollapsibleState.None
    );
    this.description = document.uri.path.split('/').pop();
    this.tooltip = malformed
      ? `${document.uri.fsPath} — Cell metadata tags must be an array of strings.`
      : `${document.uri.fsPath} — ${labels.join(', ')}`;
    this.iconPath = category === undefined
      ? new vscode.ThemeIcon('warning')
      : new vscode.ThemeIcon(categoryIcons[category], new vscode.ThemeColor(categoryColors[category]));
    this.command = {
      command: 'empinken.revealCell',
      title: 'Reveal Tagged Cell',
      arguments: [document.uri.toString(), index]
    };
  }
}

function visibleInlineCategories(): Set<Category> {
  const configuration = vscode.workspace.getConfiguration('empinken');
  return new Set(categories.filter(category => configuration.get<boolean>(`inlineIndicators.${category}`, true)));
}

export function createCellStatusBarProvider(): vscode.NotebookCellStatusBarItemProvider {
  return {
    onDidChangeCellStatusBarItems: cellStatusBarChange.event,
    provideCellStatusBarItems(cell) {
      if (cell.notebook.notebookType !== notebookType) {
        return [];
      }
      const config = getTagConfiguration();
      const allowed = visibleInlineCategories();
      const taggedCategories = getRecognizedCategories(readNotebookCellTags(cell.metadata), config)
        .filter(category => allowed.has(category));
      const indicators = taggedCategories.map(category => {
        const item = new vscode.NotebookCellStatusBarItem(
          `$(${categoryIcons[category]}) ${categoryLabels[category]}`,
          vscode.NotebookCellStatusBarAlignment.Left
        );
        item.tooltip = `${categoryLabels[category]} cell`;
        return item;
      });
      if (!vscode.workspace.getConfiguration('empinken').get<boolean>('showToolbar.cellStatusBar', true)) {
        return indicators;
      }
      const actions = categories
        .filter(category => vscode.workspace.getConfiguration('empinken')
          .get<boolean>(`showToolbar.${category}`, true))
        .map(category => {
          const item = new vscode.NotebookCellStatusBarItem(
            `$(${categoryIcons[category]})`,
            vscode.NotebookCellStatusBarAlignment.Right
          );
          item.tooltip = `Tag this cell as ${categoryLabels[category]}`;
          item.priority = categories.length - categories.indexOf(category);
          item.command = {
            command: 'empinken.tagCell',
            title: `Tag Cell as ${categoryLabels[category]}`,
            arguments: [cell.notebook.uri.toString(), cell.document.uri.toString(), category]
          };
          return item;
        });
      return [...indicators, ...actions];
    }
  };
}

const cellStatusBarChange = new vscode.EventEmitter<void>();

function updateMainStatusBar(statusBar: vscode.StatusBarItem): void {
  const editor = vscode.window.activeNotebookEditor;
  if (!isNotebookEditor(editor) || editor.notebook.cellCount === 0) {
    statusBar.hide();
    return;
  }
  const index = Math.min(editor.selection.start, editor.notebook.cellCount - 1);
  const cell = editor.notebook.cellAt(index);
  const taggedCategories = getRecognizedCategories(readNotebookCellTags(cell.metadata), getTagConfiguration());
  if (taggedCategories.length === 0) {
    statusBar.hide();
    return;
  }
  const labels = taggedCategories.map(category => categoryLabels[category]);
  const indicators = taggedCategories.map(category => `$(${categoryIcons[category]}) ${categoryLabels[category]}`);
  statusBar.text = `Empinken: ${indicators.join(' / ')}`;
  statusBar.color = new vscode.ThemeColor(categoryColors[taggedCategories[0]]);
  statusBar.tooltip = `Focused cell ${index + 1}: ${labels.join(', ')}`;
  statusBar.show();
}

async function revealCell(uriString: string, index: number): Promise<void> {
  const uri = vscode.Uri.parse(uriString);
  let editor = vscode.window.activeNotebookEditor;
  if (!editor || editor.notebook.uri.toString() !== uri.toString()) {
    const document = await vscode.workspace.openNotebookDocument(uri);
    editor = await vscode.window.showNotebookDocument(document);
  }
  if (index >= 0 && index < editor.notebook.cellCount) {
    const selection = new vscode.NotebookRange(index, index + 1);
    editor.selection = selection;
    editor.revealRange(selection);
  }
}

export function activate(context: vscode.ExtensionContext): void {
  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 10);
  statusBar.name = 'Empinken focused cell category';
  const treeProvider = new TaggedCellsProvider();
  const treeView = vscode.window.createTreeView('empinken.taggedCells', { treeDataProvider: treeProvider });

  const highlighter = new CellHighlighter(getTagConfiguration);

  const rendererMessaging = vscode.notebooks.createRendererMessaging('empinken.markdown-cue');
  const rendererConfig = () => {
    const configuration = vscode.workspace.getConfiguration('empinken');
    const enabled = new Set(categories.filter(c => configuration.get<boolean>(`highlight.${c}`, true)));
    return buildRendererConfig(getTagConfiguration(), enabled);
  };
  const pushRendererConfig = (): void => {
    void rendererMessaging.postMessage(rendererConfig());
  };

  const refreshIndicators = (): void => {
    cellStatusBarChange.fire();
    highlighter.refresh();
    treeProvider.setDocument(vscode.window.activeNotebookEditor?.notebook);
    try {
      updateMainStatusBar(statusBar);
    } catch (error) {
      statusBar.hide();
      void vscode.window.showErrorMessage(`Empinken could not read the focused cell metadata: ${String(error)}`);
    }
  };

  const commands: Array<[string, Category | undefined]> = [
    ['empinken.tagActivity', 'activity'],
    ['empinken.tagSolution', 'solution'],
    ['empinken.tagLearner', 'learner'],
    ['empinken.tagTutor', 'tutor'],
    ['empinken.clearTags', undefined]
  ];
  for (const [command, category] of commands) {
    context.subscriptions.push(vscode.commands.registerCommand(command, () => updateSelectedCells(category)));
  }
  context.subscriptions.push(
    vscode.commands.registerCommand('empinken.tagCell', updateCellByUri),
    vscode.commands.registerCommand('empinken.revealCell', revealCell),
    vscode.workspace.onDidChangeNotebookDocument(refreshIndicators),
    vscode.window.onDidChangeActiveNotebookEditor(refreshIndicators),
    vscode.window.onDidChangeNotebookEditorSelection(refreshIndicators),
    vscode.workspace.onDidChangeConfiguration(event => {
      if (event.affectsConfiguration('empinken')) {
        pushRendererConfig();
        refreshIndicators();
      }
    }),
    vscode.window.onDidChangeActiveTextEditor(refreshIndicators),
    vscode.window.onDidChangeVisibleTextEditors(() => highlighter.refresh()),
    vscode.workspace.onDidChangeTextDocument(event => {
      if (event.document.uri.scheme === 'vscode-notebook-cell') {
        highlighter.refresh();
      }
    }),
    rendererMessaging.onDidReceiveMessage(event => {
      if (event.message?.type === 'hello') {
        void rendererMessaging.postMessage(rendererConfig(), event.editor);
      }
    }),
    vscode.notebooks.registerNotebookCellStatusBarItemProvider(
      notebookType,
      createCellStatusBarProvider()
    ),
    statusBar,
    highlighter,
    treeProvider,
    treeView,
    cellStatusBarChange
  );
  refreshIndicators();
}

export function deactivate(): void {}

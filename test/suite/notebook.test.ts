import * as assert from 'assert';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { TaggedCellsProvider, createCellStatusBarProvider } from '../../src/extension';

suite('Empinken notebook extension host', () => {
  test('opens the tagged-cells view and activates Empinken without an active notebook', async function () {
    this.timeout(15000);
    const document = await vscode.workspace.openTextDocument({ language: 'plaintext' });
    await vscode.window.showTextDocument(document);
    try {
      assert.strictEqual(vscode.window.activeNotebookEditor, undefined);
      await vscode.commands.executeCommand('empinken.taggedCells.focus');
      const extension = vscode.extensions.getExtension('empinken.empinken');
      const deadline = Date.now() + 10000;
      while (extension && !extension.isActive && Date.now() < deadline) {
        await new Promise<void>(resolve => setTimeout(resolve, 20));
      }
      assert.ok(extension?.isActive, 'Opening the view should activate Empinken without a notebook');
    } finally {
      await vscode.commands.executeCommand('workbench.action.closeActiveEditor');
    }
  });

  test('provides distinct renderable icons for every inline category without editing metadata', async () => {
    const cell = new vscode.NotebookCellData(vscode.NotebookCellKind.Code, '', 'python');
    cell.metadata = {
      metadata: { tags: ['style-activity', 'style-solution', 'style-learner', 'style-tutor'] }
    };
    const document = await vscode.workspace.openNotebookDocument(
      'jupyter-notebook',
      new vscode.NotebookData([cell])
    );
    const metadataBefore = JSON.stringify(document.cellAt(0).metadata);
    const dirtyBefore = document.isDirty;
    const cancellation = new vscode.CancellationTokenSource();
    try {
      const items = await createCellStatusBarProvider().provideCellStatusBarItems(
        document.cellAt(0),
        cancellation.token
      );
      assert.ok(Array.isArray(items));
      assert.deepStrictEqual(items.map(item => item.text), [
        '$(lightbulb) Activity',
        '$(check) Solution',
        '$(mortar-board) Learner',
        '$(person) Tutor',
        '$(lightbulb)',
        '$(check)',
        '$(mortar-board)',
        '$(person)'
      ]);
      assert.deepStrictEqual(items.slice(0, 4).map(item => item.alignment), [
        vscode.NotebookCellStatusBarAlignment.Left,
        vscode.NotebookCellStatusBarAlignment.Left,
        vscode.NotebookCellStatusBarAlignment.Left,
        vscode.NotebookCellStatusBarAlignment.Left
      ]);
      assert.deepStrictEqual(items.slice(4).map(item => item.alignment), [
        vscode.NotebookCellStatusBarAlignment.Right,
        vscode.NotebookCellStatusBarAlignment.Right,
        vscode.NotebookCellStatusBarAlignment.Right,
        vscode.NotebookCellStatusBarAlignment.Right
      ]);
      assert.deepStrictEqual(items.slice(4).map(item =>
        typeof item.command === 'object' ? item.command.arguments : undefined
      ), [
        [document.uri.toString(), document.cellAt(0).document.uri.toString(), 'activity'],
        [document.uri.toString(), document.cellAt(0).document.uri.toString(), 'solution'],
        [document.uri.toString(), document.cellAt(0).document.uri.toString(), 'learner'],
        [document.uri.toString(), document.cellAt(0).document.uri.toString(), 'tutor']
      ]);
      assert.strictEqual(JSON.stringify(document.cellAt(0).metadata), metadataBefore);
      assert.strictEqual(document.isDirty, dirtyBefore);
    } finally {
      cancellation.dispose();
    }
  });

  test('cell status bar action tags only its target cell', async () => {
    const extension = vscode.extensions.getExtension('empinken.empinken');
    assert.ok(extension);
    await extension.activate();

    const cells = [0, 1].map(() => new vscode.NotebookCellData(vscode.NotebookCellKind.Code, '', 'python'));
    const document = await vscode.workspace.openNotebookDocument('jupyter-notebook', new vscode.NotebookData(cells));
    const editor = await vscode.window.showNotebookDocument(document);
    editor.selection = new vscode.NotebookRange(0, 1);
    const cellUri = document.cellAt(1).document.uri.toString();
    await vscode.commands.executeCommand('empinken.tagCell', document.uri.toString(), cellUri, 'activity');

    assert.strictEqual(document.cellAt(0).metadata.metadata.tags, undefined);
    assert.deepStrictEqual(document.cellAt(1).metadata.metadata.tags, ['style-activity']);
  });

  test('groups tagged cells by category, retaining conflicts, legacy tags and malformed warnings', async () => {
    const tags = [
      ['style-solution'],
      ['style-activity', 'style-solution'],
      ['style-student'],
      ['style-commentate'],
      ['unrelated'],
      'style-activity'
    ];
    const cells = tags.map(value => {
      const cell = new vscode.NotebookCellData(vscode.NotebookCellKind.Code, '', 'python');
      cell.metadata = { metadata: { tags: value } };
      return cell;
    });
    const document = await vscode.workspace.openNotebookDocument('jupyter-notebook', new vscode.NotebookData(cells));
    const metadataBefore = JSON.stringify(document.getCells().map(cell => cell.metadata));
    const dirtyBefore = document.isDirty;
    const provider = new TaggedCellsProvider();
    try {
      assert.deepStrictEqual(provider.getChildren(), []);
      provider.setDocument(document);
      const roots = provider.getChildren();
      assert.deepStrictEqual(roots.map(item => item.label), [
        'Activity', 'Solution', 'Learner', 'Tutor', 'Malformed tags · Cell 6'
      ]);
      assert.deepStrictEqual(roots.slice(0, 4).map(item => item.description), ['1', '2', '1', '1']);
      const expectedIndexes = [[1], [0, 1], [2], [3]];
      const expectedIcons = ['lightbulb', 'check', 'mortar-board', 'person'];
      for (let index = 0; index < 4; index++) {
        const group = roots[index];
        assert.strictEqual(group.collapsibleState, vscode.TreeItemCollapsibleState.Expanded);
        assert.ok(group.iconPath instanceof vscode.ThemeIcon);
        assert.strictEqual(group.iconPath.id, expectedIcons[index]);
        const children = provider.getChildren(group);
        assert.deepStrictEqual(children.map(item => item.command?.arguments), expectedIndexes[index].map(
          cellIndex => [document.uri.toString(), cellIndex]
        ));
        for (const child of children) {
          assert.ok(child.iconPath instanceof vscode.ThemeIcon);
          assert.strictEqual(child.iconPath.id, expectedIcons[index]);
          assert.strictEqual(child.iconPath.color?.id, group.iconPath.color?.id);
          assert.strictEqual(child.command?.command, 'empinken.revealCell');
          assert.deepStrictEqual(provider.getChildren(child), []);
        }
      }
      const warning = roots[4];
      assert.ok(warning.iconPath instanceof vscode.ThemeIcon);
      assert.strictEqual(warning.iconPath.id, 'warning');
      assert.deepStrictEqual(warning.command?.arguments, [document.uri.toString(), 5]);
      assert.strictEqual(JSON.stringify(document.getCells().map(cell => cell.metadata)), metadataBefore);
      assert.strictEqual(document.isDirty, dirtyBefore);

      const solutionOnly = await vscode.workspace.openNotebookDocument(
        'jupyter-notebook',
        new vscode.NotebookData(cells.slice(0, 1))
      );
      provider.setDocument(solutionOnly);
      assert.deepStrictEqual(provider.getChildren().map(item => item.label), ['Solution']);

      provider.setDocument(undefined);
      assert.deepStrictEqual(provider.getChildren(), []);
    } finally {
      provider.dispose();
    }
  });

  test('tags selected cells with one undoable edit and round-trips the notebook', async function () {
    this.timeout(60000);
    const extension = vscode.extensions.getExtension('empinken.empinken');
    assert.ok(extension);
    await extension.activate();

    const commands = await vscode.commands.getCommands(true);
    assert.ok(commands.includes('empinken.tagActivity'));
    assert.ok(commands.includes('empinken.clearTags'));

    const fixturePath = path.resolve(__dirname, '../../../test/fixtures/tagged-cells.ipynb');
    const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'empinken-test-'));
    const notebookPath = path.join(temporaryDirectory, 'tagged-cells.ipynb');
    await fs.copyFile(fixturePath, notebookPath);
    const uri = vscode.Uri.file(notebookPath);

    try {
      const document = await vscode.workspace.openNotebookDocument(uri);
      assert.strictEqual(document.notebookType, 'jupyter-notebook');
      assert.strictEqual(document.cellCount, 3);
      assert.strictEqual(document.isDirty, false);
      assert.deepStrictEqual(document.cellAt(0).metadata.metadata.tags, ['keep-me', 'style-activity']);
      assert.strictEqual(document.cellAt(0).outputs.length, 1);
      assert.deepStrictEqual(document.cellAt(1).metadata.attachments, {
        'sample.png': {
          'image/png': 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADUlEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC'
        }
      });

      const editor = await vscode.window.showNotebookDocument(document);
      editor.selections = [new vscode.NotebookRange(0, 2)];
      await vscode.commands.executeCommand('empinken.tagSolution');
      assert.deepStrictEqual(document.cellAt(0).metadata.metadata.tags, ['keep-me', 'style-solution']);
      assert.deepStrictEqual(document.cellAt(1).metadata.metadata.tags, ['style-solution']);
      assert.deepStrictEqual(document.cellAt(2).metadata.metadata.tags, ['style-commentate']);
      assert.strictEqual(document.cellAt(0).metadata.metadata.custom.keep, true);
      assert.deepStrictEqual(document.cellAt(1).metadata.attachments, {
        'sample.png': {
          'image/png': 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADUlEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC'
        }
      }, JSON.stringify(document.cellAt(1).metadata));

      await vscode.commands.executeCommand('undo');
      assert.deepStrictEqual(document.cellAt(0).metadata.metadata.tags, ['keep-me', 'style-activity']);
      assert.deepStrictEqual(document.cellAt(1).metadata.metadata.tags, ['style-student']);
      await vscode.commands.executeCommand('redo');
      assert.deepStrictEqual(document.cellAt(0).metadata.metadata.tags, ['keep-me', 'style-solution']);
      assert.strictEqual(await document.save(), true);

      await vscode.commands.executeCommand('workbench.action.closeActiveEditor');
      const reopened = await vscode.workspace.openNotebookDocument(uri);
      assert.deepStrictEqual(reopened.cellAt(0).metadata.metadata.tags, ['keep-me', 'style-solution']);
      assert.strictEqual(reopened.cellAt(0).document.getText(), "print('activity')");
      assert.deepStrictEqual(reopened.cellAt(1).metadata.attachments, {
        'sample.png': {
          'image/png': 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADUlEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC'
        }
      });
      assert.deepStrictEqual(reopened.cellAt(0).outputs, document.cellAt(0).outputs);
    } finally {
      await vscode.commands.executeCommand('workbench.action.closeActiveEditor');
      await fs.rm(temporaryDirectory, { recursive: true, force: true });
    }
  });
});

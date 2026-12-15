import * as assert from 'assert';
import * as vscode from 'vscode';
import { CellHighlighter } from '../../src/decorations';

const sleep = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms));
const TAGS = ['style-activity', 'style-solution', 'style-learner', 'style-tutor', undefined];

async function make(n: number): Promise<vscode.NotebookDocument> {
  const cells: vscode.NotebookCellData[] = [];
  for (let i = 0; i < n; i++) {
    const c = new vscode.NotebookCellData(vscode.NotebookCellKind.Code, `print(${i})\n# line two`, 'python');
    const t = TAGS[i % 5];
    c.metadata = t ? { metadata: { tags: [t] } } : {};
    cells.push(c);
  }
  return vscode.workspace.openNotebookDocument('jupyter-notebook', new vscode.NotebookData(cells));
}

type Stats = typeof CellHighlighter.stats;
const snap = (): Stats => ({ ...CellHighlighter.stats });
const delta = (a: Stats, b: Stats, n: number): string =>
  `per action: refreshes=${((b.refreshes - a.refreshes) / n).toFixed(2)} cellsMapped=${((b.cellsMapped - a.cellsMapped) / n).toFixed(0)} ` +
  `editorsVisited=${((b.editorsVisited - a.editorsVisited) / n).toFixed(1)} setDecorations=${((b.setDecorationsCalls - a.setDecorationsCalls) / n).toFixed(1)}`;

/** Runs `action` n times; reports counter deltas, wall time per action and worst extension-host event-loop stall. */
async function measure(label: string, n: number, action: (i: number) => Promise<void>, out: string[]): Promise<void> {
  let worstGap = 0;
  let last = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    worstGap = Math.max(worstGap, now - last - 5);
    last = now;
  }, 5);
  const before = snap();
  const t0 = performance.now();
  for (let i = 0; i < n; i++) {
    await action(i);
    await sleep(30);
  }
  const wall = (performance.now() - t0 - n * 30) / n;
  const after = snap();
  clearInterval(timer);
  out.push(`${label} (n=${n}): ${delta(before, after, n)}; wall/action=${wall.toFixed(1)} ms; worst event-loop stall=${worstGap.toFixed(1)} ms`);
}

// Measurement, not a regression test: run only with EMPINKEN_PERF=1 (takes ~25 s, asserts nothing about speed).
(process.env.EMPINKEN_PERF ? suite : suite.skip)('Empinken perf (research)', () => {
  test('refresh counts and timing per user action; small vs 500-cell notebooks', async function () {
    this.timeout(240000);
    const out: string[] = [];
    const run = async (label: string): Promise<void> => {
      const nb = vscode.window.activeNotebookEditor!.notebook;
      const visible = vscode.window.visibleTextEditors.filter(e => e.document.uri.scheme === 'vscode-notebook-cell').length;
      const total = vscode.workspace.notebookDocuments.filter(d => d.notebookType === 'jupyter-notebook').reduce((a, d) => a + d.cellCount, 0);
      out.push(`## ${label}: cells open=${total}, visible cell editors=${visible}`);
      await measure('text edit in a cell', 30, async () => {
        const we = new vscode.WorkspaceEdit();
        we.insert(nb.cellAt(1).document.uri, new vscode.Position(0, 0), 'x');
        await vscode.workspace.applyEdit(we);
      }, out);
      await measure('metadata edit (retag)', 30, async i => {
        const we = new vscode.WorkspaceEdit();
        const tag = TAGS[i % 4]!;
        we.set(nb.uri, [vscode.NotebookEdit.updateCellMetadata(1, { metadata: { tags: [tag] } })]);
        await vscode.workspace.applyEdit(we);
      }, out);
      await measure('selection change', 30, async i => {
        vscode.window.activeNotebookEditor!.selection = new vscode.NotebookRange(i % 8, (i % 8) + 1);
      }, out);
      await measure('scroll (revealRange)', 20, async i => {
        const at = (i * 17) % nb.cellCount;
        vscode.window.activeNotebookEditor!.revealRange(new vscode.NotebookRange(at, at + 1), vscode.NotebookEditorRevealType.AtTop);
      }, out);
    };

    const small = await make(10);
    await vscode.window.showNotebookDocument(small);
    await sleep(1500);
    await run('small notebook only');

    const other = await make(500);
    await vscode.window.showNotebookDocument(other, { preview: false });
    const big = await make(500);
    await vscode.window.showNotebookDocument(big, { preview: false });
    await sleep(2500);
    await run('500-cell notebook active, 500-cell + 10-cell notebooks also open');

    for (const mode of ['coalesced', 'coalesced+visible']) {
      await vscode.workspace.getConfiguration('empinken').update('research.refresh', mode, vscode.ConfigurationTarget.Global);
      await sleep(500);
      await run(`SAME 500+500+10 setup, research.refresh=${mode}`);
    }
    await vscode.workspace.getConfiguration('empinken').update('research.refresh', 'eager', vscode.ConfigurationTarget.Global);
    await sleep(500);
    const before = snap();
    const we = new vscode.WorkspaceEdit();
    we.set(big.uri, [vscode.NotebookEdit.deleteCells(new vscode.NotebookRange(0, 5))]);
    await vscode.workspace.applyEdit(we);
    await sleep(300);
    out.push(`delete 5 cells at top [eager]: ${delta(before, snap(), 1)}`);
    for (const mode of ['coalesced', 'coalesced+visible']) {
      await vscode.workspace.getConfiguration('empinken').update('research.refresh', mode, vscode.ConfigurationTarget.Global);
      await sleep(500);
      const b2 = snap();
      const we2 = new vscode.WorkspaceEdit();
      we2.set(big.uri, [vscode.NotebookEdit.deleteCells(new vscode.NotebookRange(0, 5))]);
      await vscode.workspace.applyEdit(we2);
      await sleep(400);
      out.push(`delete 5 cells at top [${mode}]: ${delta(b2, snap(), 1)}`);
    }
    await vscode.workspace.getConfiguration('empinken').update('research.refresh', undefined, vscode.ConfigurationTarget.Global);

    console.log('PERF-RESULT\n' + out.join('\n'));
    assert.ok(out.length > 0);
  });
});

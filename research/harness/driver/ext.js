// Research-only driver v2. Strictly sequential: each line of cmd.jsonl is awaited to completion
// (with a per-step timeout) and acknowledged in ack.jsonl {id, ok, ms, result|error}.
// Also logs notebook metadata events to events.log.
const vscode = require('vscode'); const fs = require('fs'); const path = require('path');
const dir = __dirname; const cmdFile = path.join(dir, 'cmd.jsonl'); const ackFile = path.join(dir, 'ack.jsonl'); const logFile = path.join(dir, 'events.log');
const log = (s) => fs.appendFileSync(logFile, new Date().toISOString() + ' ' + s + '\n');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const timeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('step timeout ' + ms + 'ms')), ms))]);

function ed() { return vscode.window.activeNotebookEditor; }
function snapshot() {
  const e = ed();
  const tabs = vscode.window.tabGroups.all.flatMap(g => g.tabs.map(t => t.label + (t.isDirty ? '*' : '')));
  if (!e) return { activeNotebook: null, tabs };
  return {
    activeNotebook: path.basename(e.notebook.uri.fsPath), isDirty: e.notebook.isDirty, cellCount: e.notebook.cellCount,
    selection: e.selections.map(s => [s.start, s.end]),
    visibleRanges: e.visibleRanges.map(r => [r.start, r.end]),
    rawMeta0: JSON.stringify(e.notebook.cellAt(0).metadata).slice(0, 300), vscodeVersion: vscode.version,
    cellTags: e.notebook.getCells().slice(0, 12).map(c => (c.metadata.metadata || {}).tags ?? null),
    tabs,
    cellEditors: vscode.window.visibleTextEditors.filter(t => t.document.uri.scheme === 'vscode-notebook-cell').length,
  };
}

async function run(step) {
  const e = ed();
  if (step.select !== undefined) { e.selection = new vscode.NotebookRange(step.select, step.select + 1); }
  if (step.reveal !== undefined) { const at = { top: 3, center: 1, default: 0 }[step.at || 'top']; e.revealRange(new vscode.NotebookRange(step.reveal, step.reveal + 1), at); }
  if (step.cmd) { await vscode.commands.executeCommand(step.cmd, ...(step.args || [])); await sleep(400); }
  if (step.open) { await vscode.commands.executeCommand('vscode.openWith', vscode.Uri.file(step.open), 'jupyter-notebook'); }
  if (step.config) {
    const section = step.config.split('.')[0]; const key = step.config.split('.').slice(1).join('.');
    await vscode.workspace.getConfiguration(section).update(key, step.value, vscode.ConfigurationTarget.Global);
  }
  if (step.setMetadata) { // replace whole cell metadata via NotebookEdit, as a user/another extension edit would
    const target = step.setMetadata.notebook ? vscode.workspace.notebookDocuments.find(d => path.basename(d.uri.fsPath) === step.setMetadata.notebook) : e.notebook;
    const we = new vscode.WorkspaceEdit();
    we.set(target.uri, [vscode.NotebookEdit.updateCellMetadata(step.setMetadata.index, step.setMetadata.metadata)]);
    if (!(await vscode.workspace.applyEdit(we))) throw new Error('applyEdit false');
  }
  if (step.insertText) { // text edit at line 0 of a cell document (same event path as typing)
    const cell = e.notebook.cellAt(step.insertText.index);
    const we = new vscode.WorkspaceEdit(); we.insert(cell.document.uri, new vscode.Position(0, 0), step.insertText.text);
    if (!(await vscode.workspace.applyEdit(we))) throw new Error('applyEdit false');
  }
  if (step.burst) { // {kind:'edit'|'scroll', n, gap, cell}: repeated user-like actions with a gap between them
    const b = step.burst; const nb = e.notebook;
    for (let i = 0; i < b.n; i++) {
      if (b.kind === 'edit') {
        const we = new vscode.WorkspaceEdit(); we.insert(nb.cellAt(b.cell ?? 1).document.uri, new vscode.Position(0, 0), 'x');
        await vscode.workspace.applyEdit(we);
      } else if (b.kind === 'scroll') {
        const at = (i * (b.stride || 7)) % nb.cellCount;
        e.revealRange(new vscode.NotebookRange(at, at + 1), vscode.NotebookEditorRevealType.AtTop);
      }
      await sleep(b.gap ?? 50);
    }
  }
  if (step.sleep) { await sleep(step.sleep); }
  return snapshot();
}

exports.activate = (ctx) => {
  ctx.subscriptions.push(vscode.workspace.onDidChangeNotebookDocument(ev => {
    for (const c of ev.cellChanges) if (c.metadata) log(`metadata-change nb=${path.basename(ev.notebook.uri.fsPath)} cell=${c.cell.index} tags=${JSON.stringify((c.cell.metadata.metadata || {}).tags)}`);
  }));
  let done = fs.existsSync(cmdFile) ? fs.readFileSync(cmdFile, 'utf8').split('\n').filter(Boolean).length : 0, busy = false; // skip steps from before this activation (window reload must not replay them)
  const tick = async () => {
    if (busy || !fs.existsSync(cmdFile)) return; busy = true;
    try {
      const lines = fs.readFileSync(cmdFile, 'utf8').split('\n').filter(Boolean);
      while (done < lines.length) {
        const step = JSON.parse(lines[done++]); const t0 = Date.now();
        try {
          const result = await timeout(run(step), step.timeout || 20000);
          fs.appendFileSync(ackFile, JSON.stringify({ id: step.id, ok: true, ms: Date.now() - t0, result }) + '\n');
          log(`step ${step.id} ok ${JSON.stringify(step).slice(0, 120)}`);
        } catch (err) {
          fs.appendFileSync(ackFile, JSON.stringify({ id: step.id, ok: false, ms: Date.now() - t0, error: String(err) }) + '\n');
          log(`step ${step.id} ERR ${err}`);
        }
      }
    } finally { busy = false; }
  };
  setInterval(tick, 250);
  log('driver v2 active');
};

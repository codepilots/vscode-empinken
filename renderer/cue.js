// Empinken Markdown-preview cue. A browser ES module that extends VS Code's built-in Markdown renderer
// (vscode.markdown-it-renderer) and wraps tagged Markdown cells in a bar, tint and text label.
//
// Rules this file keeps:
//  - notebook tags never reach HTML or CSS; only a counter and allowlisted category names do
//  - no cue is drawn until the extension has sent its resolved settings (fail closed)
//  - cues are re-evaluated whenever the extension sends new settings, so previews follow settings changes
//
// Relies on undocumented VS Code behaviour; see the "Markdown preview" notes in README.md.
const ORDER = ['activity', 'solution', 'learner', 'tutor'];
const LABEL = { activity: 'Activity', solution: 'Solution', learner: 'Learner', tutor: 'Tutor' };

let cfg = null;                 // { tags: {category: string[]}, enabled: {category: boolean} } from the extension
const live = new Set();         // connected <empinken-cue> elements
const records = new Map();      // element id -> the cell's tags (kept in memory only)
let nextId = 1;

function readTags(meta) {
  // A Markdown *output* item (metadata has outputType) is not a Markdown cell: never cue it.
  if (meta && Object.prototype.hasOwnProperty.call(meta, 'outputType')) return null;
  const tags = meta && meta.metadata && meta.metadata.tags;
  if (tags === undefined) return [];
  if (!Array.isArray(tags) || tags.some(t => typeof t !== 'string')) return null; // malformed: no cue
  return tags;
}

function categoryOf(tags) {
  if (!cfg || !tags) return undefined;
  return ORDER.find(c => cfg.enabled[c] && Array.isArray(cfg.tags[c]) && cfg.tags[c].some(t => tags.includes(t)));
}

// Cap memory without dropping the tags of an element that is still on screen: a cell that is never
// re-rendered keeps its id for the life of the notebook, and evicting it would remove its cue on the
// next settings change.
function pruneRecords() {
  if (records.size <= 5000) return;
  const inUse = new Set([...live].map(el => el.getAttribute('data-eid')));
  for (const key of records.keys()) {
    if (records.size <= 4000) break;
    if (!inUse.has(key)) records.delete(key);
  }
}

class EmpinkenCue extends HTMLElement {
  connectedCallback() { live.add(this); this.apply(); }
  disconnectedCallback() { live.delete(this); }
  apply() {
    const cat = categoryOf(records.get(this.getAttribute('data-eid')));
    const label = this.firstElementChild;
    if (!cat) {
      this.removeAttribute('data-category');
      this.removeAttribute('aria-label');
      this.removeAttribute('role');
      this.style.cssText = 'display:block';
      if (label) label.style.display = 'none';
      return;
    }
    this.setAttribute('data-category', cat);
    this.style.cssText = `display:block;border-left:4px solid var(--vscode-empinken-${cat}Icon);background:var(--vscode-empinken-${cat}Background);padding-left:8px;margin:2px 0`;
    if (label) {
      label.textContent = LABEL[cat];
      label.setAttribute('style', `font-weight:bold;color:var(--vscode-empinken-${cat}Icon)`);
    }
    this.setAttribute('aria-label', `${LABEL[cat]} cell`);
    this.setAttribute('role', 'group');
  }
}
if (!customElements.get('empinken-cue')) customElements.define('empinken-cue', EmpinkenCue);

function applyAll() { for (const el of live) el.apply(); }

export async function activate(ctx) {
  if (ctx.onDidReceiveMessage) {
    ctx.onDidReceiveMessage(msg => {
      if (msg && msg.type === 'config' && msg.tags && msg.enabled) {
        cfg = { tags: msg.tags, enabled: msg.enabled };
        applyAll();
      }
    });
  }
  if (ctx.postMessage) {
    // The extension may not be listening yet when the webview starts, and a message sent too early is
    // dropped. Ask again with backoff until settings arrive. Nothing is drawn in the meantime.
    const ask = (i) => {
      if (cfg) return;
      ctx.postMessage({ type: 'hello' });
      const delay = [250, 500, 1000, 2000, 4000, 8000][i];
      if (delay !== undefined) setTimeout(() => ask(i + 1), delay);
    };
    ask(0);
  }
  const md = await ctx.getRenderer('vscode.markdown-it-renderer');
  if (!md || !md.extendMarkdownIt) return; // hook missing: draw nothing
  md.extendMarkdownIt(mdit => {
    mdit.core.ruler.push('empinken_cue', state => {
      try {
        const item = state.env && state.env.outputItem;
        const tags = readTags(item && item.metadata);
        if (!tags || tags.length === 0) return;   // untagged or malformed: leave the render untouched
        const id = String(nextId++);
        records.set(id, tags);
        pruneRecords();
        const htmlBlock = html => { const t = new state.Token('html_block', '', 0); t.content = html; t.block = true; return t; };
        state.tokens.unshift(htmlBlock(`<empinken-cue data-eid="${id}"><div></div>\n`));
        state.tokens.push(htmlBlock('</empinken-cue>\n'));
      } catch {
        // fail closed: leave the render untouched
      }
    });
  });
}

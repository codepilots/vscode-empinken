// Empinken Markdown-preview cue (research prototype). Browser ES module; extends vscode.markdown-it-renderer.
// Safety rules: tags never reach HTML or CSS; only allowlisted category names/labels do. No cue until the
// extension has sent its resolved settings (fail closed). Cues re-evaluate when settings change.
const ORDER = ['activity', 'solution', 'learner', 'tutor'];
const LABEL = { activity: 'Activity', solution: 'Solution', learner: 'Learner', tutor: 'Tutor' };

let cfg = null;                 // { tags: {cat: string[]}, enabled: {cat: boolean} } from the extension
const live = new Set();         // connected <empinken-cue> elements
const records = new Map();      // eid -> string[] tags (kept in JS memory only)
let nextEid = 1;
const diag = (window.__empinkenDiag = { t0: Date.now(), renders: 0, applied: 0, messages: 0, hello: false, hasPostMessage: false, hasHook: false, lastError: null, keys: [], log: [] });

function readTags(meta) {
  if (meta && Object.prototype.hasOwnProperty.call(meta, 'outputType')) return null; // a Markdown *output* item, not a Markdown cell: never cue
  const tags = meta && meta.metadata && meta.metadata.tags;
  if (tags === undefined) return [];
  if (!Array.isArray(tags) || tags.some(t => typeof t !== 'string')) return null; // malformed -> no cue
  return tags;
}
function categoryOf(tags) {
  if (!cfg || !tags) return undefined;
  return ORDER.find(c => cfg.enabled[c] && Array.isArray(cfg.tags[c]) && cfg.tags[c].some(t => tags.includes(t)));
}

// Cap memory without ever dropping the tags of an element that is still on screen (a cell that is never re-rendered keeps its eid for the
// life of the notebook; evicting it would silently remove its cue on the next settings change).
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
    diag.applied++;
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
  diag.hasPostMessage = typeof ctx.postMessage === 'function';
  if (ctx.onDidReceiveMessage) {
    ctx.onDidReceiveMessage(msg => {
      diag.messages++;
      if (msg && msg.type === 'config' && msg.tags && msg.enabled) { cfg = { tags: msg.tags, enabled: msg.enabled }; diag.configAfterMs = diag.configAfterMs ?? (Date.now() - diag.t0); diag.log.push('config ' + JSON.stringify(msg.enabled)); applyAll(); }
    });
  }
  if (ctx.postMessage) {
    // The extension may not be listening yet when the webview boots (a single early hello was dropped in testing),
    // so ask again with backoff until a config arrives. Fail closed meanwhile: no cue is drawn.
    diag.hello = true; diag.helloSent = 0; const t0 = Date.now();
    const ask = (i) => { if (cfg) { diag.configAfterMs = diag.configAfterMs ?? (Date.now() - t0); return; } ctx.postMessage({ type: 'hello' }); diag.helloSent++; const d = [250, 500, 1000, 2000, 4000, 8000][i]; if (d !== undefined) setTimeout(() => ask(i + 1), d); };
    ask(0);
  }
  const md = await ctx.getRenderer('vscode.markdown-it-renderer');
  diag.hasHook = !!(md && md.extendMarkdownIt);
  if (!diag.hasHook) { return; }
  md.extendMarkdownIt(mdit => {
    mdit.core.ruler.push('empinken_cue', state => {
      try {
        diag.renders++;
        const item = state.env && state.env.outputItem;
        if (diag.keys.length < 50) diag.keys.push((item && item.mime) + ' | ' + Object.keys((item && item.metadata) || {}).join(','));
        const tags = readTags(item && item.metadata);
        if (!tags || tags.length === 0) return;       // untagged or malformed: do not touch the render
        const eid = String(nextEid++);
        records.set(eid, tags);
        pruneRecords();
        const mk = html => { const t = new state.Token('html_block', '', 0); t.content = html; t.block = true; return t; };
        state.tokens.unshift(mk(`<empinken-cue data-eid="${eid}"><div></div>\n`));
        state.tokens.push(mk('</empinken-cue>\n'));
      } catch (e) { diag.lastError = String(e); }
    });
  });
}

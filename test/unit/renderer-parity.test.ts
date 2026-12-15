import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import * as vm from 'vm';
import { Category, TagConfiguration, categories, getRecognizedCategories, pickHighlightCategory } from '../../src/tags';
import { buildRendererConfig } from '../../src/rendererConfig';

/** Loads renderer/cue.js (a browser ES module) into a stubbed webview and returns a function mapping (config, cell tags) -> category shown. */
async function loadRenderer(config: TagConfiguration, enabled: Set<Category>) {
  const source = fs.readFileSync(path.resolve(__dirname, '../../../renderer/cue.js'), 'utf8').replace('export async function', 'async function') + '\n;activate;';
  let Element: any;
  const registry = new Map<string, any>();
  class FakeElement {
    attrs = new Map<string, string>();
    style: any = { cssText: '', display: '' };
    firstElementChild: any = { style: {}, setAttribute() {}, textContent: '' };
    getAttribute(k: string) { return this.attrs.get(k) ?? null; }
    setAttribute(k: string, v: string) { this.attrs.set(k, v); }
    removeAttribute(k: string) { this.attrs.delete(k); }
  }
  const sandbox: any = { window: {}, HTMLElement: FakeElement, customElements: { get: (n: string) => registry.get(n), define: (n: string, c: any) => registry.set(n, c) }, setTimeout: () => 0, Date, console, Map, Set, Array, String, Object };
  const activate = vm.runInNewContext(source, sandbox);
  let received: ((m: unknown) => void) | undefined;
  let rule: ((state: any) => void) | undefined;
  await activate({
    postMessage: () => {},
    onDidReceiveMessage: (cb: (m: unknown) => void) => { received = cb; },
    getRenderer: async () => ({ extendMarkdownIt: (fn: any) => fn({ core: { ruler: { push: (_: string, r: any) => { rule = r; } } } }) })
  });
  Element = registry.get('empinken-cue');
  const elements: any[] = [];
  const runRule = (metadata: unknown): string | undefined => {
    const tokens: any[] = [];
    class Token { content = ''; block = false; constructor(public type: string) {} }
    rule!({ env: { outputItem: { metadata } }, tokens, Token });
    return tokens.length === 0 ? undefined : /data-eid="(\d+)"/.exec(tokens[0].content)![1];
  };
  return {
    elements,
    renderOnly: runRule,
    mount: (metadata: unknown) => { const eid = runRule(metadata)!; const el = new Element(); el.attrs.set('data-eid', eid); el.connectedCallback(); elements.push(el); return el; },
    sendConfig: () => received!(buildRendererConfig(config, enabled)),
    categoryFor: (metadata: unknown): string | undefined => {
      const tokens: any[] = [];
      class Token { content = ''; block = false; constructor(public type: string) {} }
      rule!({ env: { outputItem: { metadata } }, tokens, Token });
      if (tokens.length === 0) { return undefined; }
      const eid = /data-eid="(\d+)"/.exec(tokens[0].content)![1];
      const el = new Element(); el.attrs.set('data-eid', eid); el.connectedCallback();
      return el.getAttribute('data-category') ?? undefined;
    }
  };
}

suite('renderer/cue.js memory cap', () => {
  const config: TagConfiguration = { activity: 'style-activity', solution: 'style-solution', learner: 'style-learner', tutor: 'style-tutor' };
  test('records of on-screen elements survive the cap; a settings change still re-cues them', async () => {
    const renderer = await loadRenderer(config, new Set<Category>(categories));
    renderer.sendConfig();
    const kept = renderer.mount({ metadata: { tags: ['style-tutor'] } });
    for (let i = 0; i < 5200; i++) { renderer.renderOnly({ metadata: { tags: ['style-learner'] } }); }
    renderer.sendConfig();   // applyAll() re-evaluates every live element from its stored tags
    assert.strictEqual(kept.getAttribute('data-category'), 'tutor');
  });
});

suite('renderer/cue.js parity with src/tags.ts', () => {
  const config: TagConfiguration = { activity: 'lesson-activity', solution: 'lesson-solution', learner: 'lesson-learner', tutor: 'lesson-tutor' };
  const names = ['lesson-activity', 'lesson-solution', 'lesson-learner', 'lesson-tutor', 'style-student', 'style-commentate', 'keep'];
  const enabledSets = [new Set<Category>(categories), new Set<Category>(['tutor', 'learner']), new Set<Category>()];

  test('same category for every subset of tags and enabled-set', async () => {
    for (const enabled of enabledSets) {
      const renderer = await loadRenderer(config, enabled);
      renderer.sendConfig();
      for (let mask = 0; mask < 1 << names.length; mask++) {
        const tags = names.filter((_, i) => mask & (1 << i));
        const expected = pickHighlightCategory(getRecognizedCategories(tags, config), enabled);
        const actual = renderer.categoryFor({ metadata: { tags } });
        assert.strictEqual(actual, tags.length === 0 ? undefined : expected, `tags=${tags} enabled=${[...enabled]}`);
      }
    }
  });
  test('fails closed before config arrives, and for malformed tags', async () => {
    const renderer = await loadRenderer(config, new Set<Category>(categories));
    assert.strictEqual(renderer.categoryFor({ metadata: { tags: ['lesson-tutor'] } }), undefined);
    renderer.sendConfig();
    assert.strictEqual(renderer.categoryFor({ metadata: { tags: ['lesson-tutor'] } }), 'tutor');
    assert.strictEqual(renderer.categoryFor({ metadata: { tags: 'lesson-tutor' } }), undefined);
    assert.strictEqual(renderer.categoryFor({ metadata: { tags: [1] } }), undefined);
    assert.strictEqual(renderer.categoryFor(undefined), undefined);
    // a Markdown output item carries outputType; even a lookalike metadata.tags on it must not produce a cue
    assert.strictEqual(renderer.categoryFor({ outputType: 'display_data', metadata: { tags: ['lesson-tutor'] } }), undefined);
  });
});

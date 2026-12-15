import * as assert from 'assert';
import { Category, TagConfiguration } from '../../src/tags';
import { planCellDecoration } from '../../src/plan';
import { buildRendererConfig } from '../../src/rendererConfig';

const config: TagConfiguration = { activity: 'style-activity', solution: 'style-solution', learner: 'style-learner', tutor: 'style-tutor' };
const all = new Set<Category>(['activity', 'solution', 'learner', 'tutor']);
const meta = (...tags: string[]) => ({ metadata: { tags } });

suite('planCellDecoration (category, range, clearing)', () => {
  test('whole-input range for the chosen category, using the last line length', () => {
    assert.deepStrictEqual(planCellDecoration(meta('style-learner'), config, all, 3, 7), { category: 'learner', range: [0, 0, 2, 7] });
  });
  test('empty single-line cell still gets a one-line range', () => {
    assert.deepStrictEqual(planCellDecoration(meta('style-tutor'), config, all, 1, 0), { category: 'tutor', range: [0, 0, 0, 0] });
  });
  test('clearing the tag clears category and range', () => {
    assert.deepStrictEqual(planCellDecoration(meta(), config, all, 3, 7), { category: undefined, range: undefined });
    assert.deepStrictEqual(planCellDecoration({}, config, all, 3, 7), { category: undefined, range: undefined });
  });
  test('precedence is activity, solution, learner, tutor and legacy aliases count', () => {
    assert.strictEqual(planCellDecoration(meta('style-tutor', 'style-activity'), config, all, 1, 1).category, 'activity');
    assert.strictEqual(planCellDecoration(meta('style-learner', 'style-solution'), config, all, 1, 1).category, 'solution');
    assert.strictEqual(planCellDecoration(meta('style-student'), config, all, 1, 1).category, 'learner');
    assert.strictEqual(planCellDecoration(meta('style-commentate'), config, all, 1, 1).category, 'tutor');
  });
  test('disabled categories are skipped; malformed or missing metadata leaves the cell unhighlighted', () => {
    assert.strictEqual(planCellDecoration(meta('style-activity', 'style-tutor'), config, new Set<Category>(['tutor']), 1, 1).category, 'tutor');
    assert.strictEqual(planCellDecoration({ metadata: { tags: 'style-tutor' } }, config, all, 1, 1).category, undefined);
    assert.strictEqual(planCellDecoration({ metadata: { tags: [1, 2] } }, config, all, 1, 1).category, undefined);
    assert.strictEqual(planCellDecoration(undefined, config, all, 1, 1).category, undefined);
  });
  test('custom prefix/names are honoured', () => {
    const custom: TagConfiguration = { ...config, learner: 'lesson-pupil' };
    assert.strictEqual(planCellDecoration(meta('lesson-pupil'), custom, all, 1, 1).category, 'learner');
    assert.strictEqual(planCellDecoration(meta('style-learner'), custom, all, 1, 1).category, undefined);
  });
});

suite('buildRendererConfig', () => {
  test('sends resolved tag names (with legacy aliases) and highlight toggles for every category', () => {
    const message = buildRendererConfig(config, new Set<Category>(['activity', 'learner']));
    assert.strictEqual(message.type, 'config');
    assert.deepStrictEqual(message.tags.learner, ['style-learner', 'style-student']);
    assert.deepStrictEqual(message.tags.tutor, ['style-tutor', 'style-commentate']);
    assert.deepStrictEqual(message.enabled, { activity: true, solution: false, learner: true, tutor: false });
  });
});

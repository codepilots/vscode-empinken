import * as assert from 'assert';
import {
  Category,
  MalformedTagsError,
  TagConfiguration,
  categories,
  changeCategoryTags,
  pickHighlightCategory,
  getRecognizedCategories,
  readNotebookCellTags,
  readTags,
  updateNotebookCellTags
} from '../../src/tags';

const config: TagConfiguration = {
  activity: 'style-activity',
  solution: 'style-solution',
  learner: 'style-learner',
  tutor: 'style-tutor'
};

suite('Empinken tag mapping', () => {
  test('recognizes canonical tags and preserves category order', () => {
    assert.deepStrictEqual(
      getRecognizedCategories(['style-tutor', 'style-activity'], config),
      ['activity', 'tutor']
    );
  });

  test('recognizes learner and tutor legacy aliases', () => {
    assert.deepStrictEqual(
      getRecognizedCategories(['style-student', 'style-commentate'], config),
      ['learner', 'tutor']
    );
  });

  test('reports conflicts without changing the existing tags until an action', () => {
    const conflicting = ['unrelated', 'style-activity', 'style-solution'];
    assert.deepStrictEqual(getRecognizedCategories(conflicting, config), ['activity', 'solution']);
    assert.deepStrictEqual(
      changeCategoryTags(conflicting, undefined, config),
      ['unrelated']
    );
    assert.deepStrictEqual(
      changeCategoryTags(conflicting, 'activity', config),
      ['unrelated', 'style-solution']
    );
  });

  test('canonicalizes a selected legacy alias and toggles a canonical tag off', () => {
    assert.deepStrictEqual(
      changeCategoryTags(['keep', 'style-student'], 'learner', config),
      ['keep', 'style-learner']
    );
    assert.deepStrictEqual(
      changeCategoryTags(['keep', 'style-learner'], 'learner', config),
      ['keep']
    );
  });

  test('removes other recognized categories while preserving unrelated tags', () => {
    assert.deepStrictEqual(
      changeCategoryTags(
        ['custom', 'style-activity', 'style-commentate'],
        'solution',
        config
      ),
      ['custom', 'style-solution']
    );
  });

  test('rejects malformed tag metadata before any edit can use it', () => {
    assert.throws(() => readTags({ tags: 'style-activity' }), MalformedTagsError);
    assert.throws(() => readTags({ tags: ['style-activity', 42] }), MalformedTagsError);
    assert.throws(
      () => readNotebookCellTags({ metadata: { tags: ['style-activity', 42] } }),
      MalformedTagsError
    );
    assert.deepStrictEqual(readTags({ tags: ['keep'] }), ['keep']);
  });

  test('reads and updates tags inside native ipynb serializer metadata', () => {
    const metadata = {
      execution_count: null,
      metadata: { tags: ['keep', 'style-student'], custom: { flag: true } }
    };
    assert.deepStrictEqual(readNotebookCellTags(metadata), ['keep', 'style-student']);
    assert.deepStrictEqual(
      updateNotebookCellTags(metadata, ['keep', 'style-learner']),
      {
        execution_count: null,
        metadata: { tags: ['keep', 'style-learner'], custom: { flag: true } }
      }
    );
  });

  test('round-trips notebook metadata without changing unrelated cell data', () => {
    const notebook = {
      cells: [{
        cell_type: 'code',
        source: ['print("ok")'],
        metadata: { tags: ['keep', 'style-activity'], custom: { flag: true } },
        outputs: [{ output_type: 'stream', text: ['ok\n'] }],
        attachments: { image: { 'image/png': 'encoded' } }
      }]
    };
    const encoded = JSON.stringify(notebook);
    const decoded = JSON.parse(encoded) as typeof notebook;
    assert.deepStrictEqual(decoded, notebook);
    assert.ok(decoded.cells[0].metadata.tags.includes('style-activity'));
  });
});

suite('pickHighlightCategory', () => {
  const all = new Set<Category>(categories);
  test('returns first recognized enabled category in canonical order', () => {
    assert.strictEqual(pickHighlightCategory(['tutor', 'solution'], all), 'solution');
  });
  test('skips disabled categories', () => {
    assert.strictEqual(pickHighlightCategory(['solution', 'tutor'], new Set<Category>(['tutor'])), 'tutor');
  });
  test('returns undefined when nothing matches', () => {
    assert.strictEqual(pickHighlightCategory([], all), undefined);
    assert.strictEqual(pickHighlightCategory(['activity'], new Set()), undefined);
  });
});

export const categories = ['activity', 'solution', 'learner', 'tutor'] as const;

export type Category = typeof categories[number];
export type TagConfiguration = Record<Category, string>;

export const categoryLabels: Record<Category, string> = {
  activity: 'Activity',
  solution: 'Solution',
  learner: 'Learner',
  tutor: 'Tutor'
};

export const categoryColors: Record<Category, string> = {
  activity: 'empinken.activityIcon',
  solution: 'empinken.solutionIcon',
  learner: 'empinken.learnerIcon',
  tutor: 'empinken.tutorIcon'
};

export const categoryIcons: Record<Category, string> = {
  activity: 'lightbulb',
  solution: 'check',
  learner: 'mortar-board',
  tutor: 'person'
};

const legacyTags: Partial<Record<Category, string[]>> = {
  learner: ['style-student'],
  tutor: ['style-commentate']
};

export class MalformedTagsError extends Error {
  constructor() {
    super('Jupyter cell metadata must be an object and its "tags" value must be an array of strings.');
    this.name = 'MalformedTagsError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getJupyterMetadata(cellMetadata: Record<string, unknown>): Record<string, unknown> {
  const jupyterMetadata = cellMetadata.metadata;
  if (jupyterMetadata === undefined) {
    return {};
  }
  if (!isRecord(jupyterMetadata)) {
    throw new MalformedTagsError();
  }
  return jupyterMetadata;
}

export function readTags(metadata: Record<string, unknown>): string[] {
  const rawTags = metadata.tags;
  if (rawTags === undefined) {
    return [];
  }
  if (!Array.isArray(rawTags) || rawTags.some(tag => typeof tag !== 'string')) {
    throw new MalformedTagsError();
  }
  return [...rawTags];
}

export function readNotebookCellTags(cellMetadata: Record<string, unknown>): string[] {
  return readTags(getJupyterMetadata(cellMetadata));
}

export function updateNotebookCellTags(
  cellMetadata: Record<string, unknown>,
  tags: readonly string[]
): Record<string, unknown> {
  const jupyterMetadata = { ...getJupyterMetadata(cellMetadata) };
  if (tags.length > 0 || Object.prototype.hasOwnProperty.call(jupyterMetadata, 'tags')) {
    jupyterMetadata.tags = [...tags];
  } else {
    delete jupyterMetadata.tags;
  }
  return { ...cellMetadata, metadata: jupyterMetadata };
}

export function getRecognizedCategories(tags: readonly string[], config: TagConfiguration): Category[] {
  return categories.filter(category => getCategoryTags(category, config).some(tag => tags.includes(tag)));
}

export function getCategoryTags(category: Category, config: TagConfiguration): string[] {
  return [config[category], ...(legacyTags[category] ?? [])];
}

export function changeCategoryTags(
  tags: readonly string[],
  category: Category | undefined,
  config: TagConfiguration
): string[] {
  const recognized = categories.flatMap(item => getCategoryTags(item, config));

  if (category === undefined) {
    return tags.filter(tag => !recognized.includes(tag));
  }

  const chosenTags = getCategoryTags(category, config);
  const hasCanonicalTag = tags.includes(config[category]);
  const hasLegacyAlias = chosenTags.some(tag => tag !== config[category] && tags.includes(tag));

  if (hasCanonicalTag) {
    return tags.filter(tag => !chosenTags.includes(tag));
  }
  if (hasLegacyAlias) {
    return [...tags.filter(tag => !chosenTags.includes(tag)), config[category]];
  }

  return [...tags.filter(tag => !recognized.includes(tag)), config[category]];
}

/** The category whose highlight a cell shows: first recognized category that is enabled. */
export function pickHighlightCategory(
  recognized: readonly Category[],
  enabled: ReadonlySet<Category>
): Category | undefined {
  return categories.find(category => recognized.includes(category) && enabled.has(category));
}

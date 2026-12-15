import { Category, TagConfiguration, getRecognizedCategories, pickHighlightCategory, readNotebookCellTags } from './tags';

export interface CellDecorationPlan {
  category: Category | undefined;
  /** [startLine, startChar, endLine, endChar] covering the whole cell input, or undefined when no category. */
  range: [number, number, number, number] | undefined;
}

/** Pure decision for one cell editor: which category (if any) and which range to decorate. Malformed tags -> none. */
export function planCellDecoration(
  cellMetadata: Record<string, unknown> | undefined,
  config: TagConfiguration,
  enabled: ReadonlySet<Category>,
  lineCount: number,
  lastLineLength: number
): CellDecorationPlan {
  let category: Category | undefined;
  if (cellMetadata) {
    try {
      category = pickHighlightCategory(getRecognizedCategories(readNotebookCellTags(cellMetadata), config), enabled);
    } catch {
      category = undefined;
    }
  }
  if (!category) {
    return { category: undefined, range: undefined };
  }
  const last = Math.max(0, lineCount - 1);
  return { category, range: [0, 0, last, lastLineLength] };
}

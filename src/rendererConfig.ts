import { Category, TagConfiguration, categories, getCategoryTags } from './tags';

export interface RendererConfigMessage {
  type: 'config';
  tags: Record<Category, string[]>;
  enabled: Record<Category, boolean>;
}

/** Resolved settings for the webview renderer: the exact tag names per category (incl. legacy aliases) and the highlight toggles. */
export function buildRendererConfig(config: TagConfiguration, enabled: ReadonlySet<Category>): RendererConfigMessage {
  const tags = {} as Record<Category, string[]>;
  const on = {} as Record<Category, boolean>;
  for (const category of categories) {
    tags[category] = getCategoryTags(category, config);
    on[category] = enabled.has(category);
  }
  return { type: 'config', tags, enabled: on };
}

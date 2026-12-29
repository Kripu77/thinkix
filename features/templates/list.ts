import type { Version } from './template-store';
import list from './templates.json';

export interface Template {
  id: string;
  group: string;
  name: string;
  icon: string;
  about: string;
  keywords: string;
  /** What the Full version holds. Missing when there is only one version. */
  full?: string;
}

export const TEMPLATES: Template[] = list;

export function getBoardFile({ id, full }: Template, version: Version): string {
  return full && version === 'full' ? `${id}-full` : id;
}

export function listBoardFiles(): string[] {
  return TEMPLATES.flatMap((template) =>
    template.full ? [template.id, getBoardFile(template, 'full')] : template.id,
  );
}

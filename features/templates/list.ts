import type { TemplateFile } from '@thinkix/board-tools/folders/templates';
import type { Version } from './template-store';
import list from './templates.json';

export interface Template {
  id: string;
  group: string;
  name: string;
  about: string;
  keywords: string;
  full?: string;
}

export const TEMPLATES: Template[] = list;

export function getBoardFile({ id, full }: Template, version: Version): string {
  return full && version === 'full' ? `${id}-full` : id;
}

export function describeBoardFiles(): TemplateFile[] {
  return TEMPLATES.flatMap((template) => {
    const { id, group, name, about, keywords, full } = template;
    const toFile = (file: string, line: string) => ({
      path: `/templates/${group.toLowerCase()}/${file}`,
      file,
      name,
      about: line,
      keywords,
    });
    return full ? [toFile(id, about), toFile(getBoardFile(template, 'full'), full)] : [toFile(id, about)];
  });
}

export function listBoardFiles(): string[] {
  return TEMPLATES.flatMap((template) =>
    template.full ? [template.id, getBoardFile(template, 'full')] : template.id,
  );
}

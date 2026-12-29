import { createMindElement, type MindElement } from '@plait/mind';
import { MindLayoutType } from '@plait/layouts';
import { DEFAULT_MIND_FONT_SIZE } from '@thinkix/shared';

const HEADING = /^(#{1,6})\s+(.+)$/;
const LIST_ITEM = /^(\s*)(?:[-*+]|\d+[.)])\s+(.+)$/;

// List items nest below any of the six heading levels, then by their indent.
const LIST_LEVEL = 7;

interface OpenTopic {
  level: number;
  element: MindElement;
}

export function createTopic(text: string, options: Record<string, unknown> = {}): MindElement {
  const element = createMindElement(text, options) as MindElement;
  const topic = element.data.topic as { children: Array<{ text: string }> };
  topic.children = topic.children.map((leaf) => ({
    ...leaf,
    fontSize: DEFAULT_MIND_FONT_SIZE,
    'font-size': DEFAULT_MIND_FONT_SIZE,
  }));
  return element;
}

export function createRootTopic(text: string): MindElement {
  return createTopic(text, { type: 'mindmap', isRoot: true, layout: MindLayoutType.right });
}

export function parseMarkdownToMindElement(markdown: string): MindElement | null {
  const topics = markdown.split('\n').flatMap((line) => {
    const heading = HEADING.exec(line.trimEnd());
    if (heading) return { level: heading[1].length, text: heading[2].trim() };
    const item = LIST_ITEM.exec(line.trimEnd());
    return item ? { level: LIST_LEVEL + item[1].length, text: item[2].trim() } : [];
  });
  if (topics.length === 0) return null;

  const firstHeading = topics.find(({ level }) => level < LIST_LEVEL);
  const isUnique = topics.filter(({ level }) => level === firstHeading?.level).length === 1;
  const rootTopic = isUnique ? firstHeading : undefined;

  const root = createRootTopic(rootTopic?.text ?? 'Mind Map');

  const ancestors: OpenTopic[] = [];
  for (const topic of topics) {
    if (topic === rootTopic) continue;
    while (ancestors.length > 0 && ancestors[ancestors.length - 1].level >= topic.level) {
      ancestors.pop();
    }
    const element = createTopic(topic.text);
    (ancestors[ancestors.length - 1]?.element ?? root).children.push(element);
    ancestors.push({ level: topic.level, element });
  }
  return root;
}

import { LINK_TEXT, isLinkLeaf, type LinkLeaf } from '@thinkix/plait-utils';
import { Editor, Element, Path, Range, Text, Transforms, type BaseEditor, type Point } from 'slate';

const LINK_PATH: Path = [0, 0];
const WORDS_PATH: Path = [0, 1];
const LINK_END: Point = { path: LINK_PATH, offset: LINK_TEXT.length };
const LINK_FIELDS = ['url', 'title', 'src', 'font-family'];

const findLink = (paragraph: unknown) =>
  Element.isElement(paragraph) ? (paragraph.children.find(isLinkLeaf) as LinkLeaf | undefined) : undefined;

function selectWordsOnly(editor: Editor): void {
  const { selection } = editor;
  if (!selection || !isLinkLeaf(Editor.hasPath(editor, LINK_PATH) && Editor.node(editor, LINK_PATH)[0])) return;
  const wordsStart = Editor.hasPath(editor, WORDS_PATH) ? { path: WORDS_PATH, offset: 0 } : LINK_END;
  const keepOut = (point: Point) => (Path.equals(point.path, LINK_PATH) ? wordsStart : point);
  const words = { anchor: keepOut(selection.anchor), focus: keepOut(selection.focus) };
  if (!Range.equals(words, selection)) Transforms.select(editor, words);
}

const links = new WeakMap<BaseEditor, LinkLeaf>();

export function rememberLink(editor: BaseEditor, paragraph: unknown): void {
  const link = findLink(paragraph);
  if (link) links.set(editor, link);
  else links.delete(editor);
}

export function keepLink<Kept extends BaseEditor>(editor: Kept): Kept {
  const { apply, normalizeNode } = editor;

  editor.apply = (operation) => {
    apply(operation);
    if (operation.type === 'set_selection') selectWordsOnly(editor);
  };

  editor.normalizeNode = (entry, options) => {
    const [node, path] = entry;
    const link = links.get(editor);
    if (link && Path.equals(path, [0]) && !findLink(node)) {
      Transforms.insertNodes(editor, link, { at: LINK_PATH });
      return selectWordsOnly(editor);
    }
    if (link && Path.equals(path, LINK_PATH) && isLinkLeaf(node) && node.text !== LINK_TEXT) {
      if (node.text.startsWith(LINK_TEXT)) {
        Transforms.splitNodes(editor, { at: LINK_END, match: Text.isText });
        Transforms.unsetNodes(editor, LINK_FIELDS as never, { at: WORDS_PATH });
      } else {
        Transforms.insertText(editor, LINK_TEXT, { at: LINK_PATH });
      }
      return selectWordsOnly(editor);
    }
    normalizeNode(entry, options);
  };

  return editor;
}

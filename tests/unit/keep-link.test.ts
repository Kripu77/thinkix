import { expect, it } from 'vitest';
import { Transforms, createEditor, type Descendant, type Editor } from 'slate';
import { withHistory } from 'slate-history';
import { withLink } from '@thinkix/plait-utils';
import { keepLink, rememberLink } from '@/features/board/plugins/keep-link';

const LINK = { url: 'https://example.com/', title: 'Example' };
const write = (words: string) => withLink({ children: [{ text: words }] } as never, LINK);

function open(words: string) {
  const text = write(words);
  const editor = keepLink(withHistory(createEditor()));
  rememberLink(editor, text);
  editor.children = [text] as Descendant[];
  Transforms.select(editor, [0]);
  return editor;
}

const type = (editor: Editor, text: string) => [...text].forEach((letter) => editor.insertText(letter));
const goTo = (editor: Editor, edge: 'start' | 'end') => Transforms.collapse(editor, { edge });

it.each<[string, string, (editor: Editor) => void]>([
  ['typing over all the words', 'New', (editor) => type(editor, 'New')],
  ['deleting every word, then typing', 'New', (editor) => {
    editor.deleteFragment();
    type(editor, 'New');
  }],
  ['pressing Backspace twice at the start', 'Plan', (editor) => {
    goTo(editor, 'start');
    editor.deleteBackward('character');
    editor.deleteBackward('character');
  }],
  ['deleting back a word at the start', 'Plan', (editor) => {
    goTo(editor, 'start');
    editor.deleteBackward('word');
  }],
  ['deleting the whole line from its end', '', (editor) => {
    goTo(editor, 'end');
    editor.deleteBackward('line');
  }],
  ['typing right after the icon', 'My Plan', (editor) => {
    Transforms.select(editor, { path: [0, 0], offset: 2 });
    type(editor, 'My ');
  }],
  ['typing before the icon', 'My Plan', (editor) => {
    Transforms.select(editor, { path: [0, 0], offset: 0 });
    type(editor, 'My ');
  }],
])('keeps the link when %s', (_name, words, edit) => {
  const editor = open('Plan');
  edit(editor);
  expect(editor.children).toEqual(words ? [write(words)] : [{ children: write('').children.slice(0, 1) }]);
  editor.history.undos.slice().forEach(() => editor.undo());
  expect(editor.children).toEqual([write('Plan')]);
});

it('starts writing on a link without words', () => {
  const editor = open('');
  type(editor, 'Hi');
  expect(editor.children).toEqual([write('Hi')]);
});

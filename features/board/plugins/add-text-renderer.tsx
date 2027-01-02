'use client';

import { getLineHeightByFontSize } from '@plait/common';
import type { PlaitTextBoard, TextProps, CustomText, ParagraphElement } from '@plait/common';
import { PlaitHistoryBoard, getSelectedElements, type PlaitBoard } from '@plait/core';
import type { Element as SlateElement, Descendant, Path } from 'slate';
import { createEditor, Editor, Transforms, Range } from 'slate';
import { withHistory } from 'slate-history';
import {
  Slate,
  Editable,
  ReactEditor,
  withReact as withSlateReact,
  type RenderElementProps,
  type RenderLeafProps,
} from 'slate-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { isKeyHotkey } from 'is-hotkey';
import { canHoldLink, getWords, isIconUrl, isLinkLeaf, readAddress, type TextMark } from '@thinkix/plait-utils';
import { ICON_FONT } from '@thinkix/shared';
import { findTextMark } from '../utils/keyboard';
import { keepLink, rememberLink } from './keep-link';
import { renderComponent } from './render-component';

const DEFAULT_CHINESE_TEXT = '文本';
const LINK_AREA = 'pointer-coarse:-m-2.5 pointer-coarse:p-2.5';

export function getTextString(text: SlateElement): string {
  return text.children.map((child) => ('text' in child && child.text) || '').join('');
}

export function normalizeTextValue(text: SlateElement | undefined): SlateElement {
  const children = Array.isArray(text?.children) ? text.children.map((child) => child ?? { text: '' }) : [];
  const isBlank = children.length === 0 || getTextString({ children }) === DEFAULT_CHINESE_TEXT;
  if (isBlank) return { ...text, children: [{ ...children[0], text: '' }] };

  const isUnchanged = children.every((child, index) => child === text?.children[index]);
  return text && isUnchanged ? text : { ...text, children };
}

function haveSameWords({ children }: SlateElement, other: SlateElement): boolean {
  const getLeafWords = (leaf?: Descendant) => leaf && 'text' in leaf && leaf.text;
  return (
    children.length === other.children.length &&
    children.every((leaf, index) => getLeafWords(leaf) === getLeafWords(other.children[index]))
  );
}

function restyle(editor: Editor, from: SlateElement, to: SlateElement): void {
  const setStyle = (at: Path, before: object, after: object) => {
    const cleared = Object.fromEntries(Object.keys(before).map((key) => [key, null]));
    Transforms.setNodes(editor, { ...cleared, ...after }, { at });
  };
  Editor.withoutNormalizing(editor, () => {
    setStyle([0], from, to);
    from.children.forEach((leaf, index) => setStyle([0, index], leaf, to.children[index]));
  });
}

const renderLeaf = (props: RenderLeafProps) => <Leaf {...props} />;
const renderElement = (props: RenderElementProps) => <Element {...props} />;

const Leaf: React.FC<RenderLeafProps> = ({ children, leaf, attributes }) => {
  const customLeaf = leaf as CustomText & { 'font-family'?: string };
  
  if (customLeaf.bold) {
    children = <strong>{children}</strong>;
  }
  if (customLeaf.code) {
    children = <code>{children}</code>;
  }
  if (customLeaf.italic) {
    children = <em>{children}</em>;
  }
  if (customLeaf.underlined) {
    children = <u>{children}</u>;
  }
  if (customLeaf.strike) {
    children = <s>{children}</s>;
  }

  const style: CSSProperties = {};
  if (customLeaf.color) {
    style.color = customLeaf.color;
  }
  const fontFamily = customLeaf['font-family'];
  if (fontFamily) {
    style.fontFamily = `${fontFamily}, var(--board-font)`;
  }
  if (fontFamily === ICON_FONT) {
    style.position = 'relative';
    style.top = '0.1em';
  }
  const fontSize = customLeaf['font-size'];
  if (fontSize) {
    const sizeValue = typeof fontSize === 'number' ? fontSize : parseInt(fontSize, 10);
    if (!isNaN(sizeValue)) {
      style.fontSize = `${sizeValue}px`;
      style.lineHeight = `${getLineHeightByFontSize(sizeValue)}px`;
    }
  }

  if (isLinkLeaf(leaf)) {
    style.cursor = 'pointer';
    if (isIconUrl(leaf.src)) {
      style.color = 'transparent';
      style.background = `url("${leaf.src}") content-box 0 50% / 1em 1em no-repeat`;
    }
  }

  return (
    <span className={isLinkLeaf(leaf) ? LINK_AREA : undefined} data-link={isLinkLeaf(leaf) || undefined} style={style} {...attributes}>
      {children}
    </span>
  );
};

const Element = (props: RenderElementProps) => {
  const { attributes, children, element } = props as RenderElementProps & { element: ParagraphElement };
  const style = { textAlign: element.align } as CSSProperties;
  return (
    <div style={style} {...attributes}>
      {children}
    </div>
  );
};

function toggleMark(editor: ReactEditor, mark: TextMark): void {
  const picked = getSelection();
  // Slate hears about a new selection up to 100ms late.
  if (picked) Transforms.select(editor, ReactEditor.toSlateRange(editor, picked, { exactMatch: false, suppressThrow: false }));
  const marks = Editor.marks(editor) as Record<string, unknown> | null;
  if (marks?.[mark]) Editor.removeMark(editor, mark);
  else Editor.addMark(editor, mark, true);
}

const TextComponent: React.FC<TextProps & { board: PlaitBoard }> = (props) => {
  const { board, text, readonly, onChange, onComposition, afterInit } = props;

  const [initialValue] = useState<Descendant[]>(() => [normalizeTextValue(text)]);
  const [editor] = useState(() => {
    const created = withHistory(keepLink(withSlateReact(createEditor())));
    rememberLink(created, text);
    return created;
  });
  const boardText = useRef<SlateElement | null>(null);

  useEffect(() => {
    afterInit?.(editor);
  }, [editor, afterInit]);

  useEffect(() => {
    const normalizedText = normalizeTextValue(text);
    if (normalizedText === editor.children[0]) {
      return;
    }
    rememberLink(editor, normalizedText);
    const shownText = editor.children[0] as SlateElement;
    if (haveSameWords(shownText, normalizedText)) {
      restyle(editor, shownText, normalizedText);
    } else {
      const isWriting = editor.selection !== null;
      Transforms.removeNodes(editor, { at: [0] });
      Transforms.insertNodes(editor, normalizedText, { at: [0] });
      if (isWriting) Transforms.select(editor, Editor.end(editor, [0]));
    }
    boardText.current = editor.children[0] as SlateElement;
  }, [text, editor]);

  useEffect(() => {
    if (readonly === false) ReactEditor.focus(editor);
  }, [readonly, editor]);

  const reportChange = () => {
    onChange?.({ newText: editor.children[0] as ParagraphElement, operations: editor.operations });
  };

  const handleChange = () => {
    if (editor.children[0] !== boardText.current) {
      reportChange();
      return;
    }
    PlaitHistoryBoard.withMerging(board, () => PlaitHistoryBoard.withoutSaving(board, reportChange));
  };

  const handleComposition: React.CompositionEventHandler = (event) => {
    onComposition?.(event as unknown as CompositionEvent);
  };

  const handlePaste: React.ClipboardEventHandler = (event) => {
    const pasted = event.clipboardData.getData('text/plain');
    const picked = editor.selection ? Editor.string(editor, editor.selection) : '';
    const canLink = getSelectedElements(board).some((element) => canHoldLink(board, element));
    if (!canLink || !readAddress(pasted) || picked !== getWords(editor.children[0] as SlateElement)) return;
    event.preventDefault();
    board.insertFragment({ text: pasted }, [0, 0]);
  };

  const onKeyDown: React.KeyboardEventHandler = (event) => {
    const textMark = findTextMark(event.nativeEvent);
    if (textMark) {
      event.preventDefault();
      toggleMark(editor, textMark);
      return;
    }
    const { selection } = editor;
    if (selection && Range.isCollapsed(selection)) {
      if (isKeyHotkey('left', event.nativeEvent)) {
        event.preventDefault();
        Transforms.move(editor, { unit: 'offset', reverse: true });
        return;
      }
      if (isKeyHotkey('right', event.nativeEvent)) {
        event.preventDefault();
        Transforms.move(editor, { unit: 'offset' });
        return;
      }
    }
  };

  return (
    <Slate
      editor={editor}
      initialValue={initialValue}
      onChange={handleChange}
    >
      <Editable
        className="slate-editable-container plait-text-container"
        renderElement={renderElement}
        renderLeaf={renderLeaf}
        readOnly={readonly ?? true}
        onCompositionStart={handleComposition}
        onCompositionUpdate={handleComposition}
        onCompositionEnd={handleComposition}
        onKeyDown={onKeyDown}
        onPaste={handlePaste}
      />
    </Slate>
  );
};

export function addTextRenderer(board: PlaitBoard) {
  const textBoard = board as PlaitBoard & PlaitTextBoard;

  textBoard.renderText = (container, props) => {
    let editor: ReactEditor | undefined;
    let isReadonly = props.readonly ?? true;

    const ref = renderComponent(TextComponent, container, {
      ...props,
      board,
      afterInit: (mountedEditor) => {
        editor = mountedEditor as ReactEditor;
        props.afterInit?.(mountedEditor);
      },
    });

    return {
      destroy: ref.destroy,
      update: (changedProps) => {
        ref.update(changedProps);
        const wasReadonly = isReadonly;
        isReadonly = changedProps.readonly ?? isReadonly;
        if (isReadonly && !wasReadonly && editor) {
          ReactEditor.blur(editor);
          ReactEditor.deselect(editor);
        }
      },
    };
  };

  return board;
}

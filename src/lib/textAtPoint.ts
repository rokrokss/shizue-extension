import { TRANSLATION_TAG } from '@/components/Translation/ShizueTranslationOverlay';
import { isTextField } from '@/lib/selectionEdit';

// The sentence or word under the mouse, which pressing Alt selects when no text is selected
// (components/SelectionToolbar, in its Alt mode).

export type TextUnit = 'sentence' | 'word';

export type TextAtPoint =
  | { kind: 'range'; range: Range }
  | { kind: 'field'; element: HTMLInputElement | HTMLTextAreaElement; start: number; end: number };

// The sentence or word holding the character at `index` in `text`, without the spaces around it;
// null when that is a space, or punctuation for a word. The page's language (`locale`) splits words
// in languages written without spaces, such as Japanese and Thai.
export const segmentAt = (text: string, index: number, unit: TextUnit, locale?: string) => {
  let segmenter: Intl.Segmenter;
  try {
    segmenter = new Intl.Segmenter(locale || undefined, { granularity: unit });
  } catch {
    segmenter = new Intl.Segmenter(undefined, { granularity: unit });
  }
  const found = segmenter.segment(text).containing(index);
  if (!found || (unit === 'word' && !found.isWordLike)) return null;
  const trimmed = found.segment.trim();
  if (!trimmed) return null;
  const start = found.index + found.segment.indexOf(trimmed);
  return { start, end: start + trimmed.length };
};

// A translation Shizue put in the text is a block of its own, also beside a word.
export const isInline = (element: Element) => {
  if (element.localName === TRANSLATION_TAG) return false;
  const display = getComputedStyle(element).display;
  return display.startsWith('inline') || display === 'contents';
};

// The block whose text the node is part of.
export const blockOf = (node: Node) => {
  let block = node.parentElement;
  while (block && block !== document.body && isInline(block)) block = block.parentElement;
  return block;
};

// A note's mark, such as Wikipedia's [1]: it is no part of the sentence it follows, which would
// otherwise end inside its brackets.
export const isFootnote = (element: Element) =>
  element.localName === 'sup' && /^\s*\[.*\]\s*$/s.test(element.textContent ?? '');

const SKIPPED = new Set(['script', 'style', 'noscript', 'template', 'textarea', 'select']);

// The block's text in order, by text node. Line breaks and blocks inside it end a sentence.
type Part = { node: Text | null; start: number; text: string };
const collect = (element: Element, parts: Part[], length = { value: 0 }) => {
  const push = (node: Text | null, text: string) => {
    parts.push({ node, start: length.value, text });
    length.value += text.length;
  };
  // A line break in the page's source ends no sentence unless the page shows it.
  const breaks = /^(pre|break-spaces)/.test(getComputedStyle(element).whiteSpace);
  for (const child of Array.from(element.childNodes)) {
    if (child instanceof Text)
      push(child, breaks ? child.data : child.data.replace(/[\r\n]/g, ' '));
    else if (child instanceof HTMLBRElement) push(null, '\n');
    else if (
      child instanceof Element &&
      !SKIPPED.has(child.localName) &&
      child.localName !== TRANSLATION_TAG
    ) {
      if (getComputedStyle(child).display === 'none') continue;
      if (isFootnote(child)) push(null, ' ');
      else if (isInline(child)) collect(child, parts, length);
      else push(null, '\n');
    }
  }
  return parts;
};

const covers = (rect: DOMRect | null, x: number, y: number) =>
  !!rect &&
  rect.width > 0 &&
  x >= rect.left - 1 &&
  x <= rect.right + 1 &&
  y >= rect.top - 1 &&
  y <= rect.bottom + 1;

const charRect = (node: Text, index: number) => {
  if (index < 0 || index >= node.length) return null;
  const range = document.createRange();
  range.setStart(node, index);
  range.setEnd(node, index + 1);
  return range.getBoundingClientRect();
};

// Long blocks are split around the mouse, enough for any sentence.
const AROUND = 3000;

export const textAtPoint = (x: number, y: number, unit: TextUnit): TextAtPoint | null => {
  const caret = document.caretPositionFromPoint?.(x, y);
  if (!caret) return null;
  const { offsetNode: node, offset } = caret;
  const locale = document.documentElement.lang;

  if (isTextField(node)) {
    if (node.readOnly || node.disabled || !covers(node.getBoundingClientRect(), x, y)) return null;
    // The caret is between two characters: the one after it, or before it at a word's end.
    const found =
      segmentAt(node.value, offset, unit, locale) ??
      (offset > 0 ? segmentAt(node.value, offset - 1, unit, locale) : null);
    return found && { kind: 'field', element: node, ...found };
  }

  if (!(node instanceof Text)) return null;
  // The character under the mouse, not only the nearest one: nothing over empty space.
  const index = covers(charRect(node, offset), x, y)
    ? offset
    : covers(charRect(node, offset - 1), x, y)
      ? offset - 1
      : -1;
  if (index < 0) return null;

  const block = blockOf(node);
  if (!block) return null;
  const parts = collect(block, []);
  const part = parts.find((p) => p.node === node);
  if (!part) return null;
  const text = parts.map((p) => p.text).join('');
  const at = part.start + index;
  const from = Math.max(0, at - AROUND);
  const found = segmentAt(text.slice(from, at + AROUND), at - from, unit, locale);
  if (!found) return null;

  // Back from the block's text to its text nodes.
  const place = (position: number, end: boolean) => {
    const holder = parts.find(
      (p) =>
        p.node &&
        position >= p.start &&
        (end ? position <= p.start + p.text.length : position < p.start + p.text.length)
    );
    return holder?.node ? { node: holder.node, offset: position - holder.start } : null;
  };
  const start = place(from + found.start, false);
  const end = place(from + found.end, true);
  if (!start || !end) return null;
  const range = document.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  return { kind: 'range', range };
};

// Selects it as the user would, for the toolbar to read.
export const selectText = (found: TextAtPoint) => {
  if (found.kind === 'field') {
    found.element.focus({ preventScroll: true });
    found.element.setSelectionRange(found.start, found.end);
    return;
  }
  // A focused field's own selection would be read before the page's.
  if (isTextField(document.activeElement)) (document.activeElement as HTMLElement).blur();
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(found.range);
};

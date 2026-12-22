import { TRANSLATION_ONLY_ATTR } from '@/components/Translation/ShizueTranslationOverlay';
import { FIELD_END, FIELD_START, REPLY_MARK } from '@/lib/selectionCard';
import type { EditTarget } from '@/lib/selectionEdit';

// What the reply card (components/SelectionToolbar) reads: the page's text around the field, with a
// mark where the reply goes. It is read outwards from the field, so what is being answered comes
// first wherever a site puts it: over a mail's reply box, under one comment of many, in a dialog in
// front of the page, or quoted in the field itself.

const BEFORE_CHARS = 6_000;
const AFTER_CHARS = 4_000;

// Menus and other fields. Buttons and times stay: in a chat they tell who wrote what, and when.
const SKIPPED = [
  'nav',
  '[role="navigation"]',
  '[role="menu"]',
  '[role="menubar"]',
  '[role="toolbar"]',
  '[role="tablist"]',
  'script',
  'style',
  'noscript',
  'template',
  'svg',
  'input',
  'textarea',
  'select',
].join(', ');

type Side = { backwards: boolean; limit: number; parts: string[]; length: number };

const isElement = (node: Node): node is HTMLElement => node.nodeType === Node.ELEMENT_NODE;

// The page as it is drawn, through open shadow roots, their slots and frames of the page's own
// origin.
const parentOf = (node: Node): Node | null =>
  (node as Element).assignedSlot ??
  node.parentNode ??
  (node as ShadowRoot).host ??
  (node as Document).defaultView?.frameElement ??
  null;

const childrenOf = (node: Node): Node[] => {
  const assigned =
    isElement(node) && node.localName === 'slot' ? (node as HTMLSlotElement).assignedNodes() : [];
  if (assigned.length) return assigned;
  return Array.from(((node as Element).shadowRoot ?? node).childNodes);
};

const isBlock = (node: Node) => {
  if (!isElement(node)) return false;
  const { display } = getComputedStyle(node);
  return !display.startsWith('inline') && display !== 'contents';
};

const push = (side: Side, text: string) => {
  side.parts.push(text);
  side.length += text.length;
};

const gather = (node: Node, side: Side) => {
  if (side.length >= side.limit) return;
  if (node.nodeType === Node.TEXT_NODE) {
    push(side, (node as Text).data.replace(/\s+/g, ' '));
    return;
  }
  // Shizue's own buttons, and page translation: a reply is in the language of the original.
  if (!isElement(node) || node.matches(SKIPPED) || node.localName.startsWith('shizue-')) return;
  const { display, visibility } = getComputedStyle(node);
  // Page translation's "translation only" hides the original.
  const translated = node.parentElement?.hasAttribute(TRANSLATION_ONLY_ATTR);
  if (visibility === 'hidden' || (display === 'none' && !translated)) return;
  if (node.localName === 'br') push(side, '\n');
  // Mail and social sites draw emoji as pictures.
  else if (node.localName === 'img' && (node as HTMLImageElement).alt.length <= 8) {
    push(side, (node as HTMLImageElement).alt);
  }
  const block = isBlock(node);
  if (block) push(side, '\n');
  const children = childrenOf(node);
  for (const child of side.backwards ? children.reverse() : children) gather(child, side);
  if (block) push(side, '\n');
};

const readSide = (at: EditTarget | Element, backwards: boolean) => {
  const side: Side = {
    backwards,
    limit: backwards ? BEFORE_CHARS : AFTER_CHARS,
    parts: [],
    length: 0,
  };
  const beside = (nodes: Node[], index: number) => {
    const rest = backwards ? nodes.slice(0, index).reverse() : nodes.slice(index);
    rest.forEach((node) => gather(node, side));
  };
  let field: Node;
  let node: Node;
  if (!('kind' in at)) {
    field = node = at;
  } else if (at.kind === 'input') {
    field = node = at.element;
    const { value } = at.element;
    push(side, backwards ? value.slice(0, at.start) : value.slice(at.end));
  } else {
    field = at.root;
    node = at.range.startContainer;
    const offset = at.range.startOffset;
    if (node.nodeType === Node.TEXT_NODE) {
      const { data } = node as Text;
      push(side, backwards ? data.slice(0, offset) : data.slice(offset));
    } else {
      beside(childrenOf(node), offset);
    }
  }
  for (let parent = parentOf(node); parent && side.length < side.limit; parent = parentOf(node)) {
    if (node === field) push(side, `\n${backwards ? FIELD_START : FIELD_END}\n`);
    else if (isBlock(node)) push(side, '\n');
    const siblings = childrenOf(parent);
    const index = siblings.indexOf(node);
    if (index >= 0) beside(siblings, backwards ? index : index + 1);
    node = parent;
  }
  const text = (backwards ? side.parts.reverse() : side.parts)
    .join('')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n[ \n]*/g, '\n')
    .trim();
  return backwards ? text.slice(-BEFORE_CHARS) : text.slice(0, AFTER_CHARS);
};

// `at` is the caret in the field, or the frame of another site that holds the field.
export const conversationAround = (at: EditTarget | Element) =>
  `${readSide(at, true)}\n${REPLY_MARK}\n${readSide(at, false)}`;

// Whether that text has something to answer, or only the marks and a word or two.
export const hasConversation = (text: string) =>
  [FIELD_START, FIELD_END, REPLY_MARK]
    .reduce((rest, mark) => rest.replace(mark, ''), text)
    .replace(/\s/g, '').length >= 20;

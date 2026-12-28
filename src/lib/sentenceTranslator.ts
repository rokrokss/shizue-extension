import {
  setTranslationLabels,
  ShizueTranslationOverlay,
  TRANSLATION_TAG,
  type TranslationLabels,
} from '@/components/Translation/ShizueTranslationOverlay';
import { STORAGE_TRANSLATION_MASK_PRIVATE } from '@/config/constants';
import type { Language } from '@/hooks/language';
import { pageContext, PLACEHOLDER_RE, PRESERVED_SELECTOR, translationSource } from '@/lib/html';
import { blockOf, isFootnote, isInline } from '@/lib/textAtPoint';
import { detectLanguage } from '@/lib/textLanguage';
import { translationService } from '@/services/translationService';

// Alt over a sentence being read, when it is set to translate in place (components/SelectionToolbar,
// issue #50): the translation goes into the page right under the sentence, and Alt there again takes
// it away.

// A block of the page's text with translations in it. For one to stand in the middle of a text node,
// the node is cut there. The page knows only the first part of it, so once the page changes the
// block's text, the translations and the parts cut off go.
type Block = {
  text: string;
  shown: Map<Element, { overlay: ShizueTranslationOverlay; request: AbortController }>;
  // Each text node cut, with the text left in it and the parts that follow.
  cuts: Map<Text, { head: string; parts: Text[] }>;
  watcher: MutationObserver;
};
const blocks = new WeakMap<Element, Block>();
// The block each translation stands in.
const blockWith = new WeakMap<Node, Element>();

const textWithoutTranslations = (element: Element): string =>
  Array.from(element.childNodes, (node) =>
    node instanceof Text
      ? node.data
      : node instanceof Element && node.localName !== TRANSLATION_TAG
        ? textWithoutTranslations(node)
        : ''
  ).join('');

const watch = (element: Element): Block => {
  const block: Block = {
    text: textWithoutTranslations(element),
    shown: new Map(),
    cuts: new Map(),
    // Cutting the text and putting a translation in it leave the text the same.
    watcher: new MutationObserver(() => {
      if (textWithoutTranslations(element) !== block.text) restore(element);
    }),
  };
  block.watcher.observe(element, { childList: true, characterData: true, subtree: true });
  blocks.set(element, block);
  return block;
};

// Takes every translation out of the block and joins the text cut for them.
const restore = (element: Element) => {
  const block = blocks.get(element);
  if (!block) return;
  blocks.delete(element);
  block.watcher.disconnect();
  for (const { overlay, request } of block.shown.values()) {
    request.abort();
    overlay.remove();
  }
  for (const [node, { head, parts }] of block.cuts) {
    // Text the page wrote into the node since is the whole of it.
    if (node.data === head) node.appendData(parts.map((part) => part.data).join(''));
    parts.forEach((part) => part.remove());
  }
};

const dismiss = (translation: Node) => {
  const element = blockWith.get(translation);
  const block = element && blocks.get(element);
  const shown = block?.shown.get(translation as Element);
  if (!element || !block || !shown) return;
  if (block.shown.size === 1) return restore(element);
  block.shown.delete(translation as Element);
  shown.request.abort();
  shown.overlay.remove();
};

export const clearSentenceTranslations = () =>
  document.querySelectorAll(TRANSLATION_TAG).forEach((translation) => {
    const element = blockWith.get(translation);
    if (element) restore(element);
  });

const cut = ({ cuts }: Block, node: Text, offset: number) => {
  const rest = node.splitText(offset);
  // The node may be a part cut off before.
  const [first, { parts }] = [...cuts].find(
    ([first, { parts }]) => first === node || parts.includes(node)
  ) ?? [node, { parts: [] as Text[] }];
  parts.splice(parts.indexOf(node) + 1, 0, rest);
  cuts.set(first, { head: first.data, parts });
};

// The node a sentence's translation goes after: the text it ends in, cut there when more follows, or
// what closes the sentence (the link or emphasis around it, its footnotes, a line break).
const sentenceEnd = (range: Range, element: Element, block: Block): ChildNode => {
  const node = range.endContainer as Text;
  const parent = node.parentElement as Element;
  let end: ChildNode = node;
  // Text right in a row or a grid: the translation goes under all of it.
  if (/(flex|grid)$/.test(getComputedStyle(parent).display)) {
    if (parent === element) {
      return Array.from(parent.childNodes).findLast((child) => !blockWith.has(child)) as ChildNode;
    }
    end = parent;
  } else {
    const rest = node.data.slice(range.endOffset);
    if (rest.trim()) {
      // A line break kept by the page (`white-space: pre-wrap`) would leave an empty line.
      const space = /^[^\S\n]*\n?/.exec(rest)?.[0] ?? '';
      cut(block, node, range.endOffset + space.length);
      return node;
    }
  }
  for (;;) {
    let next = end.nextSibling;
    while (next && !(next instanceof Element) && (next instanceof Comment || !next.textContent?.trim())) {
      next = next.nextSibling;
    }
    if (next instanceof HTMLBRElement) return next;
    if (next instanceof Element && isFootnote(next)) end = next;
    else if (next || end.parentElement === element || !isInline(end.parentElement as Element)) return end;
    else end = end.parentElement as Element;
  }
};

// Code isn't translated.
export const canTranslateInPlace = (range: Range) => {
  const { commonAncestorContainer: at } = range;
  const element = at instanceof Element ? at : at.parentElement;
  return !!element && !element.closest(PRESERVED_SELECTOR);
};

// The sentence around a word, for the model to tell the word's sense. What page translation keeps from
// it is left out: code, and private values unless the user lets them go.
const MAX_SENTENCE = 1000;
export const sentenceContext = async (sentence: Range) => {
  const source = document.createElement('div');
  source.append(sentence.cloneContents());
  const stored = await chrome.storage.local.get(STORAGE_TRANSLATION_MASK_PRIVATE);
  const { html } = translationSource(
    source,
    PRESERVED_SELECTOR,
    stored[STORAGE_TRANSLATION_MASK_PRIVATE] !== false
  );
  const text = new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '';
  return text
    .replace(new RegExp(PLACEHOLDER_RE.source, 'g'), '…')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_SENTENCE);
};

// The language of the page's text there, for Chrome's translator. Few words tell little, so they are
// read with what stands around them.
const ENOUGH_TO_TELL = 200;
export const languageAround = async (range: Range) => {
  const known = await detectLanguage(range.toString());
  if (known) return known;
  let around = blockOf(range.endContainer) as HTMLElement | null;
  while (around?.parentElement && (around.innerText ?? '').length < ENOUGH_TO_TELL) {
    around = around.parentElement;
  }
  const { languages } = await chrome.i18n.detectLanguage((around?.innerText ?? '').slice(0, 2000));
  return languages[0]?.language ?? (document.documentElement.lang || 'en');
};

export const toggleSentenceTranslation = (
  range: Range,
  language: Language,
  labels: TranslationLabels
) => {
  const at = range.endContainer;
  // The page took the text away while Alt was down.
  if (!(at instanceof Text) || !at.isConnected || range.collapsed) return;
  setTranslationLabels(labels);
  const over = at.parentElement?.closest(TRANSLATION_TAG);
  if (over) return dismiss(over);
  const element = blockOf(at);
  if (!element) return;
  const block = blocks.get(element) ?? watch(element);

  const source = document.createElement('div');
  source.append(range.cloneContents());
  const end = sentenceEnd(range, element, block);
  if (end.nextSibling && blockWith.has(end.nextSibling)) return dismiss(end.nextSibling);

  const request = new AbortController();
  const overlay = ShizueTranslationOverlay.attach(end.parentElement as Element, language, end);
  blockWith.set(overlay.element, element);
  block.shown.set(overlay.element, { overlay, request });

  const translate = async () => {
    overlay.setLoading(true);
    const stored = await chrome.storage.local.get(STORAGE_TRANSLATION_MASK_PRIVATE);
    const { html, atoms } = translationSource(
      source,
      PRESERVED_SELECTOR,
      stored[STORAGE_TRANSLATION_MASK_PRIVATE] !== false
    );
    const result = await translationService.translateHtmlTextBatch(
      [html],
      pageContext(),
      request.signal
    );
    if (request.signal.aborted) return;
    const translated = result.translatedTexts?.[0];
    if (typeof translated !== 'string') {
      overlay.setError(true, () => void translate(), result.reason);
    } else if (!translated.trim() || translated === html) {
      // Already in the reader's language.
      dismiss(overlay.element);
    } else {
      overlay.setTexts(translated, atoms);
    }
  };
  void translate();
};

import { STORAGE_PAGE_TRANSLATION_MODE, STORAGE_TRANSLATION_LOOK } from '@/config/constants';
import { VALUES } from '@/config/values';
import type { Language } from '@/hooks/language';
import { restorePlaceholders, TEXT_ELEMENTS } from '@/lib/html';
import { translationAttributes } from '@/lib/language';
import type { TranslationFailure } from '@/lib/translationFailure';
import {
  colorBehind,
  DEFAULT_TRANSLATION_OPACITY,
  fontFamily,
  NORMAL_LINE_HEIGHT,
  readableColor,
  type TranslationLook,
} from '@/lib/translationLook';
import DOMPurify from 'dompurify';
import type { TFunction } from 'i18next';

// Translations are LLM output derived from page content, so a prompt injection on the page could
// return active HTML. Keep only inline formatting, and the paragraphs of an element a site rule
// translates whole (lib/siteRules.ts), before inserting it into the page.
const TRANSLATION_ALLOWED_TAGS = [
  'a', 'abbr', 'b', 'bdi', 'bdo', 'br', 'cite', 'code', 'del', 'dfn', 'em', 'i', 'ins', 'kbd',
  'mark', 'p', 'q', 'rp', 'rt', 'ruby', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup',
  'time', 'u', 'var', 'wbr',
];
const TRANSLATION_ALLOWED_ATTR = ['href', 'title', 'lang', 'dir'];

const sanitizeTranslation = (html: string) =>
  DOMPurify.sanitize(html, {
    ALLOWED_TAGS: TRANSLATION_ALLOWED_TAGS,
    ALLOWED_ATTR: TRANSLATION_ALLOWED_ATTR,
  });

const TAG_NAME = 'shizue-translation-overlay';
export const TRANSLATION_TAG = TAG_NAME;
const overlays = new WeakMap<Element, ShizueTranslationOverlay>();

// "Translation only" hides the original with CSS and never removes it: the page element gets this
// attribute, which shrinks its own text to nothing and hides its other children. The one style
// element is unlayered, so it can't reorder the page's cascade layers.
export const TRANSLATION_ONLY_ATTR = 'data-shizue-translation-only';
// A page's `max-width: 65ch` would shrink to nothing with that text, and the translation turn into
// a column one letter wide, so the width it came to before is kept here.
const MAX_WIDTH = '--shizue-max-width';
// How much larger than the original the reader wants translations.
const SCALE = '--shizue-scale';
// How much further apart than the original's the reader wants its lines, and what a line height left
// to the browser counts as then.
const LINES = '--shizue-lines';
const NORMAL_LINE = '--shizue-normal-line';

// A translation inside a flex row would stand beside its original and share the row's width. In a
// tight one (a badge, a label with a checkbox) Chinese, Japanese and Korean, which wrap at any
// letter, then turned into columns one letter wide. Such a row becomes a grid with a column for each
// thing in it and the translation under them all. The attribute holds the row's display, its number
// of columns, and where its things stand (rowAlignment).
const ROW_ATTR = 'data-shizue-row';
const ROW_MAX_COLUMNS = 8;
const ROW = `[${ROW_ATTR}]:not([${TRANSLATION_ONLY_ATTR}])`;
const rowColumnsCss = Array.from({ length: ROW_MAX_COLUMNS }, (_, i) => {
  const before = 'auto '.repeat(i);
  return `${ROW}[${ROW_ATTR}~='${i + 1}'] { grid-template-columns: ${before}1fr !important; }
${ROW}[${ROW_ATTR}~='${i + 1}'][${ROW_ATTR}~='spread'] { grid-template-columns: ${before}auto !important; }`;
}).join('\n');

// 'start': the last column takes the space left over, as the end of a row does. One thing alone is
// aligned in its column. Several centered or spread by the page keep their own widths, which a longer
// translation must not widen, or they would move.
const rowAlignment = (justifyContent: string, columns: number): string => {
  if (['normal', 'start', 'flex-start', 'left'].includes(justifyContent)) return 'start';
  if (columns > 1) return 'spread';
  if (justifyContent === 'space-between') return 'start';
  return ['end', 'flex-end', 'right'].includes(justifyContent) ? 'end' : 'center';
};

const HOST_STYLE_ID = 'shizue-translation-host-style';
const HOST_CSS = `
[${TRANSLATION_ONLY_ATTR}] { font-size: 0 !important; }
[${TRANSLATION_ONLY_ATTR}][style*='${MAX_WIDTH}'] { max-width: var(${MAX_WIDTH}) !important; }
[${TRANSLATION_ONLY_ATTR}]::marker { font-size: 1rem; }
[${TRANSLATION_ONLY_ATTR}] > :not(${TAG_NAME}) { display: none !important; }
[${TRANSLATION_ONLY_ATTR}] > ${TAG_NAME} {
  font-size: calc(var(--shizue-font-size) * var(${SCALE}, 1)) !important;
  line-height: calc(var(--shizue-line-height) * var(${SCALE}, 1) * var(${LINES}, 1)) !important;
  opacity: 1 !important;
}
${ROW}[${ROW_ATTR}~='flex'] { display: grid !important; }
${ROW}[${ROW_ATTR}~='inline-flex'] { display: inline-grid !important; }
${ROW} { grid-auto-flow: column !important; row-gap: 0 !important; }
${ROW}[${ROW_ATTR}~='center'] { justify-items: center !important; }
${ROW}[${ROW_ATTR}~='end'] { justify-items: end !important; }
${ROW} > ${TAG_NAME} { grid-row: 2 !important; }
${ROW}[${ROW_ATTR}~='spread'] > ${TAG_NAME} {
  width: 0 !important;
  min-width: max(100%, var(--shizue-min-width, 0px)) !important;
}
${rowColumnsCss}
`;

let translationOnly = false;
let look: TranslationLook = {};
let settingsWatched = false;

// The words on a translation that failed, in the reader's language (PageTranslator sets them), with
// the reason when the reader can fix it (lib/translationFailure.ts).
export type TranslationLabels = {
  failed: string;
  retry: string;
} & Partial<Record<TranslationFailure, string>>;
let labels: TranslationLabels = { failed: 'Not translated', retry: 'Try again' };
export const setTranslationLabels = (next: TranslationLabels | undefined) => {
  if (next) labels = next;
};

export const translationLabels = (t: TFunction): TranslationLabels => ({
  failed: t('pageTranslation.failed'),
  retry: t('pageTranslation.retry'),
  key: t('pageTranslation.failedKey'),
  limit: t('pageTranslation.failedLimit'),
  connection: t('pageTranslation.failedConnection'),
});

// The rules for page elements go into each tree holding a translation that needs them: shadow roots
// don't see the document's styles.
const styledRoots = new WeakSet<Node>();
const ensureHostStyle = (host: Element) => {
  const root = host.getRootNode();
  if (styledRoots.has(root)) return;
  styledRoots.add(root);
  const sheet = document.createElement('style');
  sheet.id = HOST_STYLE_ID;
  sheet.textContent = HOST_CSS;
  if (root instanceof ShadowRoot) root.appendChild(sheet);
  else if (!document.getElementById(HOST_STYLE_ID)) {
    (document.head ?? document.documentElement).appendChild(sheet);
  }
};

// How many columns a row's own content takes: each child, each run of bare text, ::before and ::after.
const countColumns = (row: Element): number => {
  const inRow = (style: CSSStyleDeclaration) =>
    style.display !== 'none' && style.position !== 'absolute' && style.position !== 'fixed';
  let columns = 0;
  let inText = false;
  for (const node of Array.from(row.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (inText || !node.textContent?.trim()) continue;
      columns++;
      inText = true;
    } else if (
      node.nodeType === Node.ELEMENT_NODE &&
      !overlays.has(node as Element) &&
      inRow(window.getComputedStyle(node as Element))
    ) {
      columns++;
      inText = false;
    }
  }
  for (const pseudo of ['::before', '::after']) {
    const style = window.getComputedStyle(row, pseudo);
    if (!['none', 'normal'].includes(style.content) && inRow(style)) columns++;
  }
  return columns;
};

// The style of the host's letters. Figma's tags have `font-size: 0`, and only the word inside has a
// size: a translation with the host's own would have no size either.
const letterStyle = (host: Element): CSSStyleDeclaration => {
  const style = window.getComputedStyle(host);
  if (parseFloat(style.fontSize) > 0) return style;
  const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const { data, parentElement } = walker.currentNode as Text;
    if (!data.trim() || !parentElement || parentElement.closest(TAG_NAME)) continue;
    const letters = window.getComputedStyle(parentElement);
    if (parseFloat(letters.fontSize) > 0) return letters;
  }
  return style;
};

const WARNING_ICON =
  '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5"/><path d="M12 16.2v.3"/></svg>';
const RETRY_ICON =
  '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>';
const ERROR_STYLE = `
  .shizue-failed {
    display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap;
    padding: 2px 0; font-size: 12px; line-height: 18px; font-style: normal; font-weight: normal;
    letter-spacing: normal; text-transform: none; text-decoration: none;
  }
  .shizue-failed-text { display: inline-flex; align-items: center; gap: 4px; opacity: 0.6; }
  .shizue-retry {
    all: unset; display: inline-flex; align-items: center; gap: 3px; cursor: pointer;
    color: ${VALUES.light.action}; font-size: 12px; line-height: 18px; border-radius: 4px; padding: 0 2px;
  }
  .shizue-retry:hover { text-decoration: underline; text-underline-offset: 2px; }
  .shizue-retry:focus-visible { outline: 2px solid currentColor; outline-offset: 1px; }
  @media (prefers-color-scheme: dark) { .shizue-retry { color: ${VALUES.dark.action}; } }
`;

const setTranslationOnly = (mode: unknown) => {
  const next = mode === 'translationOnly';
  if (next === translationOnly) return;
  translationOnly = next;
  document.querySelectorAll(TAG_NAME).forEach((element) => overlays.get(element)?.applyMode());
};

const setLook = (next: unknown) => {
  look = (next as TranslationLook | undefined) ?? {};
  document.querySelectorAll(TAG_NAME).forEach((element) => overlays.get(element)?.updateLook());
};

// Every frame reads the settings itself, and a change applies to translations already on the page.
const watchSettings = () => {
  if (settingsWatched) return;
  settingsWatched = true;
  void chrome.storage.local
    .get([STORAGE_PAGE_TRANSLATION_MODE, STORAGE_TRANSLATION_LOOK])
    .then((stored) => {
      setTranslationOnly(stored[STORAGE_PAGE_TRANSLATION_MODE]);
      setLook(stored[STORAGE_TRANSLATION_LOOK]);
    });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (STORAGE_PAGE_TRANSLATION_MODE in changes) {
      setTranslationOnly(changes[STORAGE_PAGE_TRANSLATION_MODE].newValue);
    }
    if (STORAGE_TRANSLATION_LOOK in changes) setLook(changes[STORAGE_TRANSLATION_LOOK].newValue);
  });
};

// The translation shown under a page element: a plain element with this object holding its state,
// not a custom element. Content scripts have no customElements, and in Firefox the polyfill left
// the elements without their methods, so page translation stopped at the first one.
export class ShizueTranslationOverlay {
  private translatedText = '';
  private isLoading = true;
  private hasError = false;
  // The elements the translation's {{n}} placeholders stand for, and whether all came back.
  private atoms: Node[] = [];
  private atomsRestored = true;
  // The translation's own elements but code: what the atoms brought keeps its fonts.
  private ownElements: HTMLElement[] = [];
  private onRetry: (() => void) | null = null;
  private failure: TranslationFailure | undefined;
  // The page element hidden behind this translation.
  private hiddenHost: Element | null = null;

  // `sentence`: under one sentence of the page element's text (lib/sentenceTranslator.ts), which
  // stays on show in every mode.
  private constructor(
    readonly element: HTMLElement,
    private readonly sentence: boolean
  ) {}

  // The page element is as it was before its translation (the page took the translation away).
  static showOriginal(host: Element) {
    ShizueTranslationOverlay.showText(host);
    host.removeAttribute(ROW_ATTR);
  }

  private static showText(host: Element) {
    host.removeAttribute(TRANSLATION_ONLY_ATTR);
    const { style } = host as HTMLElement;
    if (style.getPropertyValue(MAX_WIDTH)) style.removeProperty(MAX_WIDTH);
  }

  // At the end of the element, or for a sentence's translation right after the child it ends with.
  static attach(
    parent: Element,
    language: Language | null,
    sentenceEnd?: ChildNode
  ): ShizueTranslationOverlay {
    watchSettings();
    const overlay = new ShizueTranslationOverlay(document.createElement(TAG_NAME), !!sentenceEnd);
    if (language) Object.assign(overlay.element, translationAttributes(language));
    overlays.set(overlay.element, overlay);
    if (sentenceEnd) sentenceEnd.after(overlay.element);
    else parent.appendChild(overlay.element);
    overlay.placeUnder(parent);
    overlay.render();
    return overlay;
  }

  // The overlay attached directly under the element, if any.
  static find(parent: Element): ShizueTranslationOverlay | undefined {
    const element = Array.from(parent.children).find((child) => overlays.has(child));
    return element && overlays.get(element);
  }

  remove() {
    const host = this.element.parentElement;
    this.hide(false);
    this.element.remove();
    if (host) ShizueTranslationOverlay.showOriginal(host);
  }

  // Keeps the translation under the original where the page lays its content out in a row or a grid.
  private placeUnder(host: Element) {
    const { style } = this.element;
    const { display, flexDirection, flexWrap, justifyContent } = window.getComputedStyle(host);
    if (display.endsWith('grid')) {
      style.gridColumn = '1 / -1';
    } else if (display.endsWith('flex') && flexDirection === 'row') {
      if (flexWrap !== 'nowrap') {
        // The row can already take another line: after ::after, as wide as the row.
        style.order = '1';
        style.flex = '0 0 100%';
        return;
      }
      const columns = countColumns(host);
      if (columns > ROW_MAX_COLUMNS) return;
      style.gridColumn = '1 / -1';
      ensureHostStyle(host);
      host.setAttribute(ROW_ATTR, `${display} ${columns} ${rowAlignment(justifyContent, columns)}`);
    }
  }

  // Shows the translation alone when that is the mode and it is complete; otherwise both.
  applyMode() {
    this.hide(
      translationOnly &&
        !this.sentence &&
        !this.isLoading &&
        !this.hasError &&
        this.translatedText.trim() !== '' &&
        this.atomsRestored
    );
  }

  updateLook() {
    this.applyLook();
    if (!this.isLoading && !this.hasError) this.keepReadable();
  }

  // The look the reader picked, on a translation and not on the waiting square or the failure note.
  private applyLook() {
    const { style, parentElement } = this.element;
    if (!parentElement) return;
    const shown = !this.isLoading && !this.hasError;
    const {
      opacity = DEFAULT_TRANSLATION_OPACITY,
      size,
      color,
      font,
      weight,
      lineHeight,
      letterSpacing,
    } = shown ? look : {};
    const page = window.getComputedStyle(parentElement);
    const letters = letterStyle(parentElement);
    const letterSize = parseFloat(letters.fontSize);
    const inherits = parseFloat(page.fontSize) > 0;
    const scale = (size ?? 100) / 100;
    style.setProperty(SCALE, String(scale));
    style.fontSize = !inherits ? `${letterSize * scale}px` : size ? `${size}%` : '';
    style.color = color ? readableColor(color, page.color, colorBehind(parentElement)) : '';
    style.fontFamily = font ? fontFamily(font, page.fontFamily) : '';
    for (const own of this.ownElements) own.style.fontFamily = font ? 'inherit' : '';
    style.fontWeight = weight ? String(Math.min(900, Number(page.fontWeight) + weight)) : '';
    style.letterSpacing = letterSpacing
      ? `calc(${parseFloat(page.letterSpacing) || 0}px + ${letterSpacing / 100}em)`
      : '';
    const lines = (lineHeight ?? 100) / 100;
    style.setProperty(LINES, String(lines));
    style.setProperty(NORMAL_LINE, lineHeight ? String(NORMAL_LINE_HEIGHT) : '');
    if (!shown) return;
    style.opacity = String(opacity / 100);
    // A line height the page gives in px would stay as it is under larger letters.
    let line = parseFloat(letters.lineHeight) / letterSize;
    if (lineHeight && !Number.isFinite(line)) line = NORMAL_LINE_HEIGHT;
    if (inherits && !size && !lineHeight) style.lineHeight = '';
    else style.lineHeight = Number.isFinite(line) ? String(line * lines) : 'normal';
  }

  private hide(on: boolean) {
    const el = this.element;
    const host = on ? el.parentElement : this.hiddenHost;
    if (!host) return;
    if (on && !this.hiddenHost) {
      // Read before the host's own text shrinks to nothing.
      const style = window.getComputedStyle(host);
      const letters = letterStyle(host);
      el.style.setProperty('--shizue-font-size', letters.fontSize);
      el.style.setProperty(
        '--shizue-line-height',
        letters.lineHeight === 'normal'
          ? `calc(var(--shizue-font-size) * var(${NORMAL_LINE}))`
          : letters.lineHeight
      );
      const { maxWidth } = style;
      ensureHostStyle(host);
      host.setAttribute(TRANSLATION_ONLY_ATTR, '');
      if (style.maxWidth !== maxWidth) (host as HTMLElement).style.setProperty(MAX_WIDTH, maxWidth);
      this.hiddenHost = host;
    } else if (!on && this.hiddenHost) {
      ShizueTranslationOverlay.showText(host);
      this.hiddenHost = null;
      // The line height is told from the host's text, which had no size until now.
      this.applyLook();
    }
  }

  private render() {
    const el = this.element;
    el.style.visibility = 'visible';
    const parentElement = el.parentElement;
    if (!parentElement) return;
    if (
      !this.sentence &&
      TEXT_ELEMENTS.includes(parentElement.tagName) &&
      window.getComputedStyle(parentElement).display === 'inline'
    ) {
      el.style.display = 'inline-block';
    } else {
      el.style.display = 'block';
    }
    el.style.transition = 'max-height 0.3s ease-in-out, opacity 0.3s ease-in-out';
    el.style.boxSizing = 'border-box';

    el.style.overflow = 'hidden'; // for max-height transition
    el.style.maxHeight = '0px';

    if (this.isLoading) {
      el.style.maxHeight = '0px';
      setTimeout(() => {
        el.style.opacity = '1';
      }, 0);
      el.innerHTML = `
        <style>
          .shizue-waiting { display: flex; align-items: center; justify-content: center; height: 18px; padding: 1px 0; }
          .shizue-waiting::before { content: ''; width: 8px; height: 8px; background: ${VALUES.light.mint}; animation: shizue-beating 1.2s ease-in-out infinite; }
          @keyframes shizue-beating { 50% { opacity: .25; } }
          @media (prefers-reduced-motion: reduce) { .shizue-waiting::before { animation: none; } }
        </style>
        <div class="shizue-waiting"></div>
      `;
      this.applyLook();
      el.style.lineHeight = 'normal';
      // Under an inherited `white-space: pre-wrap` the template's line breaks render as a blank
      // line that pushes the square out of the 20px box (e.g. cerebras.ai blog paragraphs).
      el.style.whiteSpace = 'normal';
      setTimeout(() => {
        el.style.maxHeight = '20px';
      }, 0);
    } else if (this.hasError) {
      this.renderError();
    } else {
      el.style.maxHeight = '20px';
      el.innerHTML = sanitizeTranslation(this.translatedText);
      this.ownElements = Array.from(el.querySelectorAll<HTMLElement>(':not(code, kbd, samp)'));
      this.atomsRestored = restorePlaceholders(el, this.atoms);
      el.style.whiteSpace = '';
      this.applyLook();
      this.keepReadable();

      const targetHeight = el.scrollHeight + 'px';
      if (el.style.maxHeight !== targetHeight) {
        setTimeout(() => {
          el.style.maxHeight = targetHeight;
        }, 0);
        setTimeout(() => {
          el.style.opacity = String((look.opacity ?? DEFAULT_TRANSLATION_OPACITY) / 100);
        }, 0);
        setTimeout(() => {
          el.style.overflow = 'visible';
          el.style.maxHeight = 'none';
        }, 400);
      }
    }
    this.applyMode();
  }

  // A small note where the translation would be, with a button that tries again. It stays until
  // the reader retries or translation stops. Clicks don't reach the page: the paragraph may be a link.
  private renderError() {
    const el = this.element;
    el.innerHTML = `<style>${ERROR_STYLE}</style>`;
    const note = document.createElement('span');
    note.className = 'shizue-failed';
    const text = document.createElement('span');
    text.className = 'shizue-failed-text';
    text.innerHTML = WARNING_ICON;
    text.append((this.failure && labels[this.failure]) || labels.failed);
    note.append(text);
    if (this.onRetry) {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'shizue-retry';
      retry.innerHTML = RETRY_ICON;
      retry.append(labels.retry);
      const stop = (e: Event) => e.stopPropagation();
      retry.addEventListener('pointerdown', stop);
      retry.addEventListener('mousedown', stop);
      retry.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.onRetry?.();
      });
      note.append(retry);
    }
    el.append(note);
    this.applyLook();
    el.style.lineHeight = 'normal';
    el.style.whiteSpace = 'normal';
    el.style.opacity = '1';
    el.style.overflow = 'visible';
    el.style.maxHeight = 'none';
    this.keepReadable();
  }

  // Where the page squeezes the element (a badge in a tight card), the text keeps room for four
  // letters a line, or for all of it when it is shorter.
  private keepReadable() {
    const { style } = this.element;
    style.minWidth = '';
    style.setProperty('width', 'max-content', 'important');
    const width = this.element.offsetWidth + 1; // offsetWidth may have rounded down
    style.width = '';
    style.setProperty('--shizue-min-width', `min(4em, ${width}px)`);
    style.minWidth = 'var(--shizue-min-width)';
  }

  // Public methods for external control
  setTexts(translatedText: string, atoms: Node[] = []) {
    this.translatedText = translatedText;
    this.atoms = atoms;
    this.isLoading = false;
    this.hasError = false;
    this.render();
  }

  setLoading(loading: boolean) {
    this.isLoading = loading;
    if (loading) {
      this.hasError = false;
    }
    this.render();
  }

  setError(hasError: boolean, onRetry: (() => void) | null = null, failure?: TranslationFailure) {
    this.hasError = hasError;
    this.onRetry = onRetry;
    this.failure = failure;
    if (hasError) {
      this.isLoading = false;
    }
    this.render();
  }

  getLoading(): boolean {
    return this.isLoading;
  }

  getError(): boolean {
    return this.hasError;
  }
}

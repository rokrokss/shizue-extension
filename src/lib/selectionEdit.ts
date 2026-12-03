// Text selected in an input field or an editor on the page, for the selection toolbar's writing
// cards (components/SelectionToolbar): where it is, and how to put the card's text in its place or
// under it.

export type EditTarget =
  | {
      kind: 'input';
      element: HTMLInputElement | HTMLTextAreaElement;
      start: number;
      end: number;
      text: string;
    }
  | { kind: 'editable'; root: HTMLElement; range: Range; text: string };

// Inputs that hold a line of text to write. Passwords are left alone.
const TEXT_INPUT_TYPES = new Set(['text', 'search', 'url', 'tel', '']);

export const isTextField = (
  element: Node | null
): element is HTMLInputElement | HTMLTextAreaElement =>
  element instanceof HTMLTextAreaElement ||
  (element instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(element.type));

// The focused element, looking into open shadow roots (a page's own web components).
const deepActiveElement = () => {
  let element = document.activeElement;
  while (element?.shadowRoot?.activeElement) element = element.shadowRoot.activeElement;
  return element;
};

// The selection in the focused input or textarea.
export const fieldSelection = (): EditTarget | null => {
  const element = deepActiveElement();
  if (!isTextField(element) || element.readOnly || element.disabled) return null;
  const start = element.selectionStart;
  const end = element.selectionEnd;
  if (start === null || end === null || start === end) return null;
  return { kind: 'input', element, start, end, text: element.value.slice(start, end) };
};

// The editor holding `range`, when the selection is inside one the user can type in.
export const editableRoot = (range: Range): HTMLElement | null => {
  const node = range.commonAncestorContainer;
  const element = node instanceof Element ? node : node.parentElement;
  const editable = element?.closest<HTMLElement>(
    '[contenteditable]:not([contenteditable="false"])'
  );
  if (!editable?.isContentEditable) return null;
  // The outermost editable element, which takes the focus.
  let root = editable;
  while (root.parentElement?.isContentEditable) root = root.parentElement;
  return root;
};

// Whether the target still holds the text it was opened on: the page may have changed it since.
const stillThere = (target: EditTarget) =>
  target.kind === 'input'
    ? target.element.isConnected &&
      target.element.value.slice(target.start, target.end) === target.text
    : target.root.isConnected && target.range.toString() === target.text;

// Puts `text` in place of the selection or on a new line under it. execCommand types it as the
// user would, so editors that keep their own state (React fields, rich text editors) see the change
// and it can be undone. Returns false when the target changed or took nothing, for the card to copy
// the text instead.
export const writeEdit = (target: EditTarget, answer: string, where: 'replace' | 'below') => {
  if (!stillThere(target)) return false;
  // A double click on Windows takes the space after a word too; the replacement keeps it.
  const text =
    where === 'replace'
      ? `${target.text.match(/^\s*/)![0]}${answer.trim()}${target.text.match(/\s*$/)![0]}`
      : answer.trim();
  if (target.kind === 'input') {
    const { element, start, end } = target;
    const insert =
      where === 'replace' ? text : `${element instanceof HTMLInputElement ? ' ' : '\n'}${text}`;
    const from = where === 'replace' ? start : end;
    const before = element.value;
    element.focus();
    element.setSelectionRange(from, end);
    if (!document.execCommand('insertText', false, insert) || element.value === before) {
      element.setRangeText(insert, from, end, 'end');
      element.dispatchEvent(
        new InputEvent('input', { bubbles: true, inputType: 'insertText', data: insert })
      );
    }
    return element.value !== before;
  }
  const { root, range } = target;
  const before = root.textContent;
  root.focus();
  const selection = window.getSelection();
  if (!selection) return false;
  const at = range.cloneRange();
  if (where === 'below') at.collapse(false);
  selection.removeAllRanges();
  selection.addRange(at);
  const done =
    where === 'replace'
      ? document.execCommand('insertText', false, text)
      : document.execCommand('insertParagraph') && document.execCommand('insertText', false, text);
  return done && root.textContent !== before;
};

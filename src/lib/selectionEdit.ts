// Text selected in an input field or an editor on the page, for the selection toolbar's writing
// cards (components/SelectionToolbar): where it is, and how to put the card's text in its place,
// under it, or for a reply at the caret.

export type EditTarget =
  | {
      kind: 'input';
      element: HTMLInputElement | HTMLTextAreaElement;
      start: number;
      end: number;
      text: string;
    }
  | { kind: 'editable'; root: HTMLElement; range: Range; text: string };

export const fieldOf = (target: EditTarget) =>
  target.kind === 'input' ? target.element : target.root;

// Inputs that hold a line of text to write. Passwords are left alone.
const TEXT_INPUT_TYPES = new Set(['text', 'search', 'url', 'tel', '']);

export const isTextField = (
  element: Node | null
): element is HTMLInputElement | HTMLTextAreaElement =>
  element instanceof HTMLTextAreaElement ||
  (element instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(element.type));

// The focused element, looking into open shadow roots (a page's own web components).
export const deepActiveElement = () => {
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

// The editor holding `node`, when it is inside one the user can type in.
const editorAround = (node: Node): HTMLElement | null => {
  // Not instanceof, which a frame's nodes fail.
  const element = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  const editable = element?.closest<HTMLElement>(
    '[contenteditable]:not([contenteditable="false"])'
  );
  if (!editable?.isContentEditable) return null;
  // The outermost editable element, which takes the focus.
  let root = editable;
  while (root.parentElement?.isContentEditable) root = root.parentElement;
  return root;
};

export const editableRoot = (range: Range) => editorAround(range.commonAncestorContainer);

// The selection where `element` is: Chrome keeps one for each shadow root, and a frame has its own.
const selectionAt = (element: Element) =>
  (element.getRootNode() as Document).getSelection?.() ?? window.getSelection();

// Where a reply goes: the caret in the field holding `node`, when it has one. No text is selected
// there, so writing takes nothing of the user's away. After selected words it is their end. A right
// click on an empty line selects its line break on a Mac, and the end of that is the next line.
export const caretTarget = (node: Node): EditTarget | null => {
  if (isTextField(node)) {
    if (node.readOnly || node.disabled || node !== deepActiveElement()) return null;
    const { selectionStart, selectionEnd, value } = node;
    const words = value.slice(selectionStart ?? 0, selectionEnd ?? 0).trim();
    const at = (words ? selectionEnd : selectionStart) ?? value.length;
    return { kind: 'input', element: node, start: at, end: at, text: '' };
  }
  const root = editorAround(node);
  if (!root) return null;
  const selection = selectionAt(root);
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0).cloneRange();
  if (!root.contains(range.endContainer)) return null;
  range.collapse(!range.toString().trim());
  return { kind: 'editable', root, range, text: '' };
};

// The focused field in a frame, for a menu opened there: the caret in it when the frame is of the
// page's own origin (the editors of many mail and blog sites), or else the frame itself.
export const frameCaretTarget = (): EditTarget | Element | null => {
  let element = deepActiveElement();
  while (element?.localName === 'iframe') {
    const inner = (element as HTMLIFrameElement).contentDocument?.activeElement;
    if (!inner) return element;
    element = inner;
  }
  return element && (caretTarget(element) ?? element);
};

// Whether the target still holds the text it was opened on: the page may have changed it since.
const stillThere = (target: EditTarget) =>
  target.kind === 'input'
    ? target.element.isConnected &&
      target.element.value.slice(target.start, target.end) === target.text
    : target.root.isConnected && target.range.toString() === target.text;

// What is written right before the caret, on the same line.
const beforeCaret = (target: EditTarget) => {
  if (target.kind === 'input') return target.element.value.slice(0, target.start);
  const { startContainer, startOffset } = target.range;
  return startContainer.nodeType === Node.TEXT_NODE
    ? (startContainer as Text).data.slice(0, startOffset)
    : '';
};

// Editors that keep their own state read the selection, and draw, a moment after it changes.
const settle = () => new Promise((resolve) => setTimeout(resolve, 100));

// Hands `text` to an editor as a paste. False when it left the paste to the browser, which does
// nothing for one that isn't the user's.
const pasteInto = (root: HTMLElement, text: string) => {
  const clipboardData = new DataTransfer();
  clipboardData.setData('text/plain', text);
  return !root.dispatchEvent(
    new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true, composed: true })
  );
};

// Types in an editor that left the paste. execCommand leaves out the `beforeinput` that the user's
// own typing sends, and Slate (Discord's message field) writes only what that brings: the text was
// on screen alone, and the field sent and took nothing more until the page was loaded again. An
// editor that writes it itself cancels the event.
const typeInto = (
  root: HTMLElement,
  selection: Selection,
  inputType: 'insertText' | 'insertParagraph',
  data?: string
) =>
  !root.dispatchEvent(
    new InputEvent('beforeinput', {
      inputType,
      data,
      targetRanges: [new StaticRange(selection.getRangeAt(0))],
      bubbles: true,
      cancelable: true,
      composed: true,
    })
  ) || root.ownerDocument.execCommand(inputType, false, data);

// Puts `text` in place of the selection, on a new line under it, or at the caret (caretTarget). It
// goes in as the user's own typing or paste would, so editors that keep their own state (React
// fields, rich text editors) see the change and it can be undone. Returns false when the target
// changed or took nothing, for the card to copy the text instead.
export const writeEdit = async (
  target: EditTarget,
  answer: string,
  where: 'replace' | 'below' | 'caret'
) => {
  if (!stillThere(target)) return false;
  // A double click on Windows takes the space after a word too; the replacement keeps it.
  const text =
    where === 'replace'
      ? `${target.text.match(/^\s*/)![0]}${answer.trim()}${target.text.match(/\s*$/)![0]}`
      : where === 'caret'
        ? `${/\S$/.test(beforeCaret(target)) ? ' ' : ''}${answer.trim()}`
        : answer.trim();
  if (target.kind === 'input') {
    const { element, start, end } = target;
    const insert =
      where === 'below' ? `${element instanceof HTMLInputElement ? ' ' : '\n'}${text}` : text;
    const from = where === 'below' ? end : start;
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
  const selection = selectionAt(root);
  if (!selection) return false;
  const at = range.cloneRange();
  if (where === 'below') at.collapse(false);
  selection.removeAllRanges();
  selection.addRange(at);
  await settle();
  // Pasted first, a single line too: typed, several lines came out as one in Lexical and as the
  // last one in Draft.js, and any text in an empty Draft.js field broke it.
  if (!pasteInto(root, where === 'below' ? `\n${text}` : text)) {
    if (where === 'below') {
      if (!typeInto(root, selection, 'insertParagraph')) return false;
      await settle();
    }
    typeInto(root, selection, 'insertText', text);
  }
  await settle();
  return root.textContent !== before;
};

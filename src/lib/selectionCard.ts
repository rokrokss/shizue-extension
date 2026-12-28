// The selection toolbar's cards (components/SelectionToolbar): what a card asks the model for, and
// the pure helpers around it. No runtime imports, so the tests can load this file directly.

import type { Language } from '@/hooks/language';

// What a card does with the selected text. Reading: translate, explain, summarize, look it up in
// the page (an X-ray, lib/xray.ts) or ask about it. Writing, in an input field: fix it, rewrite
// it, or translate it into the language being written in; or, from the field's context menu, draft a
// reply to what the page says around it (lib/replyContext.ts).
export type CardTask =
  | 'translate'
  | 'explain'
  | 'summarize'
  | 'lookup'
  | 'ask'
  | 'fix'
  | 'rewrite'
  | 'writeTranslate'
  | 'reply';

export type RewriteStyle = 'natural' | 'shorter' | 'longer' | 'polite' | 'casual' | 'custom';

export const REWRITE_STYLES: RewriteStyle[] = ['natural', 'shorter', 'longer', 'polite', 'casual'];

export type CardRequest = {
  task: CardTask;
  // The selected text; for a reply, the page's text around the field.
  text: string;
  // The page's title, for the tasks whose prompt names it.
  title: string;
  // translate and writeTranslate: the language to write.
  language?: Language;
  // translate, for the word under the mouse that Alt translates: the sentence it is in, and the
  // language of the page's text when Chrome's own translator is to translate them.
  sentence?: string;
  chromeFrom?: string;
  // lookup: the page's passages that mention the text, and whether they stop where the reader is.
  xray?: { passages: string; cut: boolean };
  // ask: the question. reply: what the user wants to say, if they said.
  question?: string;
  // rewrite: how, and for 'custom' the user's own words.
  style?: RewriteStyle;
  instruction?: string;
};

// The writing tasks give back text to put in place of the selection, or for a reply at the caret.
export const isWritingTask = (task: CardTask) =>
  task === 'fix' || task === 'rewrite' || task === 'writeTranslate' || task === 'reply';

// In the page's text around a field: where the field starts and ends, and where the reply goes.
export const FIELD_START = '[[my field starts]]';
export const FIELD_END = '[[my field ends]]';
export const REPLY_MARK = '[[my reply goes here]]';

const WIDE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

// A word or a short phrase: the toolbar looks it up in the page instead of explaining it. Chinese
// and Japanese have no spaces, so there it goes by characters.
export const isShortSelection = (text: string) => {
  const trimmed = text.trim();
  if (!trimmed || /\n/.test(trimmed)) return false;
  if (WIDE.test(trimmed) && !/\s/.test(trimmed)) return Array.from(trimmed).length <= 12;
  return trimmed.length <= 40 && trimmed.split(/\s+/).length <= 3;
};

// A passage long enough to be worth summarizing: a few sentences, not one. Chinese and Japanese go
// by characters.
export const isLongSelection = (text: string) => {
  const trimmed = text.trim();
  const spaces = trimmed.split(/\s+/).length - 1;
  if (WIDE.test(trimmed) && spaces < 10) return Array.from(trimmed).length >= 100;
  return spaces + 1 >= 40;
};

export type DiffPart = { type: 'same' | 'del' | 'ins'; text: string };

// Words, the spaces between them and punctuation each count as one; Chinese and Japanese
// characters too, since they have no spaces.
const tokens = (text: string) =>
  text.match(
    /\s+|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[\p{L}\p{N}\p{M}_'’-]+|[^\s]/gu
  ) ?? [];

// Past this many token pairs a diff costs too much; the change shows as one replacement.
const MAX_DIFF_CELLS = 4_000_000;

// What changed between `before` and `after`, word by word, for the fix card's marks.
export const diffText = (before: string, after: string): DiffPart[] => {
  const a = tokens(before);
  const b = tokens(after);
  const parts: DiffPart[] = [];
  const push = (type: DiffPart['type'], text: string) => {
    if (!text) return;
    const last = parts[parts.length - 1];
    if (last?.type === type) last.text += text;
    else parts.push({ type, text });
  };
  if (a.length * b.length > MAX_DIFF_CELLS) {
    push('del', before);
    push('ins', after);
    return parts;
  }
  // Longest common subsequence, filled from the end so the walk below goes forward.
  const width = b.length + 1;
  const lcs = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i * width + j] =
        a[i] === b[j]
          ? lcs[(i + 1) * width + j + 1] + 1
          : Math.max(lcs[(i + 1) * width + j], lcs[i * width + j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      push('same', a[i]);
      i++;
      j++;
    } else if (
      i < a.length &&
      (j === b.length || lcs[(i + 1) * width + j] >= lcs[i * width + j + 1])
    ) {
      // The old words before the new ones.
      push('del', a[i++]);
    } else {
      push('ins', b[j++]);
    }
  }
  return parts;
};

// How many places changed: each run of deletions and insertions between unchanged text, ignoring
// runs that only change spacing.
export const changeCount = (parts: DiffPart[]) => {
  let count = 0;
  let inChange = false;
  for (const part of parts) {
    if (part.type === 'same' && part.text.trim()) {
      inChange = false;
    } else if (part.type !== 'same' && part.text.trim() && !inChange) {
      count++;
      inChange = true;
    }
  }
  return count;
};

// A model's answer may come wrapped in quotes or a code fence even when asked for the text alone.
export const cleanRewrite = (answer: string, original: string) => {
  let text = answer.trim();
  const fence = text.match(/^```[\w-]*\n([\s\S]*?)\n```$/);
  if (fence) text = fence[1];
  const quoted = text.match(/^(["“”'「『])([\s\S]*)(["“”'」』])$/);
  if (quoted && !/^["“”'「『]/.test(original.trim())) text = quoted[2];
  return text;
};

// An answer's references point back to what the model read. The text of a web page has its longer
// lines numbered like [¶12], and a PDF its pages; an answer gives the number of where something
// comes from, and the side panel finds that line in the tab or opens the PDF at that page
// (lib/pageSeek.ts). Numbers run on through a chat, so each names one place in it.

import type { PageAttachment } from '@/lib/indexDB';

// Shorter lines (menus, buttons, headings) get no number: a section rarely starts there, and
// numbering them would cost tokens.
const MIN_LINE_CHARS = 40;
const NUMBERED_LINE = /^\[¶(\d+)\] (.*)$/gm;

export const numberPageLines = (text: string, from = 1) => {
  let next = from;
  return text
    .split('\n')
    .map((line) =>
      line.replace(/\s/g, '').length >= MIN_LINE_CHARS ? `[¶${next++}] ${line}` : line
    )
    .join('\n');
};

// What stands between the pages in a PDF's text (lib/pdfText.ts).
export const PDF_PAGE_BREAK = '\f';

export const numberPdfPages = (text: string, from = 1) =>
  text
    .split(PDF_PAGE_BREAK)
    .map((page, i) => `[¶${from + i}] (page ${i + 1})\n${page}`)
    .join('\n');

// The page a numbered line of a PDF stands for, or null for a line of a web page, which is longer.
export const pdfPageOf = (line: string) => Number(line.match(/^\(page (\d+)\)$/)?.[1]) || null;

export const hasPageLines = (prompt: string) => /^\[¶\d+\] /m.test(prompt);

export const hasPdfPages = (prompt: string) => /^\[¶\d+\] \(page 1\)$/m.test(prompt);

const readLines = (text: string) =>
  new Map(Array.from(text.matchAll(NUMBERED_LINE), (match) => [Number(match[1]), match[2]]));

// A prompt's numbered lines, by number. The side panel asks on every render while an answer
// streams in, so the last few prompts' lines are kept.
const cache = new Map<string, Map<number, string>>();
const CACHE_SIZE = 16;

export const pageLines = (prompt: string) => {
  let lines = cache.get(prompt);
  if (!lines) {
    lines = readLines(prompt);
    if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value!);
    cache.set(prompt, lines);
  }
  return lines;
};

// An attached page's text as the model reads it.
export const attachedText = ({ text, pdf, firstLine }: PageAttachment) =>
  firstLine === undefined
    ? text
    : pdf
      ? numberPdfPages(text, firstLine)
      : numberPageLines(text, firstLine);

const attachedCache = new WeakMap<PageAttachment, Map<number, string>>();

export const attachedLines = (page: PageAttachment) => {
  let lines = attachedCache.get(page);
  if (!lines) {
    lines =
      page.firstLine === undefined ? new Map<number, string>() : readLines(attachedText(page));
    attachedCache.set(page, lines);
  }
  return lines;
};

const lastOf = (lines: Map<number, string>) => [...lines.keys()].at(-1) ?? 0;

type Asked = { role: string; content: string; attachments?: PageAttachment[] };

// The first number a chat hasn't used yet.
export const nextPageLine = (messages: Asked[]) =>
  1 +
  Math.max(
    0,
    ...messages
      .filter((m) => m.role === 'human')
      .flatMap((m) => [
        lastOf(pageLines(m.content)),
        ...(m.attachments ?? []).map((page) => lastOf(attachedLines(page))),
      ])
  );

// Numbers the web pages and PDFs among a new question's attachments. Captions have times instead,
// and other files, pasted text and what a search found have no place to show.
export const withPageLines = (pages: PageAttachment[], messages: Asked[]) => {
  let next = nextPageLine(messages);
  return pages.map((page) => {
    if (!page.pdf && (!page.url || page.captions)) return page;
    const numbered = { ...page, firstLine: next };
    const last = lastOf(attachedLines(numbered));
    if (!last) return page;
    next = last + 1;
    return numbered;
  });
};

const CODE = '```[\\s\\S]*?(?:```|$)|`[^`\\n]*`';
// [¶12], a range like [¶12-15], or several like [¶12, ¶15].
const LINES = '\\[¶ ?(\\d+)([^\\]\\n]{0,40})\\](?!\\()';
const CODE_OR_LINES = new RegExp(`${CODE}|${LINES}`, 'g');
const CODE_OR_SPACED_LINES = new RegExp(`${CODE}|[ \\t]*${LINES}`, 'g');

// Turns the [¶12] numbers an answer gives into links to #p=<number>, outside code. A range points
// to its first line.
export const linkPageLines = (markdown: string) =>
  markdown.replace(CODE_OR_LINES, (match, line: string | undefined, rest: string) =>
    line === undefined
      ? match
      : [line, ...Array.from(rest.matchAll(/[,;、] ?¶? ?(\d+)/g), (more) => more[1])]
          .map((n) => `[¶${n}](#p=${n})`)
          .join(' ')
  );

// An answer to use elsewhere, where its numbers point nowhere.
export const dropPageLines = (markdown: string) =>
  markdown.replace(CODE_OR_SPACED_LINES, (match, line: string | undefined) =>
    line === undefined ? match : ''
  );

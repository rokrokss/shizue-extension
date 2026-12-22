// What a Markdown answer reads as, on one line: the history list shows it, and its search looks in
// it, so neither has the marks the chat draws (**bold**, # headings, list markers, link targets,
// code fences). Not a parser: it covers what answers write, and leaves anything else as written.

import { CITATION_TITLE, tidyCitations } from '@/lib/webSources';

const FENCE = /^\s{0,3}(?:```|~~~)/;
const CHART_FENCE = /^\s{0,3}```chart\b/;
const RULE = /^\s{0,3}(?:([-*_])(?:\s*\1){2,}|=+)\s*$/;
const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)+\|?\s*$/;
const HEADING = /^\s{0,3}#{1,6}(?:\s+|$)/;
const QUOTE = /^\s{0,3}(?:>\s?)+/;
const LIST_ITEM = /^\s*(?:[-*+]|\d{1,9}[.)])\s+(?:\[[ xX]\]\s+)?/;
const CODE_SPAN = /`([^`]+)`/g;
const CODE_MARK = /\uE000(\d+)\uE001/g;
// [¶12] page line numbers, which the chat draws as a chip (lib/pageLines.ts).
const PAGE_LINE = /\[¶ ?\d+[^\]\n]{0,40}\](?!\()/g;
// A web citation after a sentence, as tidyCitations leaves it: the chat draws it as a source chip.
const CITED = new RegExp(
  String.raw`[ \t]*\[[^\]]*\]\((?:[^()\s]|\([^()\s]*\))+\s+"${CITATION_TITLE}"\)`,
  'g'
);
// [label](target "title") and ![alt](src), with one level of parentheses in the target.
const LINK = /!?\[([^\]]*)\]\((?:[^()\s]|\([^()\s]*\))*(?:\s+"[^"]*")?\)/g;
const AUTOLINK = /<(https?:\/\/[^>\s]+)>/g;
const BOLD_STARS = /\*\*(\S(?:.*?\S)?)\*\*/g;
const BOLD_UNDERSCORES = /(^|\W)__(\S(?:.*?\S)?)__(?!\w)/g;
const ITALIC_STAR = /(^|[^\w*])\*([^\s*](?:[^*]*?[^\s*])?)\*(?![\w*])/g;
const ITALIC_UNDERSCORE = /(^|\W)_([^\s_](?:[^_]*?[^\s_])?)_(?!\w)/g;
// A backslash-escaped mark (\*) is a character: it is set aside as one of U+E121 to U+E17E until
// the marks around it are gone.
const ESCAPE = /\\([!-/:-@[-`{-~])/g;
const ESCAPED = /[\uE121-\uE17E]/g;

const plainInline = (text: string) =>
  text
    .replace(ESCAPE, (_, mark: string) => String.fromCharCode(0xe100 + mark.charCodeAt(0)))
    .replace(PAGE_LINE, '')
    .replace(CITED, '')
    .replace(LINK, '$1')
    .replace(AUTOLINK, '$1')
    .replace(BOLD_STARS, '$1')
    .replace(BOLD_UNDERSCORES, '$1$2')
    .replace(ITALIC_STAR, '$1$2')
    .replace(ITALIC_UNDERSCORE, '$1$2')
    .replace(ESCAPED, (mark) => String.fromCharCode(mark.charCodeAt(0) - 0xe100));

const plainLine = (line: string) => {
  if (RULE.test(line) || TABLE_RULE.test(line)) return '';
  let text = line.replace(HEADING, '').replace(QUOTE, '').replace(LIST_ITEM, '');
  if (text.trimStart().startsWith('|')) {
    text = text.trim().replace(/^\||\|$/g, '').replace(/\|/g, ' ');
  }
  // Code spans keep what is in them, also inside bold (**`npm install`**).
  const codes: string[] = [];
  const masked = text.replace(
    CODE_SPAN,
    (_, code: string) => `\uE000${codes.push(code) - 1}\uE001`
  );
  return plainInline(masked).replace(CODE_MARK, (_, i: string) => codes[Number(i)]);
};

export const plainText = (markdown: string) => {
  // Code blocks keep their lines as written; a chart block is drawn as a chart, so it has no words.
  // Citations are tidied first, as the chat does: a page's later citations go.
  let fence: 'code' | 'chart' | null = null;
  return tidyCitations(markdown)
    .split('\n')
    .map((line) => {
      if (FENCE.test(line)) {
        fence = fence ? null : CHART_FENCE.test(line) ? 'chart' : 'code';
        return '';
      }
      if (fence) return fence === 'code' ? line : '';
      return plainLine(line);
    })
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
};

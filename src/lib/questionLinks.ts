import { MESSAGE_FETCH_LINK_PREVIEW } from '@/config/constants';
import { LinkPreviewFetch, previewText } from '@/lib/linkPreview';
import { MAIN_TEXT_EXCLUDE } from '@/lib/mainText';
import type { PageText } from '@/lib/tabText';

// Links written in a question (components/Chat/ChatInput): their pages are read without opening
// them, as a link preview reads them (lib/linkPreview.ts: https only, without the user's cookies),
// and go with the question like an attached tab.

export const MAX_QUESTION_LINKS = 3;
// Less text than this is a page that needs a sign-in or draws its text with scripts.
const MIN_TEXT_CHARS = 200;

// A link without the punctuation of the sentence around it. A closing parenthesis stays when the
// link opened it, as Wikipedia's "Foo_(bar)" does.
const trimLink = (link: string) => {
  let end = link.length;
  for (; end > 0; end--) {
    const char = link[end - 1];
    if (char === ')') {
      const body = link.slice(0, end);
      if ((body.match(/\(/g) ?? []).length >= (body.match(/\)/g) ?? []).length) break;
    } else if (!/[.,;:!?'"’”\]}>]/.test(char)) break;
  }
  return link.slice(0, end);
};

// The question's web links, each once.
export const questionLinks = (text: string): string[] => [
  ...new Set((text.match(/https?:\/\/[^\s<>"'`]+/g) ?? []).map(trimLink)),
];

// The page behind a link, or null when it can't be read that way.
export const readQuestionLink = async (url: string): Promise<PageText | null> => {
  try {
    const page: LinkPreviewFetch = await chrome.runtime.sendMessage({
      action: MESSAGE_FETCH_LINK_PREVIEW,
      url,
    });
    if (!page?.success) return null;
    const { title, description, text } = previewText(page.html, MAIN_TEXT_EXCLUDE);
    if (text.replace(/\s/g, '').length < MIN_TEXT_CHARS) return null;
    return {
      title: title || new URL(page.url).hostname,
      url: page.url,
      text: [description, text].filter(Boolean).join('\n\n'),
    };
  } catch {
    return null;
  }
};

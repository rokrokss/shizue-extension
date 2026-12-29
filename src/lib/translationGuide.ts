// Who page translation writes as and the words it always translates the same way, for all sites and
// for single ones (Settings → Translation → Role and terms). Without either nothing is added to the
// request, and translations saved before they existed still count. Captions, images and the selection
// toolbar don't use them.

const ROLE_INSTRUCTIONS = {
  news: 'Translate as a news reporter: the plain, exact wording of news outlets in the target language, with the names of people, places and organizations as they are established there.',
  tech: 'Translate as a technology reporter: the terms developers and the tech press really use in the target language, with products, companies and APIs named as they are known there.',
  research:
    "Translate as a researcher in the page's field: that field's established academic terms in the target language, exact about claims, numbers and how certain they are.",
  novel:
    "Translate as a literary translator: prose that reads as if written in the target language, with the narrator's voice, the rhythm and each character's way of speaking kept, and idioms translated by what they mean.",
};

export const TRANSLATION_ROLES = ['none', 'news', 'tech', 'research', 'novel', 'own'] as const;

// 'own' is what the reader wrote; 'none' is no role, as before roles existed.
export type TranslationRole = (typeof TRANSLATION_ROLES)[number];

// The string a role is called by.
export const roleName = (role: TranslationRole) =>
  `settings.translationGuideRole${role[0].toUpperCase()}${role.slice(1)}`;

export const TRANSLATION_ROLE_MAX_CHARS = 500;
export const TRANSLATION_TERM_MAX_CHARS = 100;

// A term is for the target language it was written in. Without `to` the word stays as it is.
export type TranslationTerm = { from: string; to?: string; language: string };

// A site without a role has the one of all sites.
export type TranslationGuide = { role?: TranslationRole; own?: string; terms?: TranslationTerm[] };

// Sites are hostnames without "www."; a site's guide holds for its subdomains too.
export type TranslationGuides = {
  all?: TranslationGuide;
  sites?: Record<string, TranslationGuide>;
};

export const siteName = (hostname: string) => hostname.toLowerCase().replace(/^www\./, '');

// The site in what was typed, an address or a hostname, or null.
export const typedSite = (typed: string): string | null => {
  const text = typed.trim();
  if (!text || /\s/.test(text)) return null;
  try {
    const { hostname } = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    return /[^.]\.[^.]/.test(hostname) || hostname === 'localhost' ? siteName(hostname) : null;
  } catch {
    return null;
  }
};

// The site whose guide a page has: its own, or the nearest it is a subdomain of.
export const guideSite = (hostname: string, guides: TranslationGuides): string | undefined => {
  const host = siteName(hostname);
  return Object.keys(guides.sites ?? {})
    .filter((site) => host === site || host.endsWith(`.${site}`))
    .sort((a, b) => b.length - a.length)[0];
};

const sameTerm = (one: string, other: string) => one.toLowerCase() === other.toLowerCase();

export const termsFor = (guide: TranslationGuide | undefined, language: string) =>
  (guide?.terms ?? []).filter((term) => term.language === language);

// The terms with one more, in place of what the same word was in that language.
export const withTerm = (
  terms: TranslationTerm[] = [],
  from: string,
  to: string,
  language: string
): TranslationTerm[] => [
  ...terms.filter((term) => term.language !== language || !sameTerm(term.from, from)),
  to && to !== from ? { from, to, language } : { from, language },
];

// The guides with one changed, for all sites or `site`. One with nothing in it is left out.
export const withGuide = (
  guides: TranslationGuides,
  site: string | null,
  guide: TranslationGuide
): TranslationGuides => {
  const kept = guide.role || guide.own || guide.terms?.length ? guide : undefined;
  if (site === null) return { ...guides, all: kept };
  const { [site]: _, ...sites } = guides.sites ?? {};
  return { ...guides, sites: kept ? { ...sites, [site]: kept } : sites };
};

// What a page's translation follows: its site's role, or else that of all sites, and the terms of
// both, where the site's come first.
export type PageGuide = { role: TranslationRole; own?: string; terms: TranslationTerm[] };

export const pageGuide = (
  hostname: string,
  guides: TranslationGuides,
  language: string
): PageGuide => {
  const site = guideSite(hostname, guides);
  const ofSite = site === undefined ? undefined : guides.sites?.[site];
  const { role = 'none', own } = (ofSite?.role ? ofSite : guides.all) ?? {};
  const terms = termsFor(ofSite, language);
  const shared = termsFor(guides.all, language).filter(
    ({ from }) => !terms.some((term) => sameTerm(term.from, from))
  );
  return {
    ...(role === 'own' && own?.trim()
      ? { role, own: own.trim() }
      : { role: role in ROLE_INSTRUCTIONS ? role : 'none' }),
    terms: [...terms, ...shared],
  };
};

// Snippets are HTML, where a term can run over tags, line breaks and escaped signs.
const plainText = (html: string) =>
  html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .toLowerCase();

const termsIn = (html: string, terms: TranslationTerm[]) => {
  if (terms.length === 0) return terms;
  const text = plainText(html);
  return terms.filter(({ from }) => text.includes(from.toLowerCase().replace(/\s+/g, ' ')));
};

// Saved translations are kept apart by what changed them: the role, and the terms in the snippet.
export const guideCacheKey = (guide: PageGuide, html: string): string => {
  const terms = termsIn(html, guide.terms);
  if (guide.role === 'none' && terms.length === 0) return '';
  return `#${JSON.stringify([
    guide.role,
    guide.own ?? '',
    terms.map(({ from, to }) => [from, to ?? '']).sort(),
  ])}`;
};

// The part of the prompt for a batch, with only the terms that are in it.
export const guideSection = (guide: PageGuide, texts: string[]): string => {
  const instructions =
    guide.role === 'own'
      ? `The reader asks for this:\n"""\n${guide.own}\n"""`
      : guide.role === 'none'
        ? ''
        : ROLE_INSTRUCTIONS[guide.role];
  const terms = termsIn(texts.join('\n'), guide.terms);
  return [
    instructions &&
      `
===How to word the translation===
${instructions}
This is about wording only. The instructions above always come first: when to return an empty string, the output format, the order, the HTML and the placeholders.
`,
    terms.length > 0 &&
      `
===Terms===
Wherever one of these appears in a snippet, in any letter case or form, translate it as given here every time. Add only the particles or endings the sentence needs.
${terms
  .map(({ from, to }) =>
    to
      ? `- ${JSON.stringify(from)} → ${JSON.stringify(to)}`
      : `- ${JSON.stringify(from)}: do not translate it, keep it in its original spelling`
  )
  .join('\n')}
`,
  ]
    .filter(Boolean)
    .join('');
};

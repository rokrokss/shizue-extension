import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import {
  guideCacheKey,
  guideSection,
  guideSite,
  pageGuide,
  termsFor,
  typedSite,
  withGuide,
  withTerm,
} from '../src/lib/translationGuide.ts';

const temporaries = [];
after(() => Promise.all(temporaries.map((file) => rm(file, { force: true }))));
const load = async (source) => {
  const temporary = fileURLToPath(new URL(`../.wxt/translation-guide-${randomUUID()}.mjs`, import.meta.url));
  temporaries.push(temporary);
  await build({ entryPoints: [fileURLToPath(new URL(source, import.meta.url))], outfile: temporary, bundle: true, platform: 'node', format: 'esm', packages: 'external', logLevel: 'silent' });
  return import(pathToFileURL(temporary).href);
};
const { getHtmlTranslationBatchPrompt } = await load('../src/lib/prompts.ts');

const korean = 'Korean_한국어';
const japanese = 'Japanese_日本語';

test('a site is read from an address or a hostname, and nothing else', () => {
  assert.equal(typedSite('techdaily.example'), 'techdaily.example');
  assert.equal(typedSite(' https://www.TechDaily.example/a/b?c=d '), 'techdaily.example');
  assert.equal(typedSite('news.techdaily.example/today'), 'news.techdaily.example');
  assert.equal(typedSite('localhost:3000'), 'localhost');
  for (const typed of ['', '  ', 'tech', 'tech daily', 'https://', '.example', 'example.']) assert.equal(typedSite(typed), null, typed);
});

test("a site's guide holds for www and its subdomains, the nearest one first", () => {
  const guides = { sites: { 'example.com': { role: 'news' }, 'blog.example.com': { role: 'tech' } } };
  assert.equal(guideSite('www.example.com', guides), 'example.com');
  assert.equal(guideSite('shop.example.com', guides), 'example.com');
  assert.equal(guideSite('a.blog.example.com', guides), 'blog.example.com');
  assert.equal(guideSite('notexample.com', guides), undefined);
  assert.equal(guideSite('', guides), undefined);
  assert.equal(guideSite('example.com', {}), undefined);
});

test("a site has its own role, or that of all sites, and both sites' terms with its own first", () => {
  const guides = {
    all: {
      role: 'own',
      own: ' Like a reporter. ',
      terms: [{ from: 'Agent', to: '요원', language: korean }, { from: 'Pixel', language: korean }, { from: 'agent', to: 'エージェント', language: japanese }],
    },
    sites: {
      'tech.example': { role: 'tech', terms: [{ from: 'agent', to: '에이전트', language: korean }] },
      'plain.example': { role: 'none' },
      'terms.example': { terms: [{ from: 'token', to: '토큰', language: korean }] },
    },
  };
  assert.deepEqual(pageGuide('tech.example', guides, korean), {
    role: 'tech',
    terms: [{ from: 'agent', to: '에이전트', language: korean }, { from: 'Pixel', language: korean }],
  });
  assert.equal(pageGuide('plain.example', guides, korean).role, 'none');
  assert.equal(pageGuide('terms.example', guides, korean).own, 'Like a reporter.');
  assert.deepEqual(pageGuide('other.example', guides, japanese).terms, [guides.all.terms[2]]);
  // Nothing written for "write your own", and a role this build doesn't know.
  assert.deepEqual(pageGuide('a.example', { all: { role: 'own', own: ' ' } }, korean), { role: 'none', terms: [] });
  assert.deepEqual(pageGuide('a.example', { all: { role: 'poet' } }, korean), { role: 'none', terms: [] });
  assert.deepEqual(pageGuide('a.example', {}, korean), { role: 'none', terms: [] });
});

test('a word has one translation in a language, and a guide with nothing in it is not kept', () => {
  let terms = withTerm(undefined, 'agent', '요원', korean);
  terms = withTerm(terms, 'agent', 'エージェント', japanese);
  terms = withTerm(terms, 'Agent', '에이전트', korean);
  assert.deepEqual(termsFor({ terms }, korean), [{ from: 'Agent', to: '에이전트', language: korean }]);
  assert.deepEqual(termsFor({ terms }, japanese), [{ from: 'agent', to: 'エージェント', language: japanese }]);
  assert.deepEqual(withTerm([], 'Pixel', '', korean), [{ from: 'Pixel', language: korean }]);
  assert.deepEqual(withTerm([], 'Pixel', 'Pixel', korean), [{ from: 'Pixel', language: korean }]);

  const guides = withGuide({ all: { role: 'news' } }, 'a.example', { role: 'tech' });
  assert.deepEqual(guides, { all: { role: 'news' }, sites: { 'a.example': { role: 'tech' } } });
  assert.deepEqual(withGuide(guides, 'a.example', { terms: [] }).sites, {});
  assert.equal(withGuide(guides, null, { role: undefined }).all, undefined);
});

test('saved translations keep their keys without a role or terms, and change only where a term is', () => {
  const none = { role: 'none', terms: [] };
  const terms = [{ from: 'Context window', to: '컨텍스트 윈도', language: korean }, { from: 'R&D', to: '연구개발', language: korean }];
  assert.equal(guideCacheKey(none, 'Hello'), '');
  assert.equal(guideCacheKey({ role: 'none', terms }, 'Hello'), '');
  assert.notEqual(guideCacheKey({ role: 'none', terms }, 'A <b>context</b>\n windows'), '');
  assert.notEqual(guideCacheKey({ role: 'none', terms }, 'The R&amp;D team'), '');
  const keys = new Set([
    guideCacheKey(none, 'Hello'),
    guideCacheKey({ role: 'news', terms }, 'Hello'),
    guideCacheKey({ role: 'own', own: 'news', terms }, 'Hello'),
    guideCacheKey({ role: 'tech', terms }, 'Hello'),
    guideCacheKey({ role: 'tech', terms }, 'context window'),
  ]);
  assert.equal(keys.size, 5);
  assert.equal(
    guideCacheKey({ role: 'none', terms }, 'R&amp;D context window'),
    guideCacheKey({ role: 'none', terms: terms.toReversed() }, 'R&amp;D context window')
  );
});

test('the prompt has the role and only the terms of its batch, before the page and the snippets', () => {
  const texts = ['<p>The agents wait.</p>'];
  const batch = JSON.stringify(texts);
  const context = { title: 'T', site: 'a.example' };
  const plain = getHtmlTranslationBatchPrompt(batch, korean, context, 'haeyo');
  assert.equal(getHtmlTranslationBatchPrompt(batch, korean, context, 'haeyo', guideSection({ role: 'none', terms: [] }, texts)), plain);
  assert.equal(guideSection({ role: 'none', terms: [{ from: 'token', to: '토큰', language: korean }] }, texts), '');

  const prompt = getHtmlTranslationBatchPrompt(batch, korean, context, 'haeyo', guideSection({
    role: 'own',
    own: 'Like a reporter.',
    terms: [{ from: 'agent', to: '에이전트', language: korean }, { from: 'wait', language: korean }, { from: 'token', to: '토큰', language: korean }],
  }, texts));
  assert.match(prompt, /"""\nLike a reporter\.\n"""/);
  assert.match(prompt, /- "agent" → "에이전트"\n- "wait": do not translate it/);
  assert.ok(!prompt.includes('토큰'));
  const order = ['**Tone:**', '===How to word the translation===', '===Terms===', '===The page these snippets come from===', '===Input HTML Snippets'].map((part) => prompt.indexOf(part));
  assert.ok(order.every((at, i) => at > (order[i - 1] ?? 0)), order.join());
  assert.match(guideSection({ role: 'tech', terms: [] }, texts), /technology reporter/);
});

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readdir, readFile, rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';

const root = fileURLToPath(new URL('..', import.meta.url));
const temporaries = [];
after(() => Promise.all(temporaries.map((file) => rm(file, { force: true }))));
const load = async (source, stubs = {}) => {
  const temporary = fileURLToPath(new URL(`../.wxt/selection-toolbar-${randomUUID()}.mjs`, import.meta.url));
  temporaries.push(temporary);
  await build({
    entryPoints: [fileURLToPath(new URL(source, import.meta.url))],
    outfile: temporary,
    bundle: true,
    platform: 'node',
    format: 'esm',
    packages: 'external',
    logLevel: 'silent',
    plugins: [{ name: 'stubs', setup(builder) {
      builder.onResolve({ filter: /.*/ }, ({ path }) => (path in stubs ? { path, namespace: 'stub' } : undefined));
      builder.onLoad({ filter: /.*/, namespace: 'stub' }, ({ path }) => ({ contents: stubs[path], loader: 'js', resolveDir: root }));
    } }],
  });
  return import(pathToFileURL(temporary).href);
};

const { isShortSelection, isLongSelection, diffText, changeCount, cleanRewrite } = await load('../src/lib/selectionCard.ts');

test('The toolbar and its menus stay in the window wherever the text is', async () => {
  const { placeToolbar, viewport } = await load('../src/lib/selectionPlace.ts');
  for (const view of [{ width: 1265, height: 580 }, { width: 406, height: 360 }])
    for (let x = 0; x <= view.width; x += 7)
      for (let bottom = 1; bottom <= view.height; bottom += 7) {
        const { left, top, menuPlace, menuMaxHeight } = placeToolbar({ x, top: bottom - 24, bottom }, 150, 188, view);
        const at = `${view.width}x${view.height}, text ending at ${x}, ${bottom}`;
        assert.ok(left >= 8 && left + 150 <= view.width - 8, `toolbar, ${at}`);
        // With the tooltip under it.
        assert.ok(top >= 8 && top + 32 + 22 <= view.height, `toolbar, ${at}`);
        assert.ok(left + menuPlace.left >= 8 && left + menuPlace.left + 188 <= view.width - 8, `menu, ${at}`);
        const start = menuPlace.top === undefined ? top + 32 - menuPlace.bottom - menuMaxHeight : top + menuPlace.top;
        assert.ok(start >= 8 && start + menuMaxHeight <= view.height - 8, `menu, ${at}`);
        assert.ok(menuMaxHeight >= 100, `menu, ${at}`);
      }
  // A scrollbar that takes room is not part of the window the toolbar can use.
  globalThis.window = { innerWidth: 1279, innerHeight: 580 };
  globalThis.document = { scrollingElement: { clientWidth: 1265, clientHeight: 580 } };
  try {
    assert.deepEqual(viewport(), { width: 1265, height: 580 });
  } finally {
    delete globalThis.window;
    delete globalThis.document;
  }
});

test('A word or short phrase counts as short, by characters in Chinese and Japanese', () => {
  assert.equal(isShortSelection('active sleep'), true);
  assert.equal(isShortSelection('  REM  '), true);
  assert.equal(isShortSelection('a rhythm strikingly similar to REM sleep'), false);
  assert.equal(isShortSelection('one\ntwo'), false);
  assert.equal(isShortSelection(''), false);
  assert.equal(isShortSelection('活動睡眠'), true);
  assert.equal(isShortSelection('研究者たちは一時間ごとに短い活動睡眠を記録した'), false);
  // Korean has spaces, so it goes by words.
  assert.equal(isShortSelection('활동성 수면'), true);
});

test('Only a passage of a few sentences is long enough to summarize', () => {
  const sentence = 'Researchers recorded short bursts of active sleep about once an hour.';
  assert.equal(isLongSelection(sentence), false);
  assert.equal(isLongSelection(`${sentence} ${sentence} ${sentence} ${sentence}`), true);
  assert.equal(isLongSelection('研究者たちは一時間ごとに短い活動睡眠を記録した'), false);
  assert.equal(isLongSelection('研究者たちは一時間ごとに短い活動睡眠を記録した。'.repeat(5)), true);
  assert.equal(isLongSelection('연구자들은 한 시간마다 짧은 활동성 수면을 기록했다.'), false);
});

test('The fix card marks each changed word, old before new', () => {
  const parts = diffText('I has tested it and it work fine.', 'I have tested it and it works fine.');
  assert.deepEqual(parts, [
    { type: 'same', text: 'I ' },
    { type: 'del', text: 'has' },
    { type: 'ins', text: 'have' },
    { type: 'same', text: ' tested it and it ' },
    { type: 'del', text: 'work' },
    { type: 'ins', text: 'works' },
    { type: 'same', text: ' fine.' },
  ]);
  assert.equal(changeCount(parts), 2);
  // Both sides read back whole.
  const join = (type) => parts.filter((p) => p.type === 'same' || p.type === type).map((p) => p.text).join('');
  assert.equal(join('del'), 'I has tested it and it work fine.');
  assert.equal(join('ins'), 'I have tested it and it works fine.');

  assert.equal(changeCount(diffText('Same text.', 'Same text.')), 0);
  // Characters, not words, in Japanese.
  assert.equal(changeCount(diffText('私は学生です', '私は先生です')), 1);
  // Spacing alone is no fix.
  assert.equal(changeCount(diffText('a  b', 'a b')), 0);
});

test('A rewrite comes back without the quotes or code fence a model may add', () => {
  assert.equal(cleanRewrite('"Thanks a lot!"', 'thanks lot'), 'Thanks a lot!');
  assert.equal(cleanRewrite('```\nline one\nline two\n```', 'x'), 'line one\nline two');
  assert.equal(cleanRewrite('“Hi”', '“hi”'), '“Hi”');
  assert.equal(cleanRewrite('  plain  ', 'plain'), 'plain');
});

// The background side of a card, with a model that streams what the test gives it.
const background = async () => {
  globalThis.__card = { calls: [], script: [], error: null };
  globalThis.chrome = {
    runtime: { onConnect: { addListener: (fn) => { globalThis.__card.connect = fn; } } },
  };
  const { selectionCardPortListeners } = await load('../src/services/background/selectionCard.ts', {
    '@/entrypoints/background/states/language': 'export const getCurrentLanguage = () => "Korean_한국어";',
    '@/entrypoints/background/states/ready': 'export const whenBackgroundStateReady = async () => {};',
    '@/lib/tokenUsageTracker': 'export const trackStreamingTokenUsage = async (preset, chunk) => { __card.usage = chunk; };',
    '@/logs': 'export const errorLog = () => {}; export const debugLog = () => {};',
    '@/services/background/chatgpt': 'export const chatErrorCode = (err) => err.code;',
    '@/services/background/chatModelHandler': `
      export const getChatModelPreset = () => ({ modelName: 'gpt' });
      export const reasoningEffortFor = async () => 'medium';
      export const fitLocalContext = (messages) => ({ messages, truncated: false });`,
    '@/lib/models': `
      import { AIMessageChunk } from '@langchain/core/messages';
      export const isLocalModel = () => false;
      export const localContextLength = () => 0;
      export const getModelInstance = (options) => ({
        stream: async (messages, { signal }) => {
          __card.calls.push({ options, messages, signal });
          if (__card.error) throw __card.error;
          return (async function* () {
            for (const part of __card.script) {
              await new Promise((resolve) => setTimeout(resolve, 1));
              if (signal.aborted) throw new Error('aborted');
              yield new AIMessageChunk(part);
            }
          })();
        },
      });`,
  });
  selectionCardPortListeners();
  return (request) => {
    const sent = [];
    const listeners = { message: [], disconnect: [] };
    const port = {
      name: 'selection_card',
      postMessage: (message) => sent.push(message),
      onMessage: { addListener: (fn) => listeners.message.push(fn) },
      onDisconnect: { addListener: (fn) => listeners.disconnect.push(fn) },
    };
    globalThis.__card.connect(port);
    listeners.message.forEach((fn) => fn(request));
    const settled = () => sent.some((m) => m.done || m.error);
    return {
      sent,
      disconnect: () => listeners.disconnect.forEach((fn) => fn()),
      finished: async () => {
        for (let i = 0; i < 200 && !settled(); i++) await new Promise((r) => setTimeout(r, 5));
        return sent;
      },
    };
  };
};

test('A card streams its answer and asks without the persona for text being written', async () => {
  const open = await background();
  const card = globalThis.__card;

  card.script = [{ content: '', additional_kwargs: { reasoning_content: 'Hmm.' } }, { content: '포유류의 ' }, { content: '렘수면' }];
  const translate = open({ task: 'translate', text: 'REM sleep in mammals', title: 'Page', language: 'Japanese_日本語' });
  const sent = await translate.finished();
  assert.deepEqual(sent, [{ thinking: true }, { delta: '포유류의 ' }, { delta: '렘수면' }, { done: true }]);
  const [call] = card.calls;
  assert.equal(call.options.fast, true);
  assert.equal(call.options.reasoningEffort, undefined);
  assert.equal(call.messages.length, 2, 'a reading card goes with the system message');
  assert.match(call.messages[1].content, /into Japanese_日本語/);
  assert.ok(card.usage, 'token usage is tracked');
  assert.doesNotMatch(call.messages[1].content, /===the sentence it is in===/);

  card.calls = [];
  const sentence = 'The last train leaves at midnight.';
  await open({ task: 'translate', text: 'leaves', title: 'Page', language: 'Japanese_日本語', sentence }).finished();
  assert.match(card.calls[0].messages[1].content, /===the sentence it is in===\nThe last train leaves at midnight\.\n\n===text to translate===\nleaves$/);

  card.calls = [];
  card.script = [{ content: 'I have tested it.' }];
  await open({ task: 'fix', text: 'I has tested it.', title: 'Page' }).finished();
  assert.equal(card.calls[0].messages.length, 1, 'writing goes without the persona');
  assert.match(card.calls[0].messages[0].content, /===text to fix===\nI has tested it\./);

  card.calls = [];
  await open({ task: 'rewrite', text: 'hi', title: 'Page', style: 'loud' }).finished();
  assert.match(card.calls[0].messages[0].content, /reads naturally/, 'an unknown style rewrites naturally');

  card.calls = [];
  await open({ task: 'rewrite', text: 'hi', title: 'Page', style: 'custom', instruction: 'as a haiku' }).finished();
  assert.match(card.calls[0].messages[0].content, /===how to rewrite it===\nas a haiku/);

  card.calls = [];
  const thread = 'Kim: Friday?\n[[my reply goes here]]\nSend';
  await open({ task: 'reply', text: thread, title: 'Mail (mail.example)' }).finished();
  assert.equal(card.calls[0].messages.length, 1, 'a reply goes without the persona too');
  assert.equal(card.calls[0].options.fast, true);
  const reply = card.calls[0].messages[0].content;
  assert.ok(reply.endsWith(`===text of the page around the field===\n${thread}`));
  assert.match(reply, /Mail \(mail\.example\)/);
  assert.doesNotMatch(reply, /===what I want to say===/);
  card.calls = [];
  await open({ task: 'reply', text: thread, title: 'Mail', question: '금요일은 어려워요' }).finished();
  assert.match(card.calls[0].messages[0].content, /===what I want to say===\n금요일은 어려워요\n/);

  card.calls = [];
  await open({ task: 'explain', text: 'REM', title: 'Page' }).finished();
  assert.equal(card.calls[0].options.fast, false);
  assert.equal(card.calls[0].options.reasoningEffort, 'medium');

  card.calls = [];
  await open({ task: 'ask', text: 'REM', title: 'Page', question: 'What is it?' }).finished();
  assert.match(card.calls[0].messages[1].content, /===selected text===\nREM\n===end of selected text===\n\nWhat is it\?$/);

  assert.deepEqual(await open({ task: 'delete', text: 'x', title: '' }).finished(), [{ error: 'Bad request' }]);
  assert.deepEqual(await open({ task: 'fix', text: '  ', title: '' }).finished(), [{ error: 'Bad request' }]);

  card.error = Object.assign(new Error('Sign in again'), { code: 'chatgpt_sign_in_ended' });
  assert.deepEqual(await open({ task: 'fix', text: 'x', title: '' }).finished(), [
    { error: 'Sign in again', code: 'chatgpt_sign_in_ended' },
  ]);
  card.error = null;

  // Closing the card stops the model, and nothing more is sent.
  card.calls = [];
  card.script = Array.from({ length: 50 }, () => ({ content: 'word ' }));
  const closed = open({ task: 'summarize', text: 'long text', title: 'Page' });
  await new Promise((r) => setTimeout(r, 10));
  closed.disconnect();
  const count = closed.sent.length;
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(card.calls[0].signal.aborted, true);
  assert.equal(closed.sent.length, count);
  assert.ok(!closed.sent.some((m) => m.done || m.error));
});

test("Chrome's translator answers for a word and its sentence, and the model where it can't", async () => {
  const open = await background();
  const card = globalThis.__card;
  card.script = [{ content: '출발합니다' }];
  const words = { leaves: '낙엽', 'It leaves at midnight.': '자정에 출발합니다.' };
  globalThis.self = globalThis;
  globalThis.Translator = {
    create: async ({ sourceLanguage }) => {
      if (sourceLanguage !== 'en') throw new Error('no such pair');
      return { translate: async (text) => words[text] };
    },
  };
  try {
    const word = {
      task: 'translate',
      text: 'leaves',
      title: 'Page',
      language: 'Korean_한국어',
      sentence: 'It leaves at midnight.',
    };
    assert.deepEqual(await open({ ...word, chromeFrom: 'en-US' }).finished(), [
      { delta: '낙엽' },
      { sentence: '자정에 출발합니다.' },
      { done: true },
    ]);
    assert.equal(card.calls.length, 0, 'no model is asked');
    // Not ticked, a language Chrome doesn't have, and a page in the reader's own.
    for (const chromeFrom of [undefined, 'la', 'ko']) {
      card.calls = [];
      const sent = await open({ ...word, chromeFrom }).finished();
      assert.deepEqual(sent, [{ delta: '출발합니다' }, { done: true }], String(chromeFrom));
      assert.equal(card.calls.length, 1, String(chromeFrom));
    }
  } finally {
    delete globalThis.Translator;
    delete globalThis.self;
  }
});

test('Every language has the selection toolbar strings, with the same placeholders', async () => {
  const flatten = (value, prefix = '') =>
    Object.entries(value).flatMap(([key, v]) =>
      typeof v === 'object' ? flatten(v, `${prefix}${key}.`) : [[`${prefix}${key}`, v]]
    );
  const placeholders = (text) => (text.match(/{{\w+}}/g) ?? []).sort().join();
  const english = new Map(flatten(JSON.parse(await readFile(`${root}src/locales/en.json`, 'utf8')).selectionToolbar));
  for (const file of (await readdir(`${root}src/locales`)).filter((f) => f.endsWith('.json'))) {
    const block = JSON.parse(await readFile(`${root}src/locales/${file}`, 'utf8')).selectionToolbar;
    assert.ok(block, `${file} has no selectionToolbar`);
    const strings = new Map(flatten(block));
    assert.deepEqual([...strings.keys()].sort(), [...english.keys()].sort(), file);
    for (const [key, text] of strings) {
      assert.ok(text.trim(), `${file} ${key} is empty`);
      assert.equal(placeholders(text), placeholders(english.get(key)), `${file} ${key}`);
    }
  }
});

test('Alt selects the sentence or word holding the character under the mouse', async () => {
  const { segmentAt } = await load('../src/lib/textAtPoint.ts');
  const text = 'When octopuses sleep, their skin flickers. Researchers recorded short bursts.';
  const pick = (index, unit, locale) => {
    const found = segmentAt(text, index, unit, locale);
    return found && text.slice(found.start, found.end);
  };
  assert.equal(pick(text.indexOf('skin'), 'sentence'), 'When octopuses sleep, their skin flickers.');
  assert.equal(pick(text.indexOf('bursts'), 'sentence'), 'Researchers recorded short bursts.');
  assert.equal(pick(text.indexOf('skin') + 2, 'word'), 'skin');
  // A space or punctuation is no word.
  assert.equal(pick(text.indexOf(' skin'), 'word'), null);
  assert.equal(pick(text.indexOf(','), 'word'), null);
  // An unknown page language falls back to the default.
  assert.equal(pick(text.indexOf('skin'), 'word', 'en_US'), 'skin');
  const japanese = '研究者たちは活動睡眠を記録した。夢は一度以上進化したかもしれない。';
  const found = segmentAt(japanese, japanese.indexOf('夢'), 'sentence', 'ja');
  assert.equal(japanese.slice(found.start, found.end), '夢は一度以上進化したかもしれない。');
  const word = segmentAt(japanese, japanese.indexOf('睡眠') + 1, 'word', 'ja');
  assert.equal(japanese.slice(word.start, word.end).includes('睡眠'), true);
});

// A batch of the browser agent's actions (runBrowserAgent), with the answers of a model and a site
// written here in their place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { unlink } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const event = () => ({ addListener() {}, removeListener() {}, hasListener: () => false });
const nothing = { get: async () => ({}), set: async () => {}, remove: async () => {}, onChanged: event() };

// A site: `pages[url]` is its controls by name, each with what pressing it does to the site.
let site;
const lastOf = (list) => list[list.length - 1];
const inPage = {
  stillComing: () => false,
  pageActivity: () => ({ busy: false, newDocument: false, readable: true, changedAt: Date.now() - 5000 }),
  snapshotPage: (_max, after) => {
    // The numbers given before stay, as in the real one.
    if (after === undefined) site.refs = new Map();
    const elements = Object.entries(site.pages[site.url]).map(([name, { press, ...more }]) => {
      const key = `${site.url} ${name}`;
      if (!site.refs.has(key)) site.refs.set(key, Math.max(after ?? 0, ...site.refs.values()) + 1);
      return { ref: site.refs.get(key), tag: 'button', name, ...more };
    });
    return { url: site.url, title: '', text: '', elements, scroll: { y: 0, height: 1, viewport: 1 } };
  },
  performAction: (action) => {
    const key = [...site.refs].find(([, ref]) => ref === action.ref)?.[0] ?? '';
    const name = key.slice(site.url.length + 1);
    if (!key.startsWith(`${site.url} `)) return { ok: false, error: 'not_found' };
    site.did.push(action.kind === 'type' ? `${name}: ${action.text}` : name);
    const press = site.pages[site.url][name].press;
    if (action.kind === 'click' && press) press();
    return { ok: true };
  },
};
globalThis.chrome = {
  runtime: { id: 'test', getURL: (path) => path, onMessage: event(), getManifest: () => ({ version: '0' }), getPlatformInfo: async () => ({}) },
  storage: { local: nothing, session: nothing, sync: nothing, onChanged: event() },
  i18n: { getUILanguage: () => 'en' },
  tabs: {
    get: async (id) => ({ id, status: 'complete', url: site.url, active: true }),
    query: async () => [{ id: 1, url: site.url, windowId: 1, index: 0, active: true }],
    onCreated: event(),
  },
  windows: { getLastFocused: async () => ({ id: 1 }) },
  scripting: {
    executeScript: async ({ func, args = [] }) => (inPage[func.name] ? [{ frameId: 0, result: await inPage[func.name](...args) }] : []),
  },
};

let agent;
test.before(async () => {
  const outfile = fileURLToPath(new URL(`../.wxt/agent-batch-${randomUUID()}.mjs`, import.meta.url));
  const stubs = {
    '@/lib/models': `
      import { AIMessage } from '@langchain/core/messages';
      export const isLocalModel = () => false;
      export const getModelInstance = () => ({ invoke: async (messages) => new AIMessage(globalThis.__answer(messages)) });`,
    '@/lib/indexDB': 'export const db = { messages: { update: async () => {} } };',
    '@/lib/tokenUsageTracker': 'export const trackTokenUsage = async () => {};',
  };
  await build({
    entryPoints: [fileURLToPath(new URL('../src/services/background/browserAgentHandler.ts', import.meta.url))],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    packages: 'external',
    logLevel: 'silent',
    plugins: [
      {
        name: 'stubs',
        setup(b) {
          b.onResolve({ filter: /^@\/lib\// }, ({ path }) => (stubs[path] ? { path, namespace: 'stub' } : undefined));
          b.onLoad({ filter: /.*/, namespace: 'stub' }, ({ path }) => ({ contents: stubs[path], loader: 'js', resolveDir: process.cwd() }));
        },
      },
    ],
  });
  try {
    agent = await import(pathToFileURL(outfile).href);
  } finally {
    await unlink(outfile);
  }
});

// The run's steps, what was done on the site and what the model was told after each answer.
// `onCard(step, port)`: a card waits for the user.
const run = async (pages, answers, onCard = () => {}, options = {}) => {
  site = { url: Object.keys(pages)[0], pages, did: [], refs: new Map() };
  const told = [];
  let said = '';
  let last;
  globalThis.__answer = (messages) => {
    told.push(lastOf(messages).content);
    const answer = answers.shift();
    return typeof answer === 'string' ? answer : JSON.stringify({ thought: '', ...answer });
  };
  const asked = new Set();
  const port = {
    postMessage: ({ agent: shown, delta }) => {
      if (delta) said += delta;
      if (!shown) return;
      last = shown;
      const card = shown.steps.find((step) => step.status === 'awaiting');
      if (!card || asked.has(card.id)) return;
      asked.add(card.id);
      // The card's answer is listened for once it is shown.
      setTimeout(() => onCard(card, port), 20);
    },
  };
  await agent.runBrowserAgent({
    messageId: 'm',
    task: 'Test',
    history: [],
    lang: 'English',
    modelPreset: { modelName: 'gpt' },
    canSee: false,
    port,
    signal: new AbortController().signal,
    ...options,
  });
  return { steps: last.steps, outcome: last.outcome, did: site.did, told, said, cards: asked.size };
};
const go = (url) => () => {
  site.url = url;
};
const done = { action: 'finish', text: 'Done' };
const HOME = 'https://a.test/';
const NEXT = 'https://a.test/next';

test('A batch goes on to the next page by the names of what is there', async () => {
  const pages = { [HOME]: { Menu: { press: () => (pages[HOME].Settings = { press: go(NEXT) }) }, Name: {} }, [NEXT]: { Help: {}, Notifications: {} } };
  const { did, told, outcome } = await run(pages, [
    { action: 'click', ref: 1, then: [{ action: 'click', target: 'settings' }, { action: 'click', target: 'Notif' }] },
    done,
  ]);
  assert.deepEqual(did, ['Menu', 'Settings', 'Notifications']);
  assert.match(told[1], /Then 3 \(click "Notif"\): done\./);
  assert.equal(outcome, 'finished');
});

test('A number keeps its control while the batch brings up others, and is dropped on another page', async () => {
  // The menu's item comes before the field in the page, where it would take the field's number.
  const pages = {
    [HOME]: { Menu: { press: () => (pages[HOME] = { Menu: {}, Settings: {}, Name: {}, Next: { press: go(NEXT) } }) }, Name: {}, Next: { press: go(NEXT) } },
    [NEXT]: { One: {}, Two: {}, Three: {} },
  };
  const { did, told } = await run(pages, [
    {
      action: 'click',
      ref: 1,
      then: [{ action: 'click', target: 'Settings' }, { action: 'type', ref: 2, text: 'Kim' }, { action: 'click', ref: 3 }, { action: 'click', ref: 1 }],
    },
    done,
  ]);
  assert.deepEqual(did, ['Menu', 'Settings', 'Name: Kim', 'Next']);
  assert.match(told[1], /The other 1 actions in "then" were not done \(the page changed\)/);
});

test('A name that never shows, or that several have, ends the batch', async () => {
  const pages = { [HOME]: { Menu: {}, 'Edit name': {}, 'Edit photo': {} } };
  const { did, told } = await run(pages, [
    { action: 'click', ref: 1, then: [{ action: 'click', target: 'Edit' }] },
    { action: 'click', ref: 1, then: [{ action: 'click', target: 'Settings' }] },
    done,
  ]);
  assert.deepEqual(did, ['Menu', 'Menu']);
  assert.match(told[1], /2 controls have "Edit" in their name/);
  assert.match(told[2], /nothing named "Settings" showed/);
});

test('The user is asked in the middle of a batch, for the action that needs it, and it goes on', async () => {
  const pages = { [HOME]: { Name: {}, Send: { press: go(NEXT) } }, [NEXT]: { Receipt: {} } };
  const answers = () => [
    { action: 'type', ref: 1, text: 'Kim', then: [{ action: 'click', ref: 2, sensitive: true }, { action: 'click', target: 'Receipt' }] },
    done,
  ];
  const yes = await run(pages, answers(), (card) => agent.answerAgentApproval(card.id, true));
  assert.deepEqual(yes.did, ['Name: Kim', 'Send', 'Receipt']);
  assert.equal(yes.cards, 1);

  const no = await run(pages, answers(), (card) => agent.answerAgentApproval(card.id, false));
  assert.deepEqual(no.did, ['Name: Kim']);
  assert.deepEqual(no.steps.map((step) => step.status), ['done', 'denied']);
  assert.match(no.told[1], /Then 2 \(click \[2\]\): the user declined this action/);

  const free = await run(pages, answers(), undefined, { autoApprove: true });
  assert.deepEqual(free.did, ['Name: Kim', 'Send', 'Receipt']);
  assert.deepEqual(free.steps.map((step) => step.autoApproved === true), [false, true, false]);
});

test('A button found by its name asks like any other, and a switch is left for the model to see first', async () => {
  const pages = { [HOME]: { Menu: { press: go(NEXT) } }, [NEXT]: { 'Delete account': {}, News: { checked: true }, 'Card number': { tag: 'input', secret: true } } };
  const open = (then) => ({ action: 'click', ref: 1, then: [then] });
  const wrong = await run(pages, [open({ action: 'click', target: 'account' }), done], (card) => agent.answerAgentApproval(card.id, false));
  assert.deepEqual(wrong.did, ['Menu']);
  assert.equal(wrong.cards, 1);
  const flipped = await run(pages, [open({ action: 'click', target: 'News' }), done]);
  assert.deepEqual(flipped.did, ['Menu']);
  assert.match(flipped.told[1], /"News" is a switch or box/);
  const secret = await run(pages, [open({ action: 'type', target: 'Card', text: '4242' }), done]);
  assert.deepEqual(secret.did, ['Menu']);
  assert.match(secret.told[1], /it is a sensitive field/);
});

test('A batch stops at a site the user has not allowed, and when the user adds something', async () => {
  const elsewhere = 'https://b.test/';
  const pages = { [HOME]: { Partner: { press: go(elsewhere) }, Next: {} }, [elsewhere]: { Join: {} } };
  const away = await run(pages, [{ action: 'click', ref: 1, then: [{ action: 'click', target: 'Join' }] }, done]);
  assert.deepEqual(away.did, ['Partner']);
  assert.match(away.told[1], /the site needs the user’s leave/);

  // Typed while a card was open.
  const added = await run(
    pages,
    [{ action: 'click', ref: 2, sensitive: true, then: [{ action: 'click', ref: 1 }] }, done],
    (card, port) => {
      agent.steerAgent(port, 'Not the partner');
      agent.answerAgentApproval(card.id, true);
    }
  );
  assert.deepEqual(added.did, ['Next']);
  assert.match(added.told[1], /the user added something/);
  assert.match(added.told[1], /Not the partner/);
});

test('A final answer written out plainly is not written again', async () => {
  const pages = { [HOME]: { Menu: {} } };
  const { said, told, outcome } = await run(pages, ['The price is **$20**.', { action: 'finish' }]);
  assert.equal(said, 'The price is **$20**.');
  assert.match(told[1], /they get it as you wrote it/);
  assert.equal(outcome, 'finished');
  // Not once the model went on instead.
  const more = await run(pages, ['I will open the menu.', { action: 'click', ref: 1 }, { action: 'finish' }]);
  assert.equal(more.said, '');
});

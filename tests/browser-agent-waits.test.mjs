// How long the browser agent waits for a page (settle) and its frames (snapshotOf), with a page
// played by a script in Chrome's place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { unlink } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const event = () => ({ addListener() {}, removeListener() {}, hasListener: () => false });
const nothing = { get: async () => ({}), set: async () => {}, remove: async () => {}, onChanged: event() };

// `page(ms, name, target)`: what the function `name` answers in the page, `ms` after the start.
// `status(ms)`: the tab's.
let play;
const calls = [];
globalThis.chrome = {
  runtime: { id: 'test', getURL: (path) => path, onMessage: event(), getManifest: () => ({ version: '0' }) },
  storage: { local: nothing, session: nothing, sync: nothing, onChanged: event() },
  i18n: { getUILanguage: () => 'en' },
  tabs: { get: async (id) => ({ id, status: play.status(Date.now() - play.start) }) },
  scripting: {
    executeScript: async ({ func, target, injectImmediately }) => {
      calls.push({ name: func.name, target, injectImmediately });
      return play.page(Date.now() - play.start, func.name, target);
    },
  },
};

let agent;
test.before(async () => {
  const outfile = fileURLToPath(new URL(`../.wxt/agent-waits-${randomUUID()}.mjs`, import.meta.url));
  await build({
    entryPoints: [fileURLToPath(new URL('../src/services/background/browserAgentHandler.ts', import.meta.url))],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    packages: 'external',
    logLevel: 'silent',
    keepNames: false,
  });
  try {
    agent = await import(pathToFileURL(outfile).href);
  } finally {
    await unlink(outfile);
  }
});

const signal = new AbortController().signal;
const took = async (scene, run) => {
  play = { ...scene, start: Date.now() };
  calls.length = 0;
  await run();
  return Date.now() - play.start;
};
const answer = (activity) => [{ frameId: 0, result: { busy: false, newDocument: false, readable: true, ...activity } }];
const between = (ms, from, to) => assert.ok(ms >= from && ms < to, `took ${ms} ms, not ${from} to ${to}`);

// The old page until `commit`, then a new one, whose parsing ends at `parsed`.
const arrival = ({ commit, parsed }) => {
  let watched = false;
  let start = 0;
  return (ms) => {
    if (ms < commit) return answer({ changedAt: null, readable: false });
    const newDocument = !watched;
    if (!watched) start = Date.now();
    watched = true;
    return answer({ changedAt: start, newDocument, readable: ms >= parsed });
  };
};

test('A new page is read while its ads and images still load', async () => {
  const ms = await took(
    { status: () => 'loading', page: arrival({ commit: 300, parsed: 500 }) },
    () => agent.settle(1, 0, 'navigate', signal)
  );
  between(ms, 900, 1500);
});

test('A page that loads at once is given what it always was', async () => {
  const ms = await took(
    { status: (at) => (at < 300 ? 'loading' : 'complete'), page: arrival({ commit: 100, parsed: 200 }) },
    () => agent.settle(1, 0, 'navigate', signal)
  );
  between(ms, 580, 1000);
});

test('The page being left is not taken for the new one', async () => {
  // The server answers after 1.5 s; the old page is quiet and readable all along.
  const ms = await took(
    {
      status: () => 'loading',
      page: (at) => (at < 1500 ? answer({ changedAt: null }) : arrivalAt1500(at)),
    },
    () => agent.settle(1, 0, 'navigate', signal)
  );
  between(ms, 1900, 2500);
});
const arrivalAt1500 = arrival({ commit: 0, parsed: 0 });

test('What an action makes the tab load is waited for, unless the tab was loading before it', async () => {
  const scene = {
    status: (at) => (at < 1200 ? 'loading' : 'complete'),
    page: () => answer({ changedAt: play.start }),
  };
  between(await took(scene, () => agent.settle(1, 0, 'click', signal)), 1200, 1700);
  between(await took(scene, () => agent.settle(1, 0, 'click', signal, true)), 300, 600);
  // A link pressed on such a page: it is being left, and there is a new one to wait for.
  const leaving = { ...scene, page: () => answer({ changedAt: play.start, readable: false }) };
  between(await took(leaving, () => agent.settle(1, 0, 'click', signal, true)), 1200, 1700);
});

const snapshot = (text) => ({ url: 'https://a.test/', title: '', text, elements: [], scroll: { y: 0, height: 1, viewport: 1 } });

test('A frame that does not come holds up the reading for a second, and the page itself for longer', async () => {
  const scene = (slow, until) => ({
    status: () => 'complete',
    page: (at, name) => {
      if (name === 'stillComing') return [0, 7].map((frameId) => ({ frameId, result: frameId === slow && at < until }));
      if (name === 'snapshotPage') return [{ frameId: 0, result: snapshot('Page') }, { frameId: 7, result: snapshot('Frame') }];
      return [];
    },
  });
  let page;
  const read = async () => {
    page = await agent.snapshotOf(1);
  };
  between(await took(scene(7, 0), read), 0, 100);
  assert.equal(page.frames.length, 1);
  between(await took(scene(7, 400), read), 400, 700);
  between(await took(scene(7, Infinity), read), 1000, 1400);
  between(await took(scene(0, 1800), read), 1800, 2200);
  // Chrome itself would wait for each frame.
  assert.ok(calls.every((call) => !call.target.allFrames || call.injectImmediately));
});

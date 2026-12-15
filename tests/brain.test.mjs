import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRAIN_CLIENT_ID,
  BRAIN_PENDING_MS,
  BrainClient,
  brainAuthorizeUrl,
  brainCallbackCode,
  brainDayBefore,
  brainLinesText,
  challengeOf,
  newBrainPending,
} from '../src/lib/brain.ts';

const SERVER = 'https://api.shizue.test';
const LINES = [
  { kind: 'person', text: '민지는 디자인 팀의 팀장이다', said: '2026-12-01 10:00' },
  { kind: 'promise', text: '내가 금요일까지 견적을 보내기로 했다', said: '2026-12-02 15:30' },
];

// The app's server as the extension meets it: one connection, whose tokens it hands out and renews
// (the token a renewal was asked with is spent), and the brain it reads to a token that is good.
const server = ({ unread, lines = LINES } = {}) => {
  const state = { n: 0, access: null, refresh: null, calls: [], connected: false };
  const tokens = () => {
    state.n += 1;
    state.access = `sza_${state.n}`;
    state.refresh = `szr_${state.n}`;
    state.connected = true;
    return {
      access_token: state.access,
      refresh_token: state.refresh,
      token_type: 'Bearer',
      expires_in: 3600,
    };
  };
  const json = (status, body) => new Response(JSON.stringify(body), { status });
  state.fetch = async (url, init) => {
    const path = new URL(url).pathname;
    state.calls.push(path);
    if (path === '/oauth/token') {
      const form = new URLSearchParams(init.body);
      assert.equal(form.get('client_id'), BRAIN_CLIENT_ID);
      if (form.get('grant_type') === 'authorization_code') {
        const fine =
          form.get('code') === 'code_1' &&
          form.get('redirect_uri') === `${SERVER}/oauth/extension` &&
          (await challengeOf(form.get('code_verifier'))) === state.challenge;
        return fine ? json(200, tokens()) : json(400, { error: 'invalid_grant' });
      }
      await new Promise((resolve) => setTimeout(resolve, 5));
      return state.connected && form.get('refresh_token') === state.refresh
        ? json(200, tokens())
        : json(400, { error: 'invalid_grant' });
    }
    if (path === '/oauth/revoke') {
      if (new URLSearchParams(init.body).get('token') === state.refresh) state.connected = false;
      return json(200, {});
    }
    if (path === '/mcp') {
      if (!state.connected || init.headers.Authorization !== `Bearer ${state.access}`) {
        return new Response('', { status: 401 });
      }
      const asked = JSON.parse(init.body);
      assert.equal(asked.method, 'tools/call');
      assert.equal(asked.params.name, 'remembered');
      state.asked = asked.params.arguments;
      if (unread) {
        return json(200, {
          jsonrpc: '2.0',
          id: asked.id,
          result: {
            content: [{ type: 'text', text: 'words for an AI' }],
            structuredContent: { unread },
            isError: true,
          },
        });
      }
      const result = { remembered: lines, more: false };
      return json(200, {
        jsonrpc: '2.0',
        id: asked.id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(result) }],
          structuredContent: result,
          isError: false,
        },
      });
    }
    return new Response('', { status: 404 });
  };
  return state;
};

const vault = (tokens) => {
  const kept = { tokens };
  return { kept, get: async () => kept.tokens, set: async (next) => void (kept.tokens = next) };
};

const connected = async (at, now = () => 1000) => {
  const pending = newBrainPending(now());
  at.challenge = await challengeOf(pending.verifier);
  const store = vault();
  const client = new BrainClient(SERVER, store, at.fetch, now);
  await client.connect('code_1', pending);
  return { client, store };
};

test('the connect page is asked for as the extension, with a challenge only it can prove', async () => {
  const pending = newBrainPending(0);
  const url = new URL(await brainAuthorizeUrl(SERVER, pending));
  assert.equal(`${url.origin}${url.pathname}`, `${SERVER}/oauth/authorize`);
  assert.equal(url.searchParams.get('client_id'), 'shizue-extension');
  assert.equal(url.searchParams.get('redirect_uri'), `${SERVER}/oauth/extension`);
  assert.equal(url.searchParams.get('response_type'), 'code');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('code_challenge'), await challengeOf(pending.verifier));
  assert.equal(url.searchParams.get('state'), pending.state);
  // The verifier never leaves, and is long enough for the server (43 to 128 letters).
  assert.ok(!url.href.includes(pending.verifier));
  assert.ok(pending.verifier.length >= 43 && pending.verifier.length <= 128);
  assert.notEqual(newBrainPending(0).state, pending.state);
});

test("only the open sign-in takes a code, from the server's own page", () => {
  const pending = { state: 'st', verifier: 'v', startedAt: 1000 };
  const back = (query) => `${SERVER}/oauth/extension?${query}`;
  const iss = encodeURIComponent(SERVER);
  assert.equal(brainCallbackCode(back(`code=c1&state=st&iss=${iss}`), SERVER, pending, 2000), 'c1');
  // Another sign-in's state, another server's answer, no code, no sign-in open, or one whose time is up.
  assert.equal(
    brainCallbackCode(back(`code=c1&state=other&iss=${iss}`), SERVER, pending, 2000),
    null
  );
  assert.equal(
    brainCallbackCode(
      back('code=c1&state=st&iss=https%3A%2F%2Felsewhere.test'),
      SERVER,
      pending,
      2000
    ),
    null
  );
  assert.equal(brainCallbackCode(back('code=c1&state=st'), SERVER, pending, 2000), null);
  assert.equal(
    brainCallbackCode(back(`error=invalid_request&state=st&iss=${iss}`), SERVER, pending, 2000),
    null
  );
  assert.equal(
    brainCallbackCode(back(`code=c1&state=st&iss=${iss}`), SERVER, undefined, 2000),
    null
  );
  assert.equal(
    brainCallbackCode(
      back(`code=c1&state=st&iss=${iss}`),
      SERVER,
      pending,
      1000 + BRAIN_PENDING_MS + 1
    ),
    null
  );
  // A page elsewhere that looks the same.
  assert.equal(
    brainCallbackCode(
      `https://elsewhere.test/oauth/extension?code=c1&state=st&iss=${iss}`,
      SERVER,
      pending,
      2000
    ),
    null
  );
  assert.equal(
    brainCallbackCode(
      `${SERVER}/oauth/extension/x?code=c1&state=st&iss=${iss}`,
      SERVER,
      pending,
      2000
    ),
    null
  );
  assert.equal(brainCallbackCode('not an address', SERVER, pending, 2000), null);
});

test('once connected it reads the lines that were asked for', async () => {
  const at = server();
  const { client, store } = await connected(at);
  assert.deepEqual(store.kept.tokens, {
    accessToken: 'sza_1',
    refreshToken: 'szr_1',
    expiresAt: 1000 + 3600_000,
  });
  const read = await client.remembered({ query: '민지 견적', from: '2026-12-01' });
  assert.deepEqual(read, { lines: LINES, more: false });
  assert.deepEqual(at.asked, { query: '민지 견적', from: '2026-12-01' });
});

test("a code that is not this sign-in's connects nothing", async () => {
  const at = server();
  at.challenge = 'another';
  const store = vault();
  const client = new BrainClient(SERVER, store, at.fetch, () => 0);
  await assert.rejects(client.connect('code_1', newBrainPending(0)));
  assert.equal(store.kept.tokens, undefined);
  assert.deepEqual(await client.remembered({}), { failure: 'signedOut' });
});

test('a token near its end is renewed once, however many ask at the same time', async () => {
  const at = server();
  let now = 1000;
  const { client, store } = await connected(at, () => now);
  now += 3600_000 - 30_000;
  const reads = await Promise.all([
    client.remembered({}),
    client.remembered({}),
    client.remembered({}),
  ]);
  for (const read of reads) assert.deepEqual(read, { lines: LINES, more: false });
  assert.equal(at.calls.filter((path) => path === '/oauth/token').length, 2);
  assert.equal(store.kept.tokens.refreshToken, 'szr_2');
});

test('an access token the server no longer takes is renewed and asked with again', async () => {
  const at = server();
  const { client, store } = await connected(at);
  at.access = 'sza_gone';
  assert.deepEqual(await client.remembered({}), { lines: LINES, more: false });
  assert.equal(store.kept.tokens.accessToken, 'sza_2');
});

test('a connection ended from the app is forgotten here', async () => {
  const at = server();
  const { client, store } = await connected(at);
  at.connected = false;
  assert.deepEqual(await client.remembered({}), { failure: 'signedOut' });
  assert.equal(store.kept.tokens, undefined);
});

test('why nothing was read is told apart, and the connection stays', async () => {
  for (const [unread, failure] of [
    ['no_plan', 'noPlan'],
    ['not_yet', 'notYet'],
    ['something new', 'failed'],
  ]) {
    const at = server({ unread });
    const { client, store } = await connected(at);
    assert.deepEqual(await client.remembered({}), { failure });
    assert.ok(store.kept.tokens);
  }
  // A server that can't be reached is no reason to forget the connection.
  const at = server();
  const { store } = await connected(at);
  const offline = new BrainClient(
    SERVER,
    store,
    async () => {
      throw new TypeError('offline');
    },
    () => 1000
  );
  assert.deepEqual(await offline.remembered({}), { failure: 'failed' });
  assert.ok(store.kept.tokens);
});

test('disconnecting ends the connection on the server and forgets the tokens', async () => {
  const at = server();
  const { client, store } = await connected(at);
  await client.disconnect();
  assert.equal(at.connected, false);
  assert.equal(store.kept.tokens, undefined);
  assert.deepEqual(await client.remembered({}), { failure: 'signedOut' });
  // Also when the server can't be told.
  const other = vault({ accessToken: 'a', refreshToken: 'r', expiresAt: 0 });
  await new BrainClient(SERVER, other, async () => {
    throw new TypeError('offline');
  }).disconnect();
  assert.equal(other.kept.tokens, undefined);
});

test('the lines go to the model as one attachment that says what they are', () => {
  const text = brainLinesText(LINES, new Date(2026, 11, 15, 0, 30).getTime());
  assert.match(text, /^What the user's Shizue app remembers/);
  assert.match(text, /- \[Person\] 민지는 디자인 팀의 팀장이다 \(said 2026-12-01 10:00\)/);
  assert.match(text, /- \[Promise\] 내가 금요일까지 견적을 보내기로 했다/);
  // The day on the user's clock, which is the next day already where UTC is still the 14th.
  assert.match(text, /searched on 2026-12-15 \(Tuesday\) on the user's clock/);
});

test('a search that found nothing still tells the model it was made', () => {
  const text = brainLinesText([], new Date(2026, 11, 15, 12).getTime());
  assert.match(text, /^What the user's Shizue app remembers/);
  assert.match(text, /searched on 2026-12-15 \(Tuesday\)/);
  assert.match(text, /\nNo line was found for this question\.$/);
});

test("looking back counts days on the user's clock", () => {
  const noon = new Date(2026, 11, 14, 12).getTime();
  assert.equal(brainDayBefore(noon, 14), '2026-11-30');
  assert.equal(brainDayBefore(noon, 1), '2026-12-13');
});

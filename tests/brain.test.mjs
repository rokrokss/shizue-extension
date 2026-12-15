import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRAIN_CLIENT_ID,
  BRAIN_PENDING_MS,
  BrainClient,
  brainAuthorizeUrl,
  brainCallbackCode,
  brainDayBefore,
  brainFoundCount,
  brainTalkText,
  brainText,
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
// `more` is what its other tools answer, by name; a tool it does not name is one the server does not
// have (a server from before it), and `old_app` is what a copy from an app before the calendar gets.
const server = ({ unread, lines = LINES, more = {} } = {}) => {
  const state = { n: 0, access: null, refresh: null, calls: [], connected: false, tools: [] };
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
      const { name } = asked.params;
      state.tools.push([name, asked.params.arguments]);
      if (name !== 'remembered') {
        if (!(name in more)) {
          return json(200, {
            jsonrpc: '2.0',
            id: asked.id,
            error: { code: -32602, message: 'no such tool' },
          });
        }
        const answer =
          typeof more[name] === 'function' ? more[name](asked.params.arguments) : more[name];
        return json(200, {
          jsonrpc: '2.0',
          id: asked.id,
          result: {
            content: [{ type: 'text', text: 'words for an AI' }],
            structuredContent: answer,
            isError: 'unread' in answer,
          },
        });
      }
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
  const url = new URL(await brainAuthorizeUrl(SERVER, pending, 'page_1'));
  assert.equal(url.searchParams.get('page'), 'page_1');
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

// What the app's server answers its other tools with, as it writes them.
const MORE = {
  schedule: {
    from: '2026-12-15',
    to: '2026-12-28',
    events: [
      { text: '치과 예약', calendar: 'shizue', start: '2026-12-16 09:00 +09:00' },
      {
        text: '팀 점심',
        calendar: 'other',
        start: '2026-12-15 12:00 +09:00',
        end: '2026-12-15 13:00 +09:00',
      },
      { text: '휴가', calendar: 'shizue', start: '2026-12-20 00:00 +09:00', all_day: true },
    ],
    tasks: [{ text: '견적서 검토하기', priority: 2, due: '2026-12-18 18:00 +09:00' }],
    done: [{ text: '회의실 예약', done: '2026-12-15 09:10 +09:00' }],
    more: false,
  },
  notes: {
    notes: [
      {
        id: '2026-12-14~r1~0',
        start: '2026-12-14 10:00 +09:00',
        end: '2026-12-14 10:30 +09:00',
        title: '견적 회의',
        summary: '민지가 금요일까지 견적서를 보내기로 했다.',
        added: ['예산은 300만 원'],
        memo: '민지에게 다시 묻기',
      },
    ],
    more: false,
  },
  said: {
    said: [
      {
        at: '2026-12-14 10:01 +09:00',
        who: '민지',
        text: '견적서는 금요일까지 보낼게요',
        note: '2026-12-14~r1~0',
      },
    ],
    more: false,
  },
  briefings: {
    briefings: [
      {
        title: '치과 가는 길',
        for: '치과 예약',
        made: '2026-12-13 20:00 +09:00',
        text: '9시 예약.\n지하철 2호선으로 25분.',
      },
    ],
    more: false,
  },
  mood: { moods: [{ at: '2026-12-14 08:00 +09:00', level: 2, text: '잠을 못 잤다' }] },
};

test('a question reads every kind the app holds, by its words and its days', async () => {
  const at = server({ more: MORE });
  const now = () => new Date(2026, 11, 15, 12).getTime();
  const { client } = await connected(at, now);
  const found = await client.found(['민지', '견적'], 7);
  assert.deepEqual(found.lines, LINES);
  assert.deepEqual(
    found.schedule.events.map((event) => [event.text, event.calendar, event.allDay]),
    [
      ['치과 예약', 'shizue', false],
      ['팀 점심', 'other', false],
      ['휴가', 'shizue', true],
    ]
  );
  assert.deepEqual(found.schedule.tasks, [
    { text: '견적서 검토하기', day: undefined, due: '2026-12-18 18:00 +09:00', someday: false, priority: 2 },
  ]);
  // The note the words found is also among the latest ones, and is listed once.
  assert.deepEqual(
    found.notes.map((note) => note.title),
    ['견적 회의']
  );
  assert.equal(found.said[0].who, '민지');
  assert.equal(found.briefings[0].title, '치과 가는 길');
  assert.deepEqual(found.moods, [{ at: '2026-12-14 08:00 +09:00', level: 2, text: '잠을 못 잤다' }]);
  assert.equal(brainFoundCount(found), 2 + 5 + 1 + 1 + 1 + 1);
  // What each tool was asked: the words, from the day the question looks back to; the calendar from
  // that day to two weeks ahead.
  const asked = Object.fromEntries(at.tools.filter(([name]) => name !== 'notes'));
  assert.deepEqual(asked.remembered, { query: '민지 견적', from: '2026-12-08' });
  assert.deepEqual(asked.schedule, { from: '2026-12-08', to: '2026-12-28' });
  assert.deepEqual(asked.said, { query: '민지 견적', from: '2026-12-08', limit: 20 });
  assert.deepEqual(asked.briefings, { query: '민지 견적', limit: 3 });
  assert.deepEqual(asked.mood, { from: '2026-12-08' });
  assert.deepEqual(
    at.tools.filter(([name]) => name === 'notes').map(([, ask]) => ask),
    [
      { query: '민지 견적', from: '2026-12-08', limit: 5 },
      { from: '2026-12-08', limit: 10 },
    ]
  );

  // A question that names no time looks at the calendar from today.
  at.tools.length = 0;
  await client.found(['일정'], 0);
  const today = Object.fromEntries(at.tools);
  assert.deepEqual(today.schedule, { from: '2026-12-15', to: '2026-12-28' });
  assert.deepEqual(today.remembered, { query: '일정' });
});

test('a server or an app from before the other kinds still gives the lines', async () => {
  // The server has only `remembered`: the lines are read and no other kind is.
  const old = await connected(server());
  assert.deepEqual(await old.client.found(['민지'], 0), { lines: LINES, more: false });
  // The app handed over no calendar: the notes are read, the calendar is not.
  const at = server({ more: { ...MORE, schedule: { unread: 'old_app' } } });
  const found = await (await connected(at)).client.found(['민지'], 0);
  assert.equal(found.schedule, undefined);
  assert.equal(found.notes.length, 1);
  // And when the lines are not read, nothing else is asked for.
  const none = server({ unread: 'not_yet', more: MORE });
  assert.deepEqual(await (await connected(none)).client.found(['민지'], 0), { failure: 'notYet' });
  assert.deepEqual(
    none.tools.map(([name]) => name),
    ['remembered']
  );
});

test('what was read goes to the model as one attachment that says what each part is', async () => {
  const at = server({ more: MORE });
  const now = new Date(2026, 11, 15, 0, 30).getTime();
  const found = await (await connected(at, () => now)).client.found(['민지'], 0);
  const text = brainText(found, now);
  assert.match(text, /^What the user's Shizue app holds for this question/);
  // The day on the user's clock, which is the next day already where UTC is still the 14th.
  assert.match(text, /read on 2026-12-15 \(Tuesday\) on the user's clock/);
  assert.match(text, /- \[Person\] 민지는 디자인 팀의 팀장이다 \(said 2026-12-01 10:00\)/);
  assert.match(text, /## Calendar, 2026-12-15 to 2026-12-28\n- 2026-12-16 09:00 치과 예약\n/);
  assert.match(text, /- 2026-12-15 12:00–13:00 팀 점심 \(from another calendar\)/);
  assert.match(text, /- 2026-12-20 all day 휴가/);
  assert.match(text, /## Tasks not done\n- 견적서 검토하기 \(due 2026-12-18 18:00, priority 2\)/);
  assert.match(text, /## Tasks done in these days\n- 회의실 예약 \(done 2026-12-15 09:10\)/);
  assert.match(
    text,
    /- 2026-12-14 10:00–10:30 "견적 회의": 민지가 금요일까지 견적서를 보내기로 했다\.\n {2}- The user added: 예산은 300만 원\n {2}- The user's memo: 민지에게 다시 묻기/
  );
  assert.match(text, /- 2026-12-14 10:01 민지: 견적서는 금요일까지 보낼게요/);
  assert.match(text, /- "치과 가는 길" \(for: 치과 예약, made 2026-12-13 20:00\)\n {2}9시 예약\.\n {2}지하철/);
  assert.match(text, /- 2026-12-14 08:00: 2\/5 — 잠을 못 잤다$/);
});

test('nothing found and not read are told apart for the model', () => {
  const now = new Date(2026, 11, 15, 12).getTime();
  const none = brainText(
    {
      lines: [],
      more: false,
      schedule: { from: '2026-12-15', to: '2026-12-28', events: [], tasks: [], done: [] },
      notes: [],
      said: [],
      briefings: [],
      moods: [],
    },
    now
  );
  assert.match(none, /\nNo line was found for this question\.\n/);
  assert.match(none, /\nNothing is on the calendar in these days\.\n/);
  assert.match(none, /\nNo task is waiting\.\n/);
  assert.match(none, /\nNo note was found for this question\.\n/);
  assert.match(none, /\nNo sentence was found for this question\.$/);
  assert.equal(brainFoundCount({ lines: [], more: false }), 0);
  // From an older app or server only the lines come: the rest says it was not read.
  const old = brainText({ lines: LINES, more: false }, now);
  assert.match(old, /## Calendar and tasks\nThey could not be read this time\./);
  assert.match(old, /## Notes of recorded conversations\nThey could not be read this time\./);
  assert.match(old, /words\nThey could not be read this time\.$/);
});

// A conversation of 5 lines that the server gives 2 lines at a time, as it does a long one.
const TALK = ['10:00 나: 견적서 얘기부터 하죠', '10:01 민지: 금요일까지 보낼게요', '10:02 나: 예산은요', '10:03 민지: 300만 원이요', '10:04 나: 좋아요'];
const transcript = ({ note, after = 0 }) =>
  note === '2026-12-14~r1~0'
    ? {
        note,
        began: '2026-12-14 10:00 +09:00',
        lines: TALK.length,
        after,
        text: TALK.slice(after, after + 2)
          .map((line) => `${line}\n`)
          .join(''),
        next: after + 2 < TALK.length ? after + 2 : null,
      }
    : { unread: 'asked' };

test('a whole conversation is read piece by piece to its end', async () => {
  const at = server({ more: { transcript } });
  const { client } = await connected(at);
  const talk = await client.conversation('2026-12-14~r1~0', 100_000);
  assert.deepEqual(talk, {
    began: '2026-12-14 10:00 +09:00',
    text: TALK.map((line) => `${line}\n`).join(''),
    cut: false,
  });
  assert.deepEqual(
    at.tools.filter(([name]) => name === 'transcript').map(([, asked]) => asked),
    [
      { note: '2026-12-14~r1~0' },
      { note: '2026-12-14~r1~0', after: 2 },
      { note: '2026-12-14~r1~0', after: 4 },
    ]
  );
  const text = brainTalkText('견적 회의', talk);
  assert.match(text, /^A conversation the user's Shizue app recorded and wrote down, "견적 회의", which began 2026-12-14 10:00\./);
  assert.ok(!text.includes('the rest was not read'));
  assert.ok(text.endsWith('10:04 나: 좋아요'));
});

test('a conversation longer than a message carries is cut, and says so', async () => {
  const at = server({ more: { transcript } });
  const { client } = await connected(at);
  const talk = await client.conversation('2026-12-14~r1~0', 30);
  assert.equal(talk.cut, true);
  assert.equal(at.tools.filter(([name]) => name === 'transcript').length, 1);
  assert.match(brainTalkText('', talk), /It is longer than this: the rest was not read\./);
});

test('a conversation the app does not hold, or an ended connection, reads nothing', async () => {
  const at = server({ more: { transcript } });
  const { client } = await connected(at);
  assert.deepEqual(await client.conversation('2026-12-01~r9~0', 100_000), { failure: 'failed' });
  at.connected = false;
  assert.deepEqual(await client.conversation('2026-12-14~r1~0', 100_000), {
    failure: 'signedOut',
  });
});

test("looking back counts days on the user's clock", () => {
  const noon = new Date(2026, 11, 14, 12).getTime();
  assert.equal(brainDayBefore(noon, 14), '2026-11-30');
  assert.equal(brainDayBefore(noon, 1), '2026-12-13');
});

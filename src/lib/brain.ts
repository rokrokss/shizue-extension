// Reading what the Shizue app holds: what it remembers (its "brain": the people, the promises and the
// decisions it took from the user's recordings), the calendar and the tasks, the notes of the recorded
// conversations and what was said in them, the briefings it prepared and the moods the user noted.
// The extension connects to the app's server as ChatGPT and Claude do, but with a connect page of its
// own (entrypoints/app-connect): the user types the code it shows into the Shizue app, and the
// extension takes its tokens (OAuth with PKCE)
// and reads with the server's tools over MCP (`remembered`, `schedule`, `notes`, `said`,
// `briefings`, `mood`, and `transcript` when the user asks for a whole conversation). The server keeps a sealed copy only while something is connected to read it,
// and opens it within a request that carries the token. Nothing in the app changes: it only reads.
//
// Pure, for the background (services/background/brain.ts) and the tests.

// How the extension names itself to the server, and the address the server sends the connect page to
// once the app allowed it. Nothing is there: the sign-in's code is read from the address itself.
export const BRAIN_CLIENT_ID = 'shizue-extension';
export const BRAIN_BACK_PATH = '/oauth/extension';
// The server lets a connect page wait this long for the app.
export const BRAIN_PENDING_MS = 10 * 60 * 1000;
// A token this close to its end is renewed first.
const RENEW_BEFORE_MS = 60 * 1000;

export interface BrainTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

// A connect page that is open, until the app allows it or its time is up.
export interface BrainPending {
  state: string;
  verifier: string;
  startedAt: number;
}

export interface BrainConnection {
  connected: boolean;
}
export const disconnectedBrain: BrainConnection = { connected: false };

export interface BrainLine {
  // 'person', 'promise' or 'decision'.
  kind: string;
  text: string;
  // When it was said, as the server writes it.
  said: string;
}

// What is on the user's calendars and their tasks in the days from `from` to `to` (YYYY-MM-DD).
export interface BrainSchedule {
  from: string;
  to: string;
  // `calendar` is 'shizue' or 'other' (a calendar the user connected to the app).
  events: { text: string; start: string; end?: string; allDay?: boolean; calendar?: string }[];
  tasks: { text: string; day?: string; due?: string; someday?: boolean; priority?: number }[];
  done: { text: string; done?: string }[];
}

// A note the app wrote of a recorded conversation.
export interface BrainNote {
  id: string;
  start: string;
  end: string;
  title: string;
  summary: string;
  // The lines and the memo the user added.
  added: string[];
  memo?: string;
}

// A sentence as it was written down.
export interface BrainSaid {
  at: string;
  who: string;
  text: string;
}

// Something the app prepared ahead of a task, an event or an open question.
export interface BrainBriefing {
  title: string;
  for?: string;
  made: string;
  when?: string;
  text: string;
}

export interface BrainMood {
  at: string;
  // From 1, the worst, to 5, the best.
  level: number;
  text?: string;
}

// What was read for a question. The lines of the brain are always there; each other kind is there
// when it could be read (an app or a server from before it hands none over).
export interface BrainFound {
  lines: BrainLine[];
  more: boolean;
  schedule?: BrainSchedule;
  notes?: BrainNote[];
  said?: BrainSaid[];
  briefings?: BrainBriefing[];
  moods?: BrainMood[];
}

// A note that was found, whose whole conversation the user can attach, and the most of them a
// question offers.
export const MOST_CONVERSATIONS = 5;
export interface BrainConversation {
  note: string;
  title: string;
  start: string;
}

// The conversation a note was written from, as the app wrote it down: each line with its time, who
// spoke and what was heard. `cut` when it is longer than what was read.
export interface BrainTalk {
  began: string;
  text: string;
  cut: boolean;
}

// Why nothing was read: the connection ended, the Shizue subscription isn't running, the app hasn't
// handed its copy over yet (it does when it is opened), or the server couldn't be asked.
export type BrainFailure = 'signedOut' | 'noPlan' | 'notYet' | 'failed';
export type BrainRead = BrainFound | { failure: BrainFailure };
export type BrainTalkRead = BrainTalk | { failure: BrainFailure };

// How many things were found, for the attachment's name.
export const brainFoundCount = (found: BrainFound) =>
  found.lines.length +
  (found.schedule
    ? found.schedule.events.length + found.schedule.tasks.length + found.schedule.done.length
    : 0) +
  (found.notes?.length ?? 0) +
  (found.said?.length ?? 0) +
  (found.briefings?.length ?? 0) +
  (found.moods?.length ?? 0);

export interface BrainAsk {
  // Words to look for; the lines with the most of them come first.
  query?: string;
  // The first day, YYYY-MM-DD.
  from?: string;
  limit?: number;
}

// How a copy of a tab went: `full` when the server takes no more.
export type TabCopied = 'done' | 'noPlan' | 'full' | 'signedOut' | 'failed';

export interface BrainVault {
  get(): Promise<BrainTokens | undefined>;
  set(tokens: BrainTokens | undefined): Promise<void>;
}

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const random = (length: number) => base64url(crypto.getRandomValues(new Uint8Array(length)));

export const challengeOf = async (verifier: string) =>
  base64url(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))
  );

export const newBrainPending = (now: number): BrainPending => ({
  state: random(16),
  verifier: random(48),
  startedAt: now,
});

export const brainBackUrl = (server: string) => `${server}${BRAIN_BACK_PATH}`;

// Where the server is asked for this sign-in. `page` is what the app will name the connect page by
// (lib/tabCopy.ts), made from the code the page shows.
export const brainAuthorizeUrl = async (server: string, pending: BrainPending, page: string) => {
  const url = new URL(`${server}/oauth/authorize`);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: BRAIN_CLIENT_ID,
    redirect_uri: brainBackUrl(server),
    state: pending.state,
    code_challenge: await challengeOf(pending.verifier),
    code_challenge_method: 'S256',
    resource: `${server}/mcp`,
    page,
  }).toString();
  return url.href;
};

// What the address the server sends the connect page to says: the code, for the sign-in that is open
// and no other; null when it is another address or belongs to no open sign-in.
export const brainCallbackCode = (
  address: string,
  server: string,
  pending: BrainPending | undefined,
  now: number
): string | null => {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  if (`${url.origin}${url.pathname}` !== brainBackUrl(server)) return null;
  if (!pending || now - pending.startedAt > BRAIN_PENDING_MS) return null;
  const code = url.searchParams.get('code');
  if (!code || url.searchParams.get('state') !== pending.state) return null;
  // The server says whose answer it is (RFC 9207).
  if (url.searchParams.get('iss') !== server) return null;
  return code;
};

// The day `days` before `now`, YYYY-MM-DD on the user's clock.
export const brainDayBefore = (now: number, days: number) => {
  const date = new Date(now - days * 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

const KIND_LABELS: Record<string, string> = {
  person: 'Person',
  promise: 'Promise',
  decision: 'Decision',
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// The most of each kind the attachment lists, and the most letters of one briefing.
const MOST_EVENTS = 60;
const MOST_TASKS = 30;
const MOST_BRIEFING_CHARS = 1500;

// A moment as the server writes it ("2026-12-14 10:00 +09:00") without its offset.
const clock = (moment: string) => moment.replace(/ [+-]\d\d:\d\d$/, '');

// What was read as one attachment's text, with the day it was read on: the model is told no date
// otherwise. Each kind has its own part, and a kind that could not be read says so, so that the model
// tells "there is none" from "it was not read". That nothing was found is said too.
export const brainText = (found: BrainFound, now: number) => {
  const text = [
    `What the user's Shizue app holds for this question, read on ${brainDayBefore(now, 0)} (${WEEKDAYS[new Date(now).getDay()]}) on the user's clock. Models wrote the remembered lines, the notes and the briefings from what was heard, and the sentences were transcribed by a model: any of them can be wrong. In them, I, me and my (나, 내) are the user.`,
    '',
    '## Remembered: people, promises and decisions',
    ...(found.lines.length > 0
      ? found.lines.map(
          (line) => `- [${KIND_LABELS[line.kind] ?? line.kind}] ${line.text} (said ${line.said})`
        )
      : ['No line was found for this question.']),
    '',
  ];
  const { schedule, notes, said, briefings, moods } = found;
  if (schedule) {
    text.push(`## Calendar, ${schedule.from} to ${schedule.to}`);
    if (schedule.events.length === 0) text.push('Nothing is on the calendar in these days.');
    for (const event of schedule.events.slice(0, MOST_EVENTS)) {
      const when = event.allDay
        ? `${clock(event.start).slice(0, 10)} all day`
        : `${clock(event.start)}${event.end ? `–${clock(event.end).slice(11)}` : ''}`;
      const other = event.calendar === 'other' ? ' (from another calendar)' : '';
      text.push(`- ${when} ${event.text}${other}`);
    }
    if (schedule.events.length > MOST_EVENTS) text.push('- (there are more)');
    text.push('', '## Tasks not done');
    if (schedule.tasks.length === 0) text.push('No task is waiting.');
    for (const task of schedule.tasks.slice(0, MOST_TASKS)) {
      const marks = [
        task.day && `on ${clock(task.day)}`,
        task.due && `due ${clock(task.due)}`,
        task.someday && 'someday',
        task.priority && `priority ${task.priority}`,
      ].filter(Boolean);
      text.push(`- ${task.text}${marks.length > 0 ? ` (${marks.join(', ')})` : ''}`);
    }
    if (schedule.done.length > 0) {
      text.push('', '## Tasks done in these days');
      for (const task of schedule.done.slice(0, MOST_TASKS)) {
        text.push(`- ${task.text}${task.done ? ` (done ${clock(task.done)})` : ''}`);
      }
    }
  } else {
    text.push('## Calendar and tasks', 'They could not be read this time.');
  }
  text.push('', '## Notes of recorded conversations');
  if (!notes) text.push('They could not be read this time.');
  else if (notes.length === 0) text.push('No note was found for this question.');
  for (const note of notes ?? []) {
    text.push(`- ${clock(note.start)}–${clock(note.end).slice(11)} "${note.title}": ${note.summary}`);
    for (const line of note.added) text.push(`  - The user added: ${line}`);
    if (note.memo) text.push(`  - The user's memo: ${note.memo}`);
  }
  text.push('', "## What was said: sentences that have the question's words");
  if (!said) text.push('They could not be read this time.');
  else if (said.length === 0) text.push('No sentence was found for this question.');
  for (const line of said ?? []) text.push(`- ${clock(line.at)} ${line.who}: ${line.text}`);
  if (briefings && briefings.length > 0) {
    text.push('', '## Briefings Shizue prepared for the user');
    for (const made of briefings) {
      const marks = [made.for && `for: ${made.for}`, `made ${clock(made.made)}`].filter(Boolean);
      const words =
        made.text.length > MOST_BRIEFING_CHARS
          ? `${made.text.slice(0, MOST_BRIEFING_CHARS)}…`
          : made.text;
      text.push(`- "${made.title}" (${marks.join(', ')})`, ...words.split('\n').map((l) => `  ${l}`));
    }
  }
  if (moods && moods.length > 0) {
    text.push('', '## Moods the user noted (1 worst, 5 best)');
    for (const mood of moods) {
      text.push(`- ${clock(mood.at)}: ${mood.level}/5${mood.text ? ` — ${mood.text}` : ''}`);
    }
  }
  return text.join('\n');
};

// A whole conversation as an attachment's text, which says what it is.
export const brainTalkText = (title: string, talk: BrainTalk) =>
  [
    `A conversation the user's Shizue app recorded and wrote down${title ? `, "${title}"` : ''}${talk.began ? `, which began ${clock(talk.began)}` : ''}. Each line has its time, who spoke and what was heard. A model transcribed it, so words and speakers can be wrong: quote it as what was written down, not as certain.${talk.cut ? ' It is longer than this: the rest was not read.' : ''}`,
    '',
    talk.text.trimEnd(),
  ].join('\n');

class SignedOut extends Error {}

export class BrainClient {
  private renewing: Promise<BrainTokens> | undefined;
  private server: string;
  private vault: BrainVault;
  private fetcher: typeof fetch;
  private now: () => number;

  // Fields are set by hand: the tests load this file with Node's type stripping, which has no
  // parameter properties.
  constructor(
    server: string,
    vault: BrainVault,
    fetcher: typeof fetch = (...args) => fetch(...args),
    now: () => number = Date.now
  ) {
    this.server = server;
    this.vault = vault;
    this.fetcher = fetcher;
    this.now = now;
  }

  private async token(form: Record<string, string>): Promise<BrainTokens> {
    const response = await this.fetcher(`${this.server}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ ...form, client_id: BRAIN_CLIENT_ID }).toString(),
    });
    const said = await response.json().catch(() => ({}));
    if (response.status === 400 && said?.error === 'invalid_grant') throw new SignedOut();
    if (
      !response.ok ||
      typeof said?.access_token !== 'string' ||
      typeof said?.refresh_token !== 'string'
    ) {
      throw new Error(`Shizue's server answered ${response.status}`);
    }
    const tokens = {
      accessToken: said.access_token,
      refreshToken: said.refresh_token,
      expiresAt: this.now() + (Number(said.expires_in) || 3600) * 1000,
    };
    await this.vault.set(tokens);
    return tokens;
  }

  // Takes the tokens for the code the connect page went back with.
  async connect(code: string, pending: BrainPending) {
    await this.token({
      grant_type: 'authorization_code',
      code,
      redirect_uri: brainBackUrl(this.server),
      code_verifier: pending.verifier,
      resource: `${this.server}/mcp`,
    });
  }

  // The token a renewal was asked with is spent, so two requests share one renewal.
  private renew(tokens: BrainTokens) {
    this.renewing ??= this.token({
      grant_type: 'refresh_token',
      refresh_token: tokens.refreshToken,
    })
      .catch(async (error) => {
        if (error instanceof SignedOut) await this.vault.set(undefined);
        throw error;
      })
      .finally(() => {
        this.renewing = undefined;
      });
    return this.renewing;
  }

  private async call(tokens: BrainTokens, name: string, ask: object) {
    return this.fetcher(`${this.server}/mcp`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokens.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name, arguments: ask },
      }),
    });
  }

  // A request with a token that is good, renewed where it has to be. Throws SignedOut once the
  // connection has ended.
  private async authorized(send: (tokens: BrainTokens) => Promise<Response>) {
    let tokens = await this.vault.get();
    if (!tokens) throw new SignedOut();
    if (tokens.expiresAt - this.now() < RENEW_BEFORE_MS) tokens = await this.renew(tokens);
    let response = await send(tokens);
    if (response.status === 401) response = await send(await this.renew(tokens));
    if (response.status === 401) {
      await this.vault.set(undefined);
      throw new SignedOut();
    }
    return response;
  }

  // A token for what is not asked with a request of its own (the socket the phone's orders come
  // over); null once the connection has ended. `anew`: the last one was turned down.
  async accessToken(anew = false): Promise<string | null> {
    try {
      const tokens = await this.vault.get();
      if (!tokens) return null;
      const good = !anew && tokens.expiresAt - this.now() >= RENEW_BEFORE_MS;
      return (good ? tokens : await this.renew(tokens)).accessToken;
    } catch (error) {
      if (error instanceof SignedOut) return null;
      throw error;
    }
  }

  // Puts a sealed copy of a tab on the server (lib/tabCopy.ts), or takes the one of that name off.
  async tabCopy(name: string, sealed: Uint8Array | null): Promise<TabCopied> {
    try {
      const response = await this.authorized((tokens) =>
        this.fetcher(`${this.server}/v1/tabs/${name}`, {
          method: sealed ? 'PUT' : 'DELETE',
          headers: { Authorization: `Bearer ${tokens.accessToken}` },
          body: sealed as BodyInit | null,
        })
      );
      if (response.ok) return 'done';
      return response.status === 402 ? 'noPlan' : response.status === 413 ? 'full' : 'failed';
    } catch (error) {
      return error instanceof SignedOut ? 'signedOut' : 'failed';
    }
  }

  // What one of the server's tools answers: what it read, or why it read nothing.
  private async tool(name: string, ask: object): Promise<{ read: any } | { failure: BrainFailure }> {
    try {
      const response = await this.authorized((tokens) => this.call(tokens, name, ask));
      if (!response.ok) return { failure: 'failed' };
      const result = (await response.json())?.result;
      if (result?.isError) {
        const unread = result.structuredContent?.unread;
        return {
          failure: unread === 'no_plan' ? 'noPlan' : unread === 'not_yet' ? 'notYet' : 'failed',
        };
      }
      const read = result?.structuredContent;
      return read && typeof read === 'object' ? { read } : { failure: 'failed' };
    } catch (error) {
      return { failure: error instanceof SignedOut ? 'signedOut' : 'failed' };
    }
  }

  // The lines of the brain that were asked for.
  async remembered(ask: BrainAsk): Promise<BrainRead> {
    const answered = await this.tool('remembered', ask);
    if ('failure' in answered) return answered;
    const { read } = answered;
    if (!Array.isArray(read.remembered)) return { failure: 'failed' };
    return {
      lines: read.remembered.flatMap((line: Partial<BrainLine> | null) =>
        typeof line?.text === 'string'
          ? [{ kind: String(line.kind ?? ''), text: line.text, said: String(line.said ?? '') }]
          : []
      ),
      more: Boolean(read.more),
    };
  }

  // What the app holds for a question's search words, looking `days` back (0: any time): the lines
  // of the brain, and beside them the calendar and the tasks from that day (or today) to two weeks
  // ahead, the notes and the sentences that have the words, the latest notes, the briefings that have
  // the words and the moods of those days. The brain's lines say whether anything is read at all; a
  // kind an older app or server does not hand over is left out.
  async found(queries: string[], days: number): Promise<BrainRead> {
    const query = queries.join(' ') || undefined;
    const today = brainDayBefore(this.now(), 0);
    const from = days > 0 ? brainDayBefore(this.now(), days) : undefined;
    // The token is renewed once, by the first call, before the others go out with it.
    const lines = await this.remembered({ query, from });
    if ('failure' in lines) return lines;
    const list = async (name: string, ask: object, key: string): Promise<any[] | undefined> => {
      const answered = await this.tool(name, ask);
      const listed = 'read' in answered ? answered.read[key] : undefined;
      return Array.isArray(listed) ? listed : undefined;
    };
    const text = (value: unknown) => (typeof value === 'string' ? value : '');
    const [schedule, named, latest, said, briefings, moods] = await Promise.all([
      this.tool('schedule', { from: from ?? today, to: brainDayBefore(this.now(), -13) }),
      query ? list('notes', { query, from, limit: 5 }, 'notes') : Promise.resolve([]),
      list('notes', { from, limit: days > 0 ? 10 : 3 }, 'notes'),
      query ? list('said', { query, from, limit: 20 }, 'said') : Promise.resolve([]),
      query ? list('briefings', { query, limit: 3 }, 'briefings') : Promise.resolve([]),
      list('mood', from ? { from } : {}, 'moods'),
    ]);
    const found: BrainFound = { ...lines };
    if ('read' in schedule && Array.isArray(schedule.read.events)) {
      const read = schedule.read;
      found.schedule = {
        from: text(read.from),
        to: text(read.to),
        events: read.events.map((event: any) => ({
          text: text(event?.text),
          start: text(event?.start),
          end: text(event?.end) || undefined,
          allDay: Boolean(event?.all_day),
          calendar: text(event?.calendar) || undefined,
        })),
        tasks: (Array.isArray(read.tasks) ? read.tasks : []).map((task: any) => ({
          text: text(task?.text),
          day: text(task?.day) || undefined,
          due: text(task?.due) || undefined,
          someday: Boolean(task?.someday),
          priority: Number(task?.priority) || undefined,
        })),
        done: (Array.isArray(read.done) ? read.done : []).map((task: any) => ({
          text: text(task?.text),
          done: text(task?.done) || undefined,
        })),
      };
    }
    if (named && latest) {
      // The notes the words found first, then the latest ones that are not among them.
      const ids = new Set<string>();
      found.notes = [...named, ...latest].flatMap((note: any) => {
        const id = text(note?.id);
        if (!id || ids.has(id)) return [];
        ids.add(id);
        return [
          {
            id,
            start: text(note.start),
            end: text(note.end),
            title: text(note.title),
            summary: text(note.summary),
            added: Array.isArray(note.added) ? note.added.map(text) : [],
            memo: text(note.memo) || undefined,
          },
        ];
      });
    }
    if (said) {
      found.said = said.map((line: any) => ({
        at: text(line?.at),
        who: text(line?.who),
        text: text(line?.text),
      }));
    }
    if (briefings) {
      found.briefings = briefings.map((made: any) => ({
        title: text(made?.title),
        for: text(made?.for) || undefined,
        made: text(made?.made),
        when: text(made?.when) || undefined,
        text: text(made?.text),
      }));
    }
    if (moods) {
      found.moods = moods.map((mood: any) => ({
        at: text(mood?.at),
        level: Number(mood?.level) || 0,
        text: text(mood?.text) || undefined,
      }));
    }
    return found;
  }

  // The whole conversation a note was written from. The server gives it in pieces, each with the
  // number of the line the next one starts at; they are read until the end or until `most` letters.
  async conversation(note: string, most: number): Promise<BrainTalkRead> {
    const talk: BrainTalk = { began: '', text: '', cut: false };
    let after = 0;
    for (;;) {
      const answered = await this.tool('transcript', after > 0 ? { note, after } : { note });
      if ('failure' in answered) return answered;
      const { read } = answered;
      if (typeof read.text !== 'string') return { failure: 'failed' };
      if (after === 0 && typeof read.began === 'string') talk.began = read.began;
      talk.text += read.text;
      if (!Number.isInteger(read.next) || read.next <= after) return talk;
      if (talk.text.length >= most) return { ...talk, cut: true };
      after = read.next;
    }
  }

  // Ends the connection on the server too, where the copy goes once nothing reads it. The tokens are
  // forgotten here whether or not the server could be told.
  async disconnect() {
    const tokens = await this.vault.get();
    await this.vault.set(undefined);
    if (!tokens) return;
    await this.fetcher(`${this.server}/oauth/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        token: tokens.refreshToken,
        client_id: BRAIN_CLIENT_ID,
      }).toString(),
    }).catch(() => {});
  }
}

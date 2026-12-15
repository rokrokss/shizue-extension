import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  agentWords,
  answeredStep,
  ORDER_LASTS_MS,
  phoneState,
  readOrder,
  takeOrder,
} from '../src/lib/phoneBrowser.ts';

const locale = (name) =>
  agentWords(JSON.parse(readFileSync(new URL(`../src/locales/${name}.json`, import.meta.url), 'utf8')).agent);
const t = locale('en');

// As the app writes them (`core/src/browser.rs`).
const start = { id: 'o1', run: 'r1', at: 1_000_000, do: 'start', task: '찾아 줘', lang: 'ko' };

test('an order is read only whole', () => {
  assert.deepEqual(readOrder(start), start);
  assert.ok(readOrder({ id: 'o', run: 'r', at: 1, do: 'answer', card: 'c', how: 'always' }));
  assert.ok(readOrder({ id: 'o', run: 'r', at: 1, do: 'stop' }));
  for (const wrong of [
    null,
    'stop',
    { ...start, id: undefined },
    { ...start, at: 'now' },
    { ...start, task: ' ' },
    { ...start, do: 'other' },
    { id: 'o', run: 'r', at: 1, do: 'answer', card: 'c', how: 'maybe' },
  ]) {
    assert.equal(readOrder(wrong), null);
  }
});

test('an order is taken once, and not when it comes too late', () => {
  const taken = takeOrder(start, {}, start.at + 5);
  assert.deepEqual(taken, { o1: start.at });
  assert.equal(takeOrder(start, taken, start.at + 6), 'again');
  assert.equal(takeOrder(start, {}, start.at + ORDER_LASTS_MS + 1), 'late');
  assert.equal(takeOrder(start, {}, start.at - ORDER_LASTS_MS - 1), 'late');
  // One is forgotten only once it would come too late: a server that kept it back gains nothing.
  const at = start.at + ORDER_LASTS_MS;
  const later = takeOrder({ ...start, id: 'o2', at }, taken, at);
  assert.deepEqual(Object.keys(later), ['o1', 'o2']);
  assert.deepEqual(Object.keys(takeOrder({ ...start, id: 'o3', at: at + 1 }, later, at + 1)), ['o2', 'o3']);
});

const step = (action, more = {}) => ({ id: 's1', action, status: 'awaiting', ...more });
const card = (one) => phoneState({ steps: [one], host: 'shop.example' }, t, 'en').card;

test('the phone gets the card the panel would show', () => {
  const site = card(step({ kind: 'navigate', url: 'https://a.example/x' }, { site: 'a.example' }));
  assert.equal(site.kind, 'allow');
  assert.equal(site.site, 'a.example');
  assert.match(site.text, /a\.example\?\nOpen a\.example/);

  const act = card(step({ kind: 'click' }, { target: 'Pay' }));
  assert.equal(act.kind, 'allow');
  assert.equal(act.site, undefined);
  assert.match(act.text, /Pay.*\nshop\.example · /s);

  assert.deepEqual(card(step({ kind: 'ask', text: 'Which size?' })), { id: 's1:', kind: 'ask', text: 'Which size?' });
  assert.equal(card(step({ kind: 'handoff', text: 'Sign in' })).kind, 'turn');
  assert.match(card(step({ kind: 'plan', text: 'Compare', sites: ['a.example', 'b.example'] })).text, /a\.example, b\.example/);
  assert.equal(card(step({ kind: 'click' }, { status: 'running' })), undefined);
});

test('a yes for the site is not a yes for what is done there', () => {
  const asked = step({ kind: 'click' }, { site: 'a.example' });
  const run = { steps: [asked] };
  const { id } = phoneState(run, t, 'en').card;
  assert.equal(answeredStep(run, id), asked);
  // The same step asks again, for the action.
  delete asked.site;
  assert.equal(answeredStep(run, id), undefined);
});

test('steps are told in the language of the phone', () => {
  const run = {
    steps: [
      { id: '1', action: { kind: 'navigate', url: 'https://a.example/' }, status: 'done' },
      { id: '2', action: { kind: 'type', text: 'x' }, target: 'Password', status: 'failed', error: 'secret_field' },
    ],
  };
  const { steps } = phoneState(run, locale('ko'), 'ko');
  assert.equal(steps.length, 2);
  assert.match(steps[0], /a\.example/);
  assert.match(steps[1], /비밀번호/);
  assert.ok(!steps.join().includes('agent.') && !steps.join().includes('{{'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  connectPageId,
  copiedAddress,
  fromBase64url,
  newAppCode,
  openSealed,
  PHONE_ORDER,
  PHONE_STATE,
  sealTabCopy,
  shownAppCode,
  tabCopyName,
  tabRoot,
  tabsToCopy,
  toBase64url,
  toRead,
} from '../src/lib/tabCopy.ts';

// The app makes the same from the code: its tests read the same file.
const vector = JSON.parse(readFileSync(new URL('./fixtures/tabs-vector.json', import.meta.url), 'utf8'));
const root = await tabRoot(vector.code);

test('the app and the extension make the same things from a code', async () => {
  assert.equal(await connectPageId(root), vector.page);
  assert.equal(await tabCopyName(root, vector.address), vector.name);
  const sealed = await sealTabCopy(root, vector.name, JSON.parse(vector.plain), fromBase64url(vector.nonce));
  assert.equal(toBase64url(sealed), vector.sealed);
  assert.match(shownAppCode(newAppCode()), /^([0-9A-HJKMNP-TV-Z]{5}-){3}[0-9A-HJKMNP-TV-Z]{5}$/);
});

test('what was sealed opens only for its name, with its code, as it was', async () => {
  const sealed = await sealTabCopy(root, PHONE_ORDER, { do: 'stop' });
  assert.deepEqual(await openSealed(root, PHONE_ORDER, sealed), { do: 'stop' });
  assert.equal(await openSealed(root, PHONE_STATE, sealed), null);
  assert.equal(await openSealed(await tabRoot('0'.repeat(20)), PHONE_ORDER, sealed), null);
  sealed[40] ^= 1;
  assert.equal(await openSealed(root, PHONE_ORDER, sealed), null);
});

test('web pages are copied, each once, the one looked at last first, and no private window', () => {
  const tabs = tabsToCopy([
    { id: 1, url: 'https://a.example/x#top', lastAccessed: 1 },
    { id: 2, url: 'https://a.example/x', lastAccessed: 5 },
    { id: 3, url: 'https://b.example/', lastAccessed: 9, incognito: true },
    { id: 4, url: 'chrome://settings', lastAccessed: 9 },
    { id: 5, url: 'https://c.example/', lastAccessed: 7 },
  ]);
  assert.deepEqual(tabs.map((tab) => tab.id), [5, 2]);
  assert.equal(copiedAddress('https://mail.example/#/inbox'), 'https://mail.example/#/inbox');
});

test('an unloaded tab is not read over the copy that was made of it', () => {
  const kept = { digest: 'd', at: 100 };
  assert.equal(toRead({ discarded: true, lastAccessed: 500 }, undefined, 600), false);
  assert.equal(toRead({ lastAccessed: 500 }, kept, 600), true);
  assert.equal(toRead({ lastAccessed: 50 }, kept, 600), false);
  assert.equal(toRead({ lastAccessed: 500 }, { ...kept, whole: true }, 600), false);
});

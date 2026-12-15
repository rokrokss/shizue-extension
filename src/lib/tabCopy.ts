// What the Shizue app's chat reads of this browser: a sealed copy of each open tab's text, and a
// list of the tabs, kept on the app's server while the extension is connected to the app. The phone
// opens them, also while this computer is asleep. They are sealed with what is made from the code
// the user typed into the app to connect the two. This extension makes that code and shows it on a
// page of its own (entrypoints/app-connect); the server is never given it, so it opens no copy and
// knows no address. The app makes the same things from the code (`core/src/tabs.rs` in its
// repository), and tests/fixtures/tabs-vector.json holds one code and what it gives.
//
// Pure, for the background (services/background/tabCopies.ts), the connect page and the tests.

import { argon2id } from '@noble/hashes/argon2.js';

// Letters and digits but I, L, O and U, which are taken for others.
const CODE_LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_LENGTH = 20;

const SEALED = 1;
const NONCE_BYTES = 12;
// The server sees a copy's size in steps of this many bytes.
const PAD_BYTES = 1024;

// The name the list is kept under; a tab's own is 22 letters.
export const TAB_LIST = 'list';
// What passes between the phone and this browser while it is open (lib/phoneBrowser.ts) is sealed the
// same way, by a key of its own.
export const PHONE_ORDER = 'order';
export const PHONE_STATE = 'state';
// The tabs looked at last, at most this many, are copied. The server keeps 16 MB for an account.
export const MOST_TAB_COPIES = 50;

const utf8 = (text: string) => new TextEncoder().encode(text);

export const toBase64url = (bytes: Uint8Array) => {
  let letters = '';
  for (const byte of bytes) letters += String.fromCharCode(byte);
  return btoa(letters).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export const fromBase64url = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (letter) =>
    letter.charCodeAt(0)
  );

// A new code for the user to type into the app: 100 random bits.
export const newAppCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)), (byte) => CODE_LETTERS[byte & 31]).join('');

// As it is shown: in fives.
export const shownAppCode = (code: string) => code.match(/.{1,5}/g)?.join('-') ?? code;

const derived = async (from: Uint8Array, of: string, bytes: number) =>
  new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: utf8(of) },
      await crypto.subtle.importKey('raw', from as BufferSource, 'HKDF', false, ['deriveBits']),
      bytes * 8
    )
  );

// What everything else is made from, and what is kept of the code. Argon2id first, as for every code
// a person types (19 MiB, two passes): under a tenth of a second on an M-series Mac, once.
export const tabRoot = (code: string) =>
  derived(
    argon2id(utf8(code), utf8('shizue devices 2'), { m: 19 * 1024, t: 2, p: 1, dkLen: 32 }),
    'shizue devices 3\ntabs',
    32
  );

// What the server finds the waiting connect page by, once the app names it.
export const connectPageId = async (root: Uint8Array) =>
  toBase64url(await derived(root, 'shizue tabs page 1', 16));

// What the copy of the page at `address` is kept under.
export const tabCopyName = async (root: Uint8Array, address: string) =>
  toBase64url(await derived(root, `shizue tabs name 1\n${address}`, 16));

const sealKey = async (root: Uint8Array, name: string) => {
  const of = name === PHONE_ORDER || name === PHONE_STATE ? 'browser' : 'tabs';
  const key = await derived(root, `shizue ${of} key 1`, 32);
  return crypto.subtle.importKey('raw', key as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']);
};

const associated = (name: string) => new Uint8Array([SEALED, ...utf8(name)]);

// `plain` as JSON, padded and sealed for that name alone.
export const sealTabCopy = async (
  root: Uint8Array,
  name: string,
  plain: object,
  nonce = crypto.getRandomValues(new Uint8Array(NONCE_BYTES))
) => {
  const words = utf8(JSON.stringify(plain));
  const padded = new Uint8Array(Math.ceil(words.length / PAD_BYTES) * PAD_BYTES).fill(32);
  padded.set(words);
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: nonce, additionalData: associated(name) },
      await sealKey(root, name),
      padded
    )
  );
  return new Uint8Array([SEALED, ...nonce, ...sealed]);
};

// What was sealed for that name, read again; null when it was sealed with another code, for another
// name, or changed since.
export const openSealed = async (root: Uint8Array, name: string, sealed: Uint8Array): Promise<unknown> => {
  if (sealed[0] !== SEALED) return null;
  try {
    const plain = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: sealed.slice(1, 1 + NONCE_BYTES),
        additionalData: associated(name),
      },
      await sealKey(root, name),
      sealed.slice(1 + NONCE_BYTES)
    );
    return JSON.parse(new TextDecoder().decode(plain));
  } catch {
    return null;
  }
};

export interface CopiedTab {
  name: string;
  title: string;
  url: string;
  // When it was last looked at, in milliseconds.
  seen: number;
  // Whether a copy of its text is kept.
  text: boolean;
}

interface OpenTab {
  id?: number;
  title?: string;
  url?: string;
  incognito?: boolean;
  discarded?: boolean;
  frozen?: boolean;
  lastAccessed?: number;
  status?: string;
}

// The tabs that are copied, the one looked at last first: web pages outside private windows, each
// address once.
export const tabsToCopy = <Tab extends OpenTab>(tabs: Tab[]): (Tab & { id: number; url: string })[] => {
  const seen = new Set<string>();
  return tabs
    .filter(
      (tab): tab is Tab & { id: number; url: string } =>
        tab.id !== undefined && /^https?:/.test(tab.url ?? '') && !tab.incognito
    )
    .sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))
    .filter((tab) => {
      const address = copiedAddress(tab.url);
      if (seen.has(address)) return false;
      seen.add(address);
      return true;
    })
    .slice(0, MOST_TAB_COPIES);
};

// What is kept of one copy: the digest of its text, so that the same text is not put again, and when
// it was read. `whole`: a video's captions or a PDF, which stay as they are. `none`: the server did
// not take it.
export interface KeptCopy {
  digest: string;
  at: number;
  whole?: boolean;
  none?: boolean;
}

// The page showing in a window is read again after this long: it may have changed while it was open.
const SHOWING_AGAIN_MS = 4 * 60 * 1000;

// Whether the tab's text is to be read now. An unloaded tab answers with empty text and no error,
// which must not take the place of the copy made while it was loaded.
export const toRead = (
  tab: OpenTab & { active?: boolean },
  kept: KeptCopy | undefined,
  now: number
) => {
  if (tab.discarded || tab.frozen || tab.status === 'loading' || tab.status === 'unloaded') return false;
  if (!kept) return true;
  if (kept.whole) return false;
  return (tab.lastAccessed ?? 0) > kept.at || (Boolean(tab.active) && now - kept.at > SHOWING_AGAIN_MS);
};

// An address as one page: without its fragment, unless the site's own routes stand in it.
export const copiedAddress = (url: string) => (/#!?\//.test(url) ? url : url.replace(/#.*$/, ''));

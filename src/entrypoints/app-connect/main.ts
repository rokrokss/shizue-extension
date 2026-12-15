// The page the user connects the Shizue app from (services/background/brain.ts connectBrain). It
// makes a code and shows it, with what connecting lets each side do; the user types it into the app
// on their phone. The app's server is told only what is made of the code (lib/tabCopy.ts), by which
// the app then names this page, and the page waits there until the app has allowed it. Closed before
// that, nothing is connected.
import './style.css';
import { MESSAGE_BRAIN_ALLOWED, STORAGE_LANGUAGE } from '@/config/constants';
import type { Language } from '@/hooks/language';
import i18n, { initI18n } from '@/i18n';
import { brainAuthorizeUrl, newBrainPending, type BrainPending } from '@/lib/brain';
import { BRAIN_SERVER } from '@/lib/brainServer';
import { determineAppLanguage, getI8NLanguage, translationAttributes } from '@/lib/language';
import { connectPageId, newAppCode, shownAppCode, tabRoot, toBase64url } from '@/lib/tabCopy';

const WAIT_MS = 2000;

const at = (id: string) => document.getElementById(id)!;

const { [STORAGE_LANGUAGE]: picked } = await chrome.storage.local.get(STORAGE_LANGUAGE);
const language = (picked as Language) ?? determineAppLanguage(chrome.i18n.getUILanguage());
await initI18n(getI8NLanguage(language));
const t = (key: string) => i18n.t(`settings.${key}`);

const { lang, dir } = translationAttributes(language);
document.documentElement.lang = lang;
document.documentElement.dir = dir;
document.title = t('brainConnect');
at('title').textContent = t('brainConnect');
at('how').textContent = t('brainPageHow');
at('open').textContent = t('brainPageOpen');
at('again').textContent = t('brainPageAgain');
for (const key of ['brainPageReads', 'brainPageTabs', 'brainPageActs']) {
  at('what').appendChild(document.createElement('li')).textContent = t(key);
}

const code = newAppCode();
at('code').textContent = shownAppCode(code);
at('status').textContent = t('brainPageLeft');
// On a phone's own browser the app is beside this page.
if (/Android|iPhone|iPad/.test(navigator.userAgent)) {
  (at('open') as HTMLAnchorElement).href = `shizue://dot/extension/${code.toLowerCase()}`;
  at('open').hidden = false;
}
at('again').addEventListener('click', () => location.reload());

const over = (why: 'brainPageExpired' | 'brainPageFailed') => {
  at('status').textContent = t(why);
  at('code').style.opacity = '0.4';
  at('open').hidden = true;
  at('again').hidden = false;
};

// Until the app allowed the page: where the server then sends it; null when its time is up.
const allowed = async (asked: string): Promise<string | null> => {
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
    // A wait that did not go through is asked again.
    const said = await fetch(`${BRAIN_SERVER}/oauth/wait?r=${encodeURIComponent(asked)}`)
      .then((response) => (response.ok ? response.json() : { waiting: true }))
      .catch(() => ({ waiting: true }));
    if (!said.waiting) return typeof said.go === 'string' ? said.go : null;
  }
};

const connect = async () => {
  const root = await tabRoot(code);
  const pending: BrainPending = newBrainPending(Date.now());
  const response = await fetch(
    await brainAuthorizeUrl(BRAIN_SERVER, pending, await connectPageId(root))
  );
  const asked = response.ok ? (await response.json()).r : undefined;
  if (typeof asked !== 'string') throw new Error(`Shizue's server answered ${response.status}`);
  const go = await allowed(asked);
  if (!go) return over('brainPageExpired');
  const answered = await chrome.runtime.sendMessage({
    action: MESSAGE_BRAIN_ALLOWED,
    go,
    pending,
    root: toBase64url(root),
  });
  if (!answered?.success) return over('brainPageFailed');
  const tab = await chrome.tabs.getCurrent();
  if (tab?.id !== undefined) await chrome.tabs.remove(tab.id);
};

connect().catch(() => over('brainPageFailed'));

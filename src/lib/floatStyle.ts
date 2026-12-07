import { STORAGE_THEME } from '@/config/constants';
import { VALUES } from '@/config/values';
import type { Theme, ThemeChoice } from '@/hooks/layout';

// What stands over a page outside React (the pill on a tab being worked, the bridge's card, the chips
// on translated images), each in a shadow root of its own: the apps' values and the few parts they
// need, as assets/parts.css draws them. It is a text, so that a function injected into a page, which
// can use nothing outside itself, can be handed it.

const values = (look: Theme) =>
  `:host { ${Object.entries(VALUES[look])
    .map(([name, color]) => `--${name}: ${color};`)
    .join(' ')} }`;

// "System" is the computer's, which the page knows and the background doesn't.
export const floatStyle = (theme: ThemeChoice) => `
:host { all: initial; }
${values(theme === 'dark' ? 'dark' : 'light')}
${theme === 'system' ? `@media (prefers-color-scheme: dark) { ${values('dark')} }` : ''}
.float { box-sizing: border-box; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); color: var(--ink); box-shadow: 0 8px 24px rgb(17 17 17 / 16%); font: 400 13px/18px 'Shizue Pretendard', system-ui, sans-serif; word-break: keep-all; overflow-wrap: anywhere; pointer-events: auto; }
.status { display: inline-flex; align-items: center; gap: 8px; padding: 4px 4px 4px 12px; color: var(--muted); white-space: nowrap; user-select: none; }
.status > :last-child:not(button) { margin-right: 8px; }
.square { flex: none; width: 8px; height: 8px; background: var(--mint); }
.beats { animation: beating 1.2s ease-in-out infinite; }
button { all: unset; box-sizing: border-box; flex: none; min-width: 64px; min-height: 32px; padding: 4px 10px; border: 1px solid var(--edge); border-radius: 4px; background: var(--surface); color: var(--ink); text-align: center; cursor: pointer; }
button:hover { background: color-mix(in srgb, var(--mint) 8%, var(--surface)); }
button.filled { border: 0; background: var(--mint); color: var(--onInk); font-weight: 600; }
button.filled:hover { background: color-mix(in srgb, var(--ink) 8%, var(--mint)); }
button:focus-visible { outline: 2px solid var(--ink); outline-offset: -2px; }
button[hidden] { display: none; }
@keyframes beating { 50% { opacity: .25; } }
@media (prefers-reduced-motion: reduce) { .beats { animation: none; } }
`;

// The theme the user picked, where there is no React to ask.
export const pickedTheme = async (): Promise<ThemeChoice> => {
  const stored = await chrome.storage.local.get(STORAGE_THEME).catch(() => ({}) as Record<string, unknown>);
  const theme = stored[STORAGE_THEME];
  return theme === 'light' || theme === 'dark' ? theme : 'system';
};

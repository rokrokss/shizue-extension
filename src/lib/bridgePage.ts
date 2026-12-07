// The Claude Code bridge's own piece of the page (services/background/nativeBridge.ts): a card that
// asks the user before an action that may send, delete or pay. It runs in the page on its own
// (chrome.scripting.executeScript), so it uses nothing outside itself, and it answers with the
// user's choice: true for Allow, false for Decline, no answer in time, or the card going away.

export function askInPage(state: {
  title: string;
  action: string;
  hint: string;
  allow: string;
  deny: string;
  timeoutMs: number;
  // lib/floatStyle.ts.
  css: string;
}): Promise<boolean> {
  return new Promise((resolve) => {
    const host = document.createElement('div');
    host.setAttribute('data-shizue-agent', '');
    Object.assign(host.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '2147483647',
      pointerEvents: 'none',
    });
    // Closed, so the page's scripts can't reach the buttons; and only a real click counts, so they
    // can't press them with an event of their own either.
    const shadow = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = `${state.css}
      /* The page's own !important rules can't hide or move the card: the shadow's win. */
      :host { display: block !important; opacity: 1 !important; visibility: visible !important; transform: none !important; filter: none !important; clip-path: none !important; }
      .card { position: fixed; top: 66px; left: 50%; transform: translateX(-50%); width: min(360px, calc(100vw - 32px)); padding: 14px 16px; border-radius: 12px; }
      .title { font-weight: 600; font-size: 15px; line-height: 22px; }
      .action { margin-top: 6px; word-break: break-word; }
      .hint { margin-top: 4px; color: var(--muted); }
      .buttons { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; margin-top: 12px; }
    `;
    const card = document.createElement('div');
    card.className = 'float card';
    card.setAttribute('role', 'alertdialog');
    const title = document.createElement('div');
    title.className = 'title';
    title.textContent = state.title;
    const action = document.createElement('div');
    action.className = 'action';
    action.textContent = state.action;
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.textContent = state.hint;
    const buttons = document.createElement('div');
    buttons.className = 'buttons';
    const deny = document.createElement('button');
    deny.type = 'button';
    deny.textContent = state.deny;
    const allow = document.createElement('button');
    allow.type = 'button';
    allow.className = 'filled';
    allow.textContent = state.allow;
    buttons.append(deny, allow);
    card.append(title, action, hint, buttons);
    for (const type of ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'keydown']) {
      card.addEventListener(type, (event) => event.stopPropagation());
    }
    shadow.append(style, card);
    document.documentElement.append(host);

    // Allow counts only once the card has been on screen a moment and nothing covers it, so a page
    // can't slip it under the user's click on something of its own. A browser without visibility
    // tracking leaves isVisible undefined.
    const shownAt = performance.now();
    let unobstructed = false;
    const watcher = new IntersectionObserver(
      (entries) => {
        const last = entries[entries.length - 1] as IntersectionObserverEntry & { isVisible?: boolean };
        unobstructed = last.isVisible ?? last.isIntersecting;
      },
      { threshold: 1, trackVisibility: true, delay: 100 } as IntersectionObserverInit
    );
    watcher.observe(card);
    const globals = globalThis as { __shizueBridgeCardPress?: (event: MouseEvent) => boolean };
    const finish = (answer: boolean) => {
      clearTimeout(timer);
      watcher.disconnect();
      host.remove();
      if (globals.__shizueBridgeCardPress === press) globals.__shizueBridgeCardPress = undefined;
      resolve(answer);
    };
    const timer = setTimeout(() => finish(false), state.timeoutMs);
    const onAllow = (event: MouseEvent) => {
      if (event.isTrusted && unobstructed && performance.now() - shownAt > 600) finish(true);
    };
    const onDeny = (event: MouseEvent) => {
      if (event.isTrusted) finish(false);
    };
    allow.addEventListener('click', onAllow);
    deny.addEventListener('click', onDeny);
    // The same buttons, for a click the page would stop on its way down to them
    // (entrypoints/agent-pill.content.ts). Outside the closed shadow the click's target is the host;
    // where it landed says which button it was.
    const press = (event: MouseEvent) => {
      if (event.target !== host) return false;
      const under = (element: HTMLElement) => {
        const rect = element.getBoundingClientRect();
        return (
          event.clientX >= rect.left &&
          event.clientX <= rect.right &&
          event.clientY >= rect.top &&
          event.clientY <= rect.bottom
        );
      };
      if (under(allow)) onAllow(event);
      else if (under(deny)) onDeny(event);
      else return false;
      return true;
    };
    globals.__shizueBridgeCardPress = press;
  });
}

// The extension's symbols and the parts of its panel that several images show. <i data-icon="pin"
// data-size="16"></i> becomes the symbol, as src/components/Parts/Icon.tsx draws it (the paths are its),
// and data-part="head" or "line" is filled with the chat's head or the foot of its field. Load it
// before i18n.js, which translates what is filled in here.
(() => {
  const PATHS = {
    back: 'M15 5l-7 7 7 7',
    next: 'M9 5l7 7-7 7',
    up: 'M12 19V5M6 11l6-6 6 6',
    close: 'M6 6l12 12M18 6L6 18',
    history: 'M4 12a8 8 0 1 0 2.5-5.8L4 8.5M4 4v4.5h4.5M12 8v4.5l3 1.8',
    edit: 'M14.5 5.5l4 4M16.5 3.5l4 4L9 19H5v-4z',
    book: 'M12 7.25C10.2 5.7 7.2 5.2 4 5.9v12.4c3.2-.7 6.2-.2 8 1.35M12 7.25c1.8-1.55 4.8-2.05 8-1.35v12.4c-3.2-.7-6.2-.2-8 1.35M12 7.25v12.4',
    gear: 'M4 7.5h8.5M17.5 7.5H20M4 16.5h2.5M11.5 16.5H20M15 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 19a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4.5 4.5',
    clip: 'M19.5 11.5l-7.8 7.8a4.8 4.8 0 0 1-6.8-6.8l8.3-8.3a3.2 3.2 0 0 1 4.5 4.5l-8.2 8.2a1.6 1.6 0 0 1-2.3-2.3l7.3-7.3',
    toolbox: 'M6 8h12a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2zM8.5 8V6.5a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2V8M4 13h4.5M10.5 13h3M15.5 13H20M8.5 11.5v3M15.5 11.5v3',
    region: 'M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2',
    press: 'M20 9.5V6.5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3.5M4 8.75h16M12.25 12.25l8.25 3-3.75 1.75L15 20.75z',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1',
    pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7',
    star: 'M12 4l2.5 5.2 5.7.7-4.2 3.9 1.1 5.6L12 16.6l-5.1 2.8 1.1-5.6-4.2-3.9 5.7-.7z',
    lock: 'M7 10.5h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 10.5V7.5a4 4 0 0 1 8 0v3M12 14.25v2.5',
    translated: 'M3.5 6h9.5M8.25 3.75V6M10.75 6c-.5 3.5-3 6.5-6.75 8M5.75 9c1 2.5 3 4 5.5 5',
  };
  // The mint tick of what is on.
  const TICKS = { translated: '<path d="M12.75 16.75l2.75 2.75 5-5.75" stroke="var(--sz-mint)" stroke-width="2.5"/>' };
  const icon = (name, size = 20, width = 1.75) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"><path d="${PATHS[name]}"/>${TICKS[name] ?? ''}</svg>`;
  // A value's arrow (Parts/Value).
  const arrow =
    '<svg width="9" height="6" viewBox="0 0 9 6"><path d="M1 1l3.5 3.5L8 1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const named = (name, key, word) => `<span class="sz-head-mark">${icon(name)}<span data-ui="${key}">${word}</span></span>`;
  const mark = (name) => `<span class="sz-mark">${icon(name)}</span>`;

  const PARTS = {
    head: () =>
      `${named('history', 'chat.history', 'History')}<span class="grow"></span>${named('book', 'chat.study', 'Study')}${named('edit', 'chat.newChat', 'New Chat')}${named('gear', 'settings.title', 'Settings')}`,
    line: (el) =>
      `${mark('clip')}${mark('region')}${mark('book')}<span class="grow"></span>${mark('toolbox')}<span class="sz-value"><span>${el.dataset.model}</span>${arrow}</span><span class="sz-send">${icon('up', 20, 2)}</span>`,
  };

  document.addEventListener('DOMContentLoaded', () => {
    for (const el of document.querySelectorAll('[data-part]')) el.innerHTML = PARTS[el.dataset.part](el);
    for (const el of document.querySelectorAll('[data-icon]')) {
      const { icon: name, size, width } = el.dataset;
      el.outerHTML = name === 'arrow' ? arrow : icon(name, size, width);
    }
  });
})();

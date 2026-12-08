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
    book: 'M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5v13',
    gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4.5 4.5',
    clip: 'M19.5 11.5l-7.8 7.8a4.8 4.8 0 0 1-6.8-6.8l8.3-8.3a3.2 3.2 0 0 1 4.5 4.5l-8.2 8.2a1.6 1.6 0 0 1-2.3-2.3l7.3-7.3',
    wrench: 'M20 7.2a5 5 0 0 1-6.7 5.9l-6.6 6.6a1.7 1.7 0 0 1-2.4-2.4l6.6-6.6A5 5 0 0 1 16.8 4l-3 3 .6 2.6 2.6.6z',
    region: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4',
    sum: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
    press: 'M6 4l5 14 2-5.5 5.5-2zM13 12.5l5.5 5.5',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1',
    pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7',
    star: 'M12 4l2.5 5.2 5.7.7-4.2 3.9 1.1 5.6L12 16.6l-5.1 2.8 1.1-5.6-4.2-3.9 5.7-.7z',
  };
  const icon = (name, size = 20, width = 1.75) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"><path d="${PATHS[name]}"/></svg>`;
  // A value's arrow (Parts/Value).
  const arrow =
    '<svg width="9" height="6" viewBox="0 0 9 6"><path d="M1 1l3.5 3.5L8 1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const named = (name, key, word) => `<span class="sz-head-mark">${icon(name)}<span data-ui="${key}">${word}</span></span>`;
  const mark = (name) => `<span class="sz-mark">${icon(name)}</span>`;

  const PARTS = {
    head: () =>
      `${named('history', 'chat.history', 'History')}<span class="grow"></span>${named('book', 'chat.study', 'Study')}${named('edit', 'chat.newChat', 'New Chat')}${named('gear', 'settings.title', 'Settings')}`,
    line: (el) =>
      `${mark('clip')}${mark('region')}${mark('sum')}<span class="grow"></span>${mark('wrench')}<span class="sz-value"><span>${el.dataset.model}</span>${arrow}</span><span class="sz-send">${icon('up', 20, 2)}</span>`,
  };

  document.addEventListener('DOMContentLoaded', () => {
    for (const el of document.querySelectorAll('[data-part]')) el.innerHTML = PARTS[el.dataset.part](el);
    for (const el of document.querySelectorAll('[data-icon]')) {
      const { icon: name, size, width } = el.dataset;
      el.outerHTML = name === 'arrow' ? arrow : icon(name, size, width);
    }
  });
})();

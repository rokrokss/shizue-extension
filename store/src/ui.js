// The extension's symbols and the parts of its panel that several images show. <i data-icon="pin"
// data-size="16"></i> becomes the symbol, as src/components/Parts/Icon.tsx draws it (the paths are its),
// and data-part is filled with a part of PARTS: the chat's head, the foot of its field, the selection
// toolbar. Load it before i18n.js, which translates what is filled in here.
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
    down: 'M6 9.5l6 6 6-6',
    translate: 'M3.5 6h9.5M8.25 3.75V6M10.75 6c-.5 3.5-3 6.5-6.75 8M5.75 9c1 2.5 3 4 5.5 5M12 20.25l4.25-10 4.25 10M13.5 16.75h5.5',
    bulb: 'M9.25 17.25c0-2.25-3.25-3.25-3.25-7a6 6 0 0 1 12 0c0 3.75-3.25 4.75-3.25 7zM10.25 20.5h3.5',
    lookup: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.25 15.25l5 5M8 9h5M8 12h3',
    ask: 'M6 4.5h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6.5l-4 3.75V16.5H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM10.1 8.9a1.95 1.95 0 1 1 2.75 1.75c-.55.25-.85.5-.85 1',
    fix: 'M4 6h13M4 11h8M4 16h4M11.5 16.25l3 3L20.5 12.5',
    rewrite: 'M3.5 17.5L13.5 7.5L16.5 10.5L6.5 20.5zM11 10l3 3M19.5 2.5Q19.7 4.3 21.5 4.5Q19.7 4.7 19.5 6.5Q19.3 4.7 17.5 4.5Q19.3 4.3 19.5 2.5zM8 3Q8.2 4.8 10 5Q8.2 5.2 8 7Q7.8 5.2 6 5Q7.8 4.8 8 3zM19.5 14Q19.7 15.8 21.5 16Q19.7 16.2 19.5 18Q19.3 16.2 17.5 16Q19.3 15.8 19.5 14z',
    more: '',
    copy: 'M11 9h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM5.75 15A1.75 1.75 0 0 1 4 13.25V6a2 2 0 0 1 2-2h7.25A1.75 1.75 0 0 1 15 5.75',
    again: 'M19 12a7 7 0 1 1-2-5l2 2M19 4.5V9h-4.5',
    memo: 'M13.5 20H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v8.5zM13.5 20v-3.5a2 2 0 0 1 2-2H19M8.75 8.5h6.5M8.75 12h3.5',
  };
  // Filled dots: x, y and radius.
  const DOTS = { ask: [[12, 13.6, 1]], more: [[5.5, 12, 1.6], [12, 12, 1.6], [18.5, 12, 1.6]] };
  // The mint tick of what is on.
  const TICKS = { translated: '<path d="M12.75 16.75l2.75 2.75 5-5.75" stroke="var(--sz-mint)" stroke-width="2.5"/>' };
  const icon = (name, size = 20, width = 1.75) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"><path d="${PATHS[name]}"/>${(DOTS[name] ?? []).map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`).join('')}${TICKS[name] ?? ''}</svg>`;
  // A value's arrow (Parts/Value).
  const arrow =
    '<svg width="9" height="6" viewBox="0 0 9 6"><path d="M1 1l3.5 3.5L8 1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const named = (name, key, word) => `<span class="sz-head-mark">${icon(name)}<span data-ui="${key}">${word}</span></span>`;
  const mark = (name) => `<span class="sz-mark">${icon(name)}</span>`;

  // The selection toolbar's buttons for a sentence that is read and for text being written.
  const TOOLS = { read: ['translate', 'bulb', '', 'ask', 'more'], write: ['fix', 'rewrite', 'translate', '', 'more'] };
  const RABBIT = '<img src="../../src/assets/icons/selection/rabbit.svg">';

  const PARTS = {
    // data-over: the button under the pointer, with its name (data-tip, data-word) in a tooltip.
    // data-on: the button whose menu is open.
    tools: ({ dataset: { tools, over, on, tip, word } }) =>
      `<span class="rabbit">${RABBIT}</span>` +
      TOOLS[tools]
        .map((name) =>
          name
            ? `<span class="b${name === over ? ' over' : ''}${name === on ? ' on' : ''}">${icon(name)}${name === over && tip ? `<span class="tip" data-ui="${tip}">${word}</span>` : ''}</span>`
            : '<span class="sep"></span>'
        )
        .join(''),
    // The foot of a card: what is read can be kept or continued in the chat, what is written goes back.
    readFoot: () => `${icon('copy', 18)}${icon('again', 18)}${icon('memo', 18)}${RABBIT}`,
    writeFoot: () =>
      `${icon('copy', 18)}${icon('again', 18)}<span class="sz-quiet" data-ui="selectionToolbar.insertBelow">Insert below</span><span class="sz-filled" data-ui="selectionToolbar.replace">Replace</span>`,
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

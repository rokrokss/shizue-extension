import RabbitIcon from '@/assets/icons/selection/rabbit.svg?react';

// Symbols of one line on a grid of 24, as in the Shizue apps.
const PATHS = {
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M6 9.5l6 6 6-6',
  close: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  tick: 'M5 12.5l4.5 4.5L19 7.5',
  history: 'M4 12a8 8 0 1 0 2.5-5.8L4 8.5M4 4v4.5h4.5M12 8v4.5l3 1.8',
  edit: 'M14.5 5.5l4 4M16.5 3.5l4 4L9 19H5v-4z',
  book: 'M12 7.25C10.2 5.7 7.2 5.2 4 5.9v12.4c3.2-.7 6.2-.2 8 1.35M12 7.25c1.8-1.55 4.8-2.05 8-1.35v12.4c-3.2-.7-6.2-.2-8 1.35M12 7.25v12.4',
  gear: 'M4 7.5h8.5M17.5 7.5H20M4 16.5h2.5M11.5 16.5H20M15 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 19a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4.5 4.5',
  clip: 'M19.5 11.5l-7.8 7.8a4.8 4.8 0 0 1-6.8-6.8l8.3-8.3a3.2 3.2 0 0 1 4.5 4.5l-8.2 8.2a1.6 1.6 0 0 1-2.3-2.3l7.3-7.3',
  toolbox: 'M6 8h12a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2zM8.5 8V6.5a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2V8M4 13h4.5M10.5 13h3M15.5 13H20M8.5 11.5v3M15.5 11.5v3',
  region: 'M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2',
  tab: 'M6 5h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4 9.5h16',
  file: 'M13.5 3.75H8a2 2 0 0 0-2 2v12.5a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-10zM13.5 3.75v2.5a2 2 0 0 0 2 2H18',
  image: 'M6 5h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4 16l4.5-4.5 4 4 2.5-2.5 4.5 4.5',
  shot: 'M6 8h2l1.5-2.5h5L16 8h2a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM12 16.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  globe: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17',
  press: 'M20 9.5V6.5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3.5M4 8.75h16M12.25 12.25l8.25 3-3.75 1.75L15 20.75z',
  bolt: 'M13.5 3.5L5.5 13.5H11l-.5 7 8-10H13z',
  clock: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3 2',
  play: 'M8 5l11 7-11 7z',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1',
  chat: 'M6 4.5h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6.5l-4 3.75V16.5H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.8-3.5 3.8-5 7.5-5s6.7 1.5 7.5 5',
  bulb: 'M9.25 17.25c0-2.25-3.25-3.25-3.25-7a6 6 0 0 1 12 0c0 3.75-3.25 4.75-3.25 7zM10.25 20.5h3.5',
  out: 'M8 16L16 8M9.5 8H16v6.5',
  pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7',
  bin: 'M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3',
  copy: 'M11 9h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM5.75 15A1.75 1.75 0 0 1 4 13.25V6a2 2 0 0 1 2-2h7.25A1.75 1.75 0 0 1 15 5.75',
  again: 'M19 12a7 7 0 1 1-2-5l2 2M19 4.5V9h-4.5',
  star: 'M12 4l2.5 5.2 5.7.7-4.2 3.9 1.1 5.6L12 16.6l-5.1 2.8 1.1-5.6-4.2-3.9 5.7-.7z',
  save: 'M12 4v11M7 10.5l5 5 5-5M5 20h14',
  memo: 'M13.5 20H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v8.5zM13.5 20v-3.5a2 2 0 0 1 2-2H19M8.75 8.5h6.5M8.75 12h3.5',
  home: 'M3.5 11.5L12 4.5l8.5 7M5.75 10v9.75h12.5V10M10 19.75v-6h4v6',
  list: 'M4 7h16M4 12h16M4 17h16',
  group: 'M5.5 4h4A1.5 1.5 0 0 1 11 5.5v4A1.5 1.5 0 0 1 9.5 11h-4A1.5 1.5 0 0 1 4 9.5v-4A1.5 1.5 0 0 1 5.5 4zM14.5 4h4A1.5 1.5 0 0 1 20 5.5v4a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 13 9.5v-4A1.5 1.5 0 0 1 14.5 4zM5.5 13h4a1.5 1.5 0 0 1 1.5 1.5v4A1.5 1.5 0 0 1 9.5 20h-4A1.5 1.5 0 0 1 4 18.5v-4A1.5 1.5 0 0 1 5.5 13zM16.5 13.5v6M13.5 16.5h6',
  form: 'M5 4h14v16H5zM8.5 9h7M8.5 13h7M8.5 17h3',
  translate: 'M3.5 6h9.5M8.25 3.75V6M10.75 6c-.5 3.5-3 6.5-6.75 8M5.75 9c1 2.5 3 4 5.5 5M12 20.25l4.25-10 4.25 10M13.5 16.75h5.5',
  lock: 'M7 10.5h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 10.5V7.5a4 4 0 0 1 8 0v3M12 14.25v2.5',
  unlock: 'M7 10.5h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 10.5V7a4 4 0 0 1 7.75-1.35',
  translated: 'M3.5 6h9.5M8.25 3.75V6M10.75 6c-.5 3.5-3 6.5-6.75 8M5.75 9c1 2.5 3 4 5.5 5',
  lookup: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.25 15.25l5 5M8 9h5M8 12h3',
  ask: 'M6 4.5h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6.5l-4 3.75V16.5H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM10.1 8.9a1.95 1.95 0 1 1 2.75 1.75c-.55.25-.85.5-.85 1',
  fix: 'M4 6h13M4 11h8M4 16h4M11.5 16.25l3 3L20.5 12.5',
  rewrite: 'M3.5 17.5L13.5 7.5L16.5 10.5L6.5 20.5zM11 10l3 3M19.5 2.5Q19.7 4.3 21.5 4.5Q19.7 4.7 19.5 6.5Q19.3 4.7 17.5 4.5Q19.3 4.3 19.5 2.5zM8 3Q8.2 4.8 10 5Q8.2 5.2 8 7Q7.8 5.2 6 5Q7.8 4.8 8 3zM19.5 14Q19.7 15.8 21.5 16Q19.7 16.2 19.5 18Q19.3 16.2 17.5 16Q19.3 15.8 19.5 14z',
  more: '',
  panel: 'M6 5h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM14 5v14M16.75 8.75h.5M16.75 11.75h.5',
  hide: 'M12 20.25a8.25 8.25 0 1 0 0-16.5 8.25 8.25 0 0 0 0 16.5zM17.75 6.25L6.25 17.75',
  power: 'M12 3.75v7.5M7.25 6.75a7.5 7.5 0 1 0 9.5 0',
};

// And 'shizue': the Shizue app's logo, for what is the app's own. It is no line and keeps its colors.
export type IconName = keyof typeof PATHS | 'shizue';

// Filled dots: x, y and radius.
const DOTS: Partial<Record<IconName, [number, number, number][]>> = {
  image: [[15.5, 9.25, 1.2]],
  ask: [[12, 13.6, 1]],
  more: [[5.5, 12, 1.6], [12, 12, 1.6], [18.5, 12, 1.6]],
};

// The mint tick of what is on, the only color in a symbol.
const TICKS: Partial<Record<IconName, { d: string; width: number }>> = {
  unlock: { d: 'M9.25 15.5l2 2 3.5-3.75', width: 2.25 },
  translated: { d: 'M12.75 16.75l2.75 2.75 5-5.75', width: 2.5 },
};

const Icon = ({ name, size = 20, width = 1.75 }: { name: IconName; size?: number | string; width?: number }) =>
  name === 'shizue' ? (
    // The logo's squares are whole pixels at 14, wherever it is shown; it stands in the middle of the symbol's room.
    <span aria-hidden className="sz:inline-flex sz:items-center sz:justify-center" style={{ width: size, height: size }}>
      <RabbitIcon className="sz:w-[14px] sz:h-[14px] sz:block" />
    </span>
  ) : (
  <svg
    aria-hidden
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={width}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={PATHS[name]} />
    {DOTS[name]?.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill="currentColor" stroke="none" />)}
    {TICKS[name] && <path d={TICKS[name].d} stroke="var(--sz-mint)" strokeWidth={TICKS[name].width} />}
  </svg>
  );

export default Icon;

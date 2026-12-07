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
  book: 'M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5v13',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4.5 4.5',
  clip: 'M19.5 11.5l-7.8 7.8a4.8 4.8 0 0 1-6.8-6.8l8.3-8.3a3.2 3.2 0 0 1 4.5 4.5l-8.2 8.2a1.6 1.6 0 0 1-2.3-2.3l7.3-7.3',
  wrench: 'M20 7.2a5 5 0 0 1-6.7 5.9l-6.6 6.6a1.7 1.7 0 0 1-2.4-2.4l6.6-6.6A5 5 0 0 1 16.8 4l-3 3 .6 2.6 2.6.6z',
  region: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4',
  sum: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  tab: 'M4 6h16v13H4zM4 10h16',
  file: 'M7 3.5h7l4 4V20.5H7zM14 3.5v4h4',
  image: 'M4 5h16v14H4zM4 16l4.5-4.5 4 4 2.5-2.5 5 5M15.5 9.5h.01',
  shot: 'M4 8h4l1.5-2.5h5L16 8h4v11H4zM12 16.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  globe: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17',
  press: 'M6 4l5 14 2-5.5 5.5-2zM13 12.5l5.5 5.5',
  bolt: 'M13.5 3.5L5.5 13.5H11l-.5 7 8-10H13z',
  clock: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3 2',
  play: 'M8 5l11 7-11 7z',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1',
  chat: 'M4 5h16v11.5H11L7 20v-3.5H4z',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.8-3.5 3.8-5 7.5-5s6.7 1.5 7.5 5',
  bulb: 'M9 17.5h6M10 20.5h4M9 17.5c0-2-3-3.5-3-7a6 6 0 0 1 12 0c0 3.5-3 5-3 7',
  out: 'M8 16L16 8M9.5 8H16v6.5',
  pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7',
  bin: 'M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  again: 'M19 12a7 7 0 1 1-2-5l2 2M19 4.5V9h-4.5',
  star: 'M12 4l2.5 5.2 5.7.7-4.2 3.9 1.1 5.6L12 16.6l-5.1 2.8 1.1-5.6-4.2-3.9 5.7-.7z',
  save: 'M12 4v11M7 10.5l5 5 5-5M5 20h14',
  memo: 'M6 4h12v16H6zM9 9h6M9 13h6',
  home: 'M4 11l8-7 8 7M6 9.5V20h12V9.5',
  list: 'M4 7h16M4 12h16M4 17h16',
  group: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13.5v6M13.5 16.5h6',
  form: 'M5 4h14v16H5zM8.5 9h7M8.5 13h7M8.5 17h3',
  translate: 'M4 6h9M8.5 4v2M11 6c-.5 3.5-3 6.5-6.5 8M6 9c1 2.5 3 4 5.5 5M12 20l4-10 4 10M13.5 16.5h5',
};

export type IconName = keyof typeof PATHS;

const Icon = ({ name, size = 20, width = 1.75 }: { name: IconName; size?: number | string; width?: number }) => (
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
  </svg>
);

export default Icon;

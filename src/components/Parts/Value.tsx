import type { ButtonHTMLAttributes } from 'react';

export const Arrow = () => (
  <svg aria-hidden width="9" height="6" viewBox="0 0 9 6">
    <path d="M1 1l3.5 3.5L8 1" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// A value that is pressed to change it, or a button that opens a list: words and an arrow down.
const Value = ({ open, children, ...button }: { open: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" aria-haspopup="true" aria-expanded={open} className="sz-value" {...button}>
    <span>{children}</span>
    <Arrow />
  </button>
);

export default Value;

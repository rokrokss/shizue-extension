import AskIcon from '@/assets/icons/selection/ask.svg?react';
import ExplainIcon from '@/assets/icons/selection/explain.svg?react';
import FixIcon from '@/assets/icons/selection/grammar.svg?react';
import LookupIcon from '@/assets/icons/selection/lookup.svg?react';
import MoreIcon from '@/assets/icons/selection/more.svg?react';
import RewriteIcon from '@/assets/icons/selection/rewrite.svg?react';
import SummarizeIcon from '@/assets/icons/selection/summarize.svg?react';
import TranslateIcon from '@/assets/icons/selection/translate.svg?react';
import type { CardTask } from '@/lib/selectionCard';
import { ComponentType, CSSProperties, ReactNode, SVGProps, useState } from 'react';

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

// The toolbar's pixel icons (drawn on an 11×11 grid, 2 px a square) and the cards' smaller ones
// (9×9) are in assets/icons/selection.
export const TASK_ICONS: Record<CardTask, Icon> = {
  translate: TranslateIcon,
  explain: ExplainIcon,
  summarize: SummarizeIcon,
  lookup: LookupIcon,
  ask: AskIcon,
  fix: FixIcon,
  rewrite: RewriteIcon,
  writeTranslate: TranslateIcon,
};
export { MoreIcon };

export const INVERT = 'invert(1) hue-rotate(180deg)';

// The toolbar's, its menus' and the cards' colors, as CSS variables on their roots (`themeColors`).
// Dark mode has colors of its own rather than the light ones inverted: text drawn dark on white
// and then inverted came out thin, and white became pure black.
const LIGHT = {
  '--sz-card-bg': '#ffffff',
  '--sz-card-tip': '#ffffff',
  '--sz-card-tip-text': '#000000',
  '--sz-card-text': '#1f1f1f',
  '--sz-card-answer': '#000000',
  '--sz-card-muted': '#6b6b6b',
  '--sz-card-head': '#effcf9',
  '--sz-card-head-line': '#d5f2ed',
  '--sz-card-head-text': '#10302b',
  '--sz-card-accent': '#0d6e63',
  '--sz-card-chip-line': '#bfeee7',
  '--sz-card-hover': '#e6f7f4',
  '--sz-card-cite': '#e3f8f5',
  '--sz-card-soft': '#f2f4f1',
  '--sz-card-soft-text': '#374151',
  '--sz-card-line': '#d9d9d9',
  '--sz-card-edge': '#e6ecea',
  '--sz-card-rule': '#e5e5e5',
  '--sz-card-menu-hover': 'rgba(203,251,246,0.65)',
  '--sz-card-error': '#b4532a',
  '--sz-thinking-dim': 'rgba(0,0,0,0.4)',
  '--sz-thinking-bright': 'rgba(0,0,0,0.85)',
} as CSSProperties;

// The background and text of the dark settings panels (index.tsx, SelectionToolbarSettings).
const DARK = {
  '--sz-card-bg': '#1A1B22',
  // The toggle's dark tooltips (Toggle/OverlayMenuItem).
  '--sz-card-tip': '#505362',
  '--sz-card-tip-text': '#ffffff',
  '--sz-card-text': '#e5e7eb',
  '--sz-card-answer': '#e5e7eb',
  '--sz-card-muted': '#9ca3af',
  '--sz-card-head': '#1d2a2b',
  '--sz-card-head-line': '#2b3d3c',
  '--sz-card-head-text': '#d3f3ee',
  '--sz-card-accent': '#5fd6c7',
  '--sz-card-chip-line': '#2f5a54',
  '--sz-card-hover': 'rgba(50,204,188,0.14)',
  '--sz-card-cite': 'rgba(50,204,188,0.16)',
  '--sz-card-soft': '#2a2b33',
  '--sz-card-soft-text': '#d1d5db',
  '--sz-card-line': '#3a3b44',
  '--sz-card-edge': '#2e2f38',
  '--sz-card-rule': '#3a3b44',
  '--sz-card-menu-hover': 'rgba(50,204,188,0.14)',
  '--sz-card-error': '#f0956e',
  '--sz-thinking-dim': 'rgba(255,255,255,0.4)',
  '--sz-thinking-bright': 'rgba(255,255,255,0.85)',
} as CSSProperties;

export const themeColors = (dark: boolean) => (dark ? DARK : LIGHT);

// Above everything on the page, as the toggle is.
export const TOP = 2147483647;

// Mouse presses on the toolbar and cards keep the page's selection and the field's focus, so the
// text they act on stays selected. A card's answer (`data-selectable`) can still be selected by
// dragging; edits go back to the range saved when the toolbar opened.
export const keepSelection = (event: { preventDefault: () => void; target: EventTarget }) => {
  const target = event.target as HTMLElement;
  if (target.closest?.('input, textarea, select')) return;
  if (target.closest?.('[data-selectable]') && !target.closest('button')) return;
  event.preventDefault();
};

export const POPOVER =
  'sz:bg-(color:--sz-card-bg) sz:rounded-[10px] sz:shadow-[0_10px_30px_-6px_rgba(0,0,0,0.2),0_2px_6px_rgba(0,0,0,0.06)]';

// The cards' icon buttons, named in the toolbar's tooltip. The card clips what overflows it, so the
// tooltip shows over the button from its left edge, or under it from its right edge (`tipBelow`,
// the close button in the top corner).
export const IconButton = ({
  label,
  onClick,
  children,
  disabled,
  active,
  tipBelow,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
  active?: boolean;
  tipBelow?: boolean;
}) => {
  const [hovered, setHovered] = useState(false);
  return (
    <span className="sz:relative sz:flex sz:shrink-0">
      <button
        type="button"
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className={[
          'sz:w-[26px] sz:h-[26px] sz:p-0 sz:border-0 sz:rounded-[6px] sz:flex sz:items-center',
          'sz:justify-center sz:shrink-0 sz:text-(color:--sz-card-text) sz:cursor-pointer sz:disabled:opacity-40',
          'sz:disabled:cursor-default sz:hover:bg-(color:--sz-card-hover)',
          active ? 'sz:bg-(color:--sz-card-hover)' : 'sz:bg-transparent',
        ].join(' ')}
      >
        {children}
      </button>
      {hovered && (
        <span
          role="tooltip"
          className={`sz:absolute ${tipBelow ? 'sz:top-[30px] sz:right-0' : 'sz:bottom-[30px] sz:left-0'} sz:z-10 sz:py-[2px] sz:px-[7px] sz:bg-(color:--sz-card-tip) sz:rounded-[5px] sz:shadow-[0_2px_10px_rgba(0,0,0,0.15)] sz:text-[12px] sz:leading-[1.5] sz:whitespace-nowrap sz:text-(color:--sz-card-tip-text) sz:pointer-events-none`}
        >
          {label}
        </span>
      )}
    </span>
  );
};

// The cards' 9×9 icons at 1.5 times, as in the toolbar's menus.
export const SMALL_ICON = 'sz:w-[13.5px] sz:h-[13.5px] sz:block sz:shrink-0';

export type MenuEntry =
  | { key: string; label: string; icon?: Icon; onClick: () => void; active?: boolean }
  | { line: true; key: string }
  | { heading: string; key: string };

// A white menu under the toolbar: its "more" menu, and the rewrite menu.
export const Menu = ({
  label,
  entries,
  width,
  children,
}: {
  label: string;
  entries: MenuEntry[];
  width: number;
  children?: ReactNode;
}) => (
  <div
    role="menu"
    aria-label={label}
    style={{ width }}
    className={`${POPOVER} sz:p-[4px] sz:flex sz:flex-col sz:box-border`}
  >
    {entries.map((entry) =>
      'line' in entry ? (
        <span
          key={entry.key}
          className="sz:h-px sz:bg-(color:--sz-card-rule) sz:mx-[6px] sz:my-[4px]"
        />
      ) : 'heading' in entry ? (
        <span
          key={entry.key}
          className="sz:text-[12px] sz:text-(color:--sz-card-muted) sz:px-[9px] sz:pt-[4px] sz:pb-[2px]"
        >
          {entry.heading}
        </span>
      ) : (
        <button
          key={entry.key}
          type="button"
          role="menuitem"
          onClick={entry.onClick}
          className={[
            'sz:min-h-[28px] sz:px-[9px] sz:flex sz:items-center sz:gap-[8px] sz:border-0',
            'sz:rounded-[6px] sz:font-answer sz:text-[13px] sz:text-(color:--sz-card-text) sz:text-left',
            'sz:cursor-pointer sz:hover:bg-(color:--sz-card-menu-hover)',
            entry.active ? 'sz:bg-(color:--sz-card-menu-hover)' : 'sz:bg-transparent',
          ].join(' ')}
        >
          {entry.icon && (
            <entry.icon className="sz:w-[13.5px] sz:h-[13.5px] sz:block sz:shrink-0" />
          )}
          {entry.label}
        </button>
      )
    )}
    {children}
  </div>
);

// Copies text, also on plain http pages, where the clipboard API is missing. The fallback's text
// area goes in our own shadow root, out of the page's DOM.
export const copyText = async (text: string, root: Node | null) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.cssText = 'position:fixed;opacity:0;left:0;top:0';
    (root ?? document.body).appendChild(area);
    area.select();
    const copied = document.execCommand('copy');
    area.remove();
    return copied;
  }
};

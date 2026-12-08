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

const TIP_HEIGHT = 22;

// The cards' icon buttons, named in the toolbar's tooltip: under the card, where it covers none of the
// answer, or over the button when the window ends there. The close button in the top corner has it
// right under itself (`tipBelow`).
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
  const [tip, setTip] = useState<CSSProperties | null>(null);
  const showTip = (button: HTMLElement) => {
    if (tipBelow) return setTip({ top: 30, right: 0 });
    const card = (button.closest('[role="dialog"]') ?? button).getBoundingClientRect();
    const at = button.getBoundingClientRect();
    const top = card.bottom + 4;
    setTip({
      // Toward the card's middle, so a long name stays in the window.
      ...(at.left - card.left > card.right - at.right ? { right: 0 } : { left: 0 }),
      ...(top + TIP_HEIGHT <= window.innerHeight ? { top: top - at.top } : { bottom: 30 }),
    });
  };
  return (
    <span className="sz:relative sz:flex sz:shrink-0">
      <button
        type="button"
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
        onMouseEnter={(e) => showTip(e.currentTarget)}
        onMouseLeave={() => setTip(null)}
        className={[
          'sz:w-[26px] sz:h-[26px] sz:p-0 sz:border-0 sz:rounded-[4px] sz:flex sz:items-center',
          'sz:justify-center sz:shrink-0 sz:text-ink sz:cursor-pointer sz:disabled:opacity-40',
          'sz:disabled:cursor-default sz:hover:bg-under',
          active ? 'sz:bg-picked' : 'sz:bg-transparent',
        ].join(' ')}
      >
        {children}
      </button>
      {tip && (
        <span
          role="tooltip"
          style={tip}
          className="sz:absolute sz:z-10 sz:py-[2px] sz:px-[7px] sz:bg-tip sz:rounded-[4px] sz:text-[12px] sz:leading-[1.5] sz:font-medium sz:whitespace-nowrap sz:text-white sz:pointer-events-none"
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

// A menu under the toolbar: its "more" menu, and the rewrite menu.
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
    className="sz-float sz:flex sz:flex-col sz:box-border"
  >
    {entries.map((entry) =>
      'line' in entry ? (
        <span
          key={entry.key}
          className="sz:h-px sz:bg-line sz:mx-[6px] sz:my-[4px]"
        />
      ) : 'heading' in entry ? (
        <span
          key={entry.key}
          className="sz:text-[12px] sz:font-medium sz:text-muted sz:px-[9px] sz:pt-[4px] sz:pb-[2px]"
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
            'sz:rounded-[4px] sz:font-sans sz:text-[13px] sz:text-ink sz:text-left',
            'sz:cursor-pointer sz:hover:bg-under',
            entry.active ? 'sz:bg-picked' : 'sz:bg-transparent',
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

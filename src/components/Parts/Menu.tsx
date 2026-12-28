import Hint from '@/components/Parts/Hint';
import { Popover, type PopoverProps } from 'antd';
import { type KeyboardEvent, type ReactElement, type ReactNode, useRef, useState } from 'react';

// A popover without antd's own box: the list inside draws it.
export const BARE = { body: { padding: 0, background: 'none', boxShadow: 'none' } };

// The least room between a list and the panel's sides.
const EDGE = 8;

// A list longer than this scrolls.
const MOST = 400;

// A list that would run out of the panel moves in from its side.
const alignOf = (placement: string): PopoverProps['align'] => ({
  offset: [placement.endsWith('Left') ? -EDGE : placement.endsWith('Right') ? EDGE : 0, placement.startsWith('bottom') ? 4 : -4],
  overflow: { adjustY: true, shiftX: true },
});

// What the arrows move between: not an (i), which explains itself on focus, nor a slider's stops, which
// have arrows of their own.
const ITEMS = ':is(button, [role=checkbox]):not(:disabled, [aria-disabled=true], .sz-info, .sz-slide button)';

// A button and the list it opens. `hint` names a button that is only a symbol; it is off while the
// list is open and stays off until the pointer comes back, so closing the list doesn't flash it.
// The keyboard starts in the list's search box or on what is picked, moves with the arrows, and goes
// back to the button with Escape.
const Menu = ({
  trigger,
  hint,
  placement = 'topLeft',
  className = '',
  wide,
  onOpen,
  children,
}: {
  trigger: (open: boolean) => ReactElement;
  hint?: string;
  placement?: NonNullable<PopoverProps['placement']>;
  className?: string;
  // The button is as wide as what it stands in.
  wide?: boolean;
  // Gets what the list shows ready before it opens.
  onOpen?: () => void | Promise<void>;
  children: (close: () => void, open: boolean) => ReactNode;
}) => {
  const [open, setOpen] = useState(false);
  const [hinted, setHinted] = useState(false);
  // The height of the larger side of the button, over or under it, which the list stays within.
  const [room, setRoom] = useState(MOST);
  const button = useRef<HTMLSpanElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const onKeyDown = (e: KeyboardEvent) => {
    // The arrows and Escape are the input method's while it composes a letter in a search box.
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') {
      e.stopPropagation();
      setOpen(false);
      button.current?.querySelector('button')?.focus();
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step || e.defaultPrevented) return;
    e.preventDefault();
    const items = [...list.current!.querySelectorAll<HTMLElement>(ITEMS)];
    const root = list.current!.getRootNode() as Document | ShadowRoot;
    const at = items.indexOf(root.activeElement as HTMLElement);
    // Up from the search box, which isn't one of them, goes to the last.
    items[at < 0 && step < 0 ? items.length - 1 : (at + step + items.length) % items.length]?.focus();
  };

  return (
    <Popover
      trigger="click"
      arrow={false}
      placement={placement}
      align={alignOf(placement)}
      styles={BARE}
      open={open}
      onOpenChange={async (next) => {
        setHinted(false);
        if (next) {
          await onOpen?.();
          const { top, bottom } = button.current!.getBoundingClientRect();
          setRoom(Math.max(top, window.innerHeight - bottom) - 4 - EDGE);
        }
        setOpen(next);
      }}
      afterOpenChange={(next) => {
        if (!next) return;
        const first = (which: string) => list.current?.querySelector<HTMLElement>(`${ITEMS}${which}`);
        const picked = first('[role=radio][aria-checked=true]');
        const search = list.current?.querySelector<HTMLElement>('[type=search]');
        (search ?? picked ?? first(''))?.focus();
        if (search) picked?.scrollIntoView({ block: 'nearest' });
      }}
      content={
        <div style={{ padding: `0 ${EDGE}px` }}>
          <div
            ref={list}
            onKeyDown={onKeyDown}
            className={`sz-items ${className}`}
            style={{ maxHeight: Math.min(MOST, room) }}
          >
            {children(() => setOpen(false), open)}
          </div>
        </div>
      }
    >
      {/* Where the line is short a button's words are cut, and a symbol stays whole. */}
      <span ref={button} className={`${hint ? 'sz:shrink-0' : 'sz:min-w-0'} ${wide ? 'sz:flex sz:w-full' : 'sz:inline-flex'}`}>
        {hint ? (
          <Hint
            title={hint}
            placement={placement.startsWith('bottom') ? 'bottom' : 'top'}
            open={hinted}
            onOpenChange={(next) => setHinted(next && !open)}
          >
            {trigger(open)}
          </Hint>
        ) : (
          trigger(open)
        )}
      </span>
    </Popover>
  );
};

export default Menu;

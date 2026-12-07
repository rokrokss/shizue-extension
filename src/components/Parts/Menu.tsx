import Hint from '@/components/Parts/Hint';
import { Popover, type PopoverProps } from 'antd';
import { type ReactElement, type ReactNode, useState } from 'react';

// A popover without antd's own box: the list inside draws it.
export const BARE = { body: { padding: 0, background: 'none', boxShadow: 'none' } };

// A button and the list it opens. `hint` names a button that is only a symbol; it is off while the
// list is open and stays off until the pointer comes back, so closing the list doesn't flash it.
const Menu = ({
  trigger,
  hint,
  placement = 'topLeft',
  className = '',
  onOpen,
  children,
}: {
  trigger: (open: boolean) => ReactElement;
  hint?: string;
  placement?: NonNullable<PopoverProps['placement']>;
  className?: string;
  // Gets what the list shows ready before it opens.
  onOpen?: () => void | Promise<void>;
  children: (close: () => void, open: boolean) => ReactNode;
}) => {
  const [open, setOpen] = useState(false);
  const [hinted, setHinted] = useState(false);

  return (
    <Popover
      trigger="click"
      arrow={false}
      placement={placement}
      styles={BARE}
      open={open}
      onOpenChange={async (next) => {
        setHinted(false);
        if (next) await onOpen?.();
        setOpen(next);
      }}
      content={
        <div className={`sz-items sz:max-h-[calc(100vh-140px)] ${className}`}>
          {children(() => setOpen(false), open)}
        </div>
      }
    >
      <span className="sz:inline-flex sz:min-w-0">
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

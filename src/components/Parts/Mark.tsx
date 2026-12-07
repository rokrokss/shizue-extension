import Hint from '@/components/Parts/Hint';
import Icon, { type IconName } from '@/components/Parts/Icon';
import type { TooltipProps } from 'antd';
import type { ButtonHTMLAttributes } from 'react';

// A round button with only a symbol in it, named by `label` while the pointer is over it. `hint`
// says something else there, as why it can't be pressed.
const Mark = ({
  label,
  hint,
  icon,
  iconSize = 20,
  placement,
  className = '',
  ...button
}: {
  label: string;
  hint?: string;
  icon: IconName;
  iconSize?: number;
  placement?: TooltipProps['placement'];
} & ButtonHTMLAttributes<HTMLButtonElement>) => (
  <Hint title={hint ?? label} placement={placement}>
    {/* A disabled button takes no pointer, so the hint hangs on what is around it. */}
    <span className="sz:inline-flex sz:shrink-0">
      <button
        type="button"
        aria-label={label}
        className={`sz-mark ${button.disabled ? 'sz:pointer-events-none' : ''} ${className}`}
        {...button}
      >
        <Icon name={icon} size={iconSize} />
      </button>
    </span>
  </Hint>
);

export default Mark;

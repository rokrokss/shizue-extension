import Icon, { type IconName } from '@/components/Parts/Icon';
import type { ButtonHTMLAttributes } from 'react';

// A button of a screen's head: a symbol with its name under it.
const HeadMark = ({
  label,
  icon,
  ...button
}: {
  label: string;
  icon: IconName;
} & ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" className="sz-head-mark" {...button}>
    <Icon name={icon} />
    <span>{label}</span>
  </button>
);

export default HeadMark;

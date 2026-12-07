import Menu from '@/components/Parts/Menu';
import Value, { Arrow } from '@/components/Parts/Value';
import type { PopoverProps } from 'antd';

export type PickOption<T extends string> = {
  value: T;
  label: string;
  // Said after the name, as a language's own name for itself.
  desc?: string;
  disabled?: boolean;
};

export type PickProps<T extends string> = {
  // What is picked; the button is read out with it.
  label: string;
  // None when what was picked isn't in the list.
  value: T | undefined;
  options: PickOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  // A card of its own with the value as its words, for a screen that asks for this one thing.
  wide?: boolean;
  placement?: PopoverProps['placement'];
};

// One of a list: the picked one as a value, which opens the list.
function Pick<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  wide,
  placement = wide ? 'bottom' : 'bottomRight',
}: PickProps<T>) {
  // Nothing to pick from, as with a local server that has no models.
  const off = disabled || options.length === 0;
  const picked = options.find((option) => option.value === value)?.label ?? label;

  return (
    <Menu
      placement={placement}
      wide={wide}
      className={wide ? 'sz:w-[min(320px,calc(100vw-32px))]' : 'sz:min-w-[160px] sz:max-w-[300px]'}
      trigger={(open) =>
        wide ? (
          <button
            type="button"
            aria-haspopup="true"
            aria-expanded={open}
            aria-label={`${label}: ${picked}`}
            disabled={off}
            className="sz-card sz-pick"
          >
            <span className="sz:flex-1 sz:min-w-0">{picked}</span>
            <Arrow />
          </button>
        ) : (
          <Value open={open} aria-label={`${label}: ${picked}`} disabled={off}>
            {picked}
          </Value>
        )
      }
    >
      {(close) => (
        <div role="radiogroup" aria-label={label}>
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={option.value === value}
              disabled={option.disabled}
              className={`sz-item ${option.value === value ? 'sz-item-picked' : ''}`}
              onClick={() => {
                onChange(option.value);
                close();
              }}
            >
              <span>
                {option.label}
                {option.desc && option.desc !== option.label ? (
                  <span className="sz:ml-[6px] sz:text-[12px] sz:text-muted">{option.desc}</span>
                ) : null}
              </span>
            </button>
          ))}
        </div>
      )}
    </Menu>
  );
}

export default Pick;

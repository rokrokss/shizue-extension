import Icon from '@/components/Parts/Icon';
import Menu from '@/components/Parts/Menu';
import Value, { Arrow } from '@/components/Parts/Value';
import type { PopoverProps } from 'antd';
import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';

export type PickOption<T extends string> = {
  value: T;
  label: string;
  // Said after the name, as a language's own name for itself.
  desc?: string;
  disabled?: boolean;
  // Goes on to add one to the list: under a line, with a plus.
  adds?: boolean;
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
  // What the box over a long list says, which finds options by their name and desc.
  search?: string;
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
  search,
}: PickProps<T>) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  // Nothing to pick from, as with a local server that has no models.
  const off = disabled || options.length === 0;
  const picked = options.find((option) => option.value === value)?.label ?? label;
  const sought = query.trim().toLowerCase();
  const shown = sought
    ? options.filter((option) =>
        `${option.label}\n${option.desc ?? ''}`.toLowerCase().includes(sought)
      )
    : options;

  return (
    <Menu
      placement={placement}
      wide={wide}
      className={
        wide
          ? 'sz:w-[min(320px,calc(100vw-32px))]'
          : search
            ? 'sz:w-[260px]'
            : 'sz:min-w-[160px] sz:max-w-[300px]'
      }
      onOpen={() => setQuery('')}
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
          {search ? (
            <div className="sz:sticky sz:top-0 sz:z-1 sz:pb-[4px] sz:bg-surface">
              <input
                type="search"
                value={query}
                aria-label={search}
                placeholder={search}
                className="sz-typed"
                onChange={(e) => {
                  setQuery(e.target.value);
                  e.target.closest('.sz-items')!.scrollTop = 0;
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' || e.nativeEvent.isComposing || !sought || !shown[0])
                    return;
                  onChange(shown[0].value);
                  close();
                }}
              />
            </div>
          ) : null}
          {shown.length === 0 && search ? (
            <div className="sz-item sz:text-muted">{t('memo.noSearchResults')}</div>
          ) : null}
          {shown.map((option) => (
            <Fragment key={option.value}>
              {option.adds ? <div className="sz-apart" /> : null}
              <button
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
                {option.adds ? <Icon name="plus" size={16} /> : null}
                <span>
                  {option.label}
                  {option.desc && option.desc !== option.label ? (
                    <span className="sz:ml-[6px] sz:text-[12px] sz:text-muted">{option.desc}</span>
                  ) : null}
                </span>
              </button>
            </Fragment>
          ))}
        </div>
      )}
    </Menu>
  );
}

export default Pick;

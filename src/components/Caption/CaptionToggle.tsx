import RabbitIcon from '@/assets/icons/selection/rabbit.svg?react';
import Icon from '@/components/Parts/Icon';
import { BARE } from '@/components/Parts/Menu';
import { TIP } from '@/config/antdTheme';
import type { Language } from '@/hooks/language';
import type { CaptionAutoActivate, CaptionDisplayMode, CaptionStyle } from '@/hooks/layout';
import { languageCodeToLanguage, languageOptions } from '@/lib/language';
import { Dropdown, InputNumber, type InputNumberProps, Popover, Tooltip } from 'antd';
import { TFunction } from 'i18next';
import { Fragment, type MouseEvent, type ReactNode, type RefObject, useRef, useState } from 'react';

// The caption button and menu shared by every player's controls, so all sites look and behave the
// same. Each site supplies its own menu rows and actions. Over a video the menu is dark, whichever
// look the user picked.

const ROW =
  'sz:flex sz:items-center sz:gap-[12px] sz:min-h-[32px] sz:px-[10px] sz:py-[4px] sz:leading-[18px] sz:cursor-default';

export const CaptionMenuTitle = ({ label }: { label: string }) => (
  <>
    <div className={`${ROW} sz:gap-[8px]`}>
      <RabbitIcon className="sz:w-[14px] sz:h-[14px] sz:shrink-0" />
      <b className="sz:font-semibold">{label}</b>
    </div>
    <div className="sz-apart" />
  </>
);

// A label on the left and a control (a switch, a number) on the right.
export const CaptionMenuRow = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className={ROW}>
    <span className="sz:flex-1 sz:min-w-0">{label}</span>
    {children}
  </div>
);

export const CaptionMenuNumber = (props: InputNumberProps<number>) => (
  <InputNumber<number>
    size="small"
    className="sz:w-[64px] sz:[&_input]:text-right sz:[&_input]:tabular-nums"
    {...props}
  />
);

// What has to be known before captions can start, above the buttons or in their place. It is as wide
// as the rows make the menu, rather than making the menu wider.
export const CaptionMenuNote = ({ children }: { children: ReactNode }) => (
  <div className="sz:w-0 sz:min-w-full sz:px-[10px] sz:py-[6px] sz:text-muted">{children}</div>
);

type ButtonClick = (e: MouseEvent<HTMLButtonElement>) => void;

// Both, always: pressing the first again while captions are on starts them in the language just
// picked.
export const CaptionMenuButtons = ({
  activateLabel,
  deactivateLabel,
  onActivate,
  onDeactivate,
}: {
  activateLabel: string;
  deactivateLabel: string;
  onActivate: ButtonClick;
  onDeactivate: ButtonClick;
}) => (
  <div className="sz:flex sz:gap-[8px] sz:p-[4px]">
    <button type="button" className="sz-filled sz:flex-1" onClick={onActivate}>
      {activateLabel}
    </button>
    <button type="button" className="sz-quiet sz:flex-1" onClick={onDeactivate}>
      {deactivateLabel}
    </button>
  </div>
);

const option = (value: string, label: string) => ({ value, label, desc: label });

// The choices of how captions show and look, the same in every site's menu.
export const captionDisplayOptions = (t: TFunction) =>
  (['translation', 'bilingual', 'translationFirst', 'original'] satisfies CaptionDisplayMode[]).map((value) =>
    option(value, t(`caption.display.${value}`))
  );

export const captionStyleOptions = (t: TFunction) =>
  (['default', 'translucent', 'outline', 'yellow', 'mintTranslucent'] satisfies CaptionStyle[]).map((value) =>
    option(value, t(`caption.style.${value}`))
  );

// Whether auto-activate turns captions on for a video spoken in this language (YouTube's or
// Netflix's code). A language the app doesn't list still counts as one other than the target.
export const autoActivates = (rule: CaptionAutoActivate, languageCode: string | null, target: Language) => {
  if (rule === 'off' || !languageCode) return false;
  const language = languageCodeToLanguage(languageCode);
  if (language === target) return false;
  return rule === 'other' || rule === language;
};

export const autoActivateOptions = (t: TFunction, target: Language) => [
  option('off', t('youtube.autoActivateOff')),
  option('other', t('youtube.autoActivateOtherLanguages')),
  ...languageOptions(t).filter((language) => language.value !== target),
];

export const autoActivateLabel = (t: TFunction, rule: CaptionAutoActivate) =>
  rule === 'off'
    ? t('youtube.autoActivateOff')
    : rule === 'other'
      ? t('youtube.autoActivateOtherLanguages')
      : t(`language.${rule.split('_')[0]}`);

// No taller than a small frame (an embedded YouTube player) shows.
const LIST_MAX_HEIGHT = 170;
// The menu's and the list's edge and padding, so that the list ends level with its row.
const FRAME = 5;

// A row whose value opens a list beside the menu, to the right unless `side` says left, or below the
// row where there's no room beside the menu. There it covers the menu, so it opens on a click rather
// than on hover, and stays inside the page. The arrow points where the list opens.
export const CaptionMenuLanguageRow = ({
  label,
  valueLabel,
  options,
  open,
  onOpenChange,
  onSelect,
  side = 'right',
}: {
  label: string;
  valueLabel: string;
  options: { value: string; label: string; desc: string }[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (value: string) => void;
  side?: 'left' | 'right' | 'below';
}) => {
  // Beside the menu the list grows up from its row. Near the menu's top that would take it above the
  // menu, where the site's own bar (YouTube's search bar) covers it, so there it grows down instead.
  const rowRef = useRef<HTMLDivElement>(null);
  const [growsDown, setGrowsDown] = useState(false);
  const handleOpenChange = (next: boolean) => {
    const row = rowRef.current;
    const menu = row?.closest('.sz-dropdown-caption-menu');
    if (next && row && menu) {
      setGrowsDown(
        row.getBoundingClientRect().bottom - menu.getBoundingClientRect().top < LIST_MAX_HEIGHT
      );
    }
    onOpenChange(next);
  };

  return (
    <Popover
      placement={
        side === 'below'
          ? 'bottom'
          : `${side === 'left' ? 'left' : 'right'}${growsDown ? 'Top' : 'Bottom'}`
      }
      trigger={side === 'below' ? 'click' : 'hover'}
      styles={{
        body: {
          ...BARE.body,
          ...(side === 'below'
            ? {}
            : {
                transform: `translateY(${growsDown ? -FRAME : FRAME}px)`,
                // On both sides: with no room on its own side, the list opens on the other.
                margin: `0 ${FRAME * 2}px`,
              }),
        },
      }}
      arrow={false}
      open={open}
      onOpenChange={handleOpenChange}
      content={
        <div
          className="sz-items sz:scrollbar-visible sz:[scrollbar-width:auto]"
          style={{ maxHeight: `min(${LIST_MAX_HEIGHT}px, calc(100vh - 16px))` }}
        >
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-current={option.label === valueLabel || undefined}
              className={`sz-item sz:min-h-[32px] ${option.label === valueLabel ? 'sz-item-picked' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(option.value);
                onOpenChange(false);
              }}
            >
              <span>
                {option.label}
                {option.label !== option.desc && (
                  <span className="sz:ml-[6px] sz:text-[12px] sz:text-muted">{option.desc}</span>
                )}
              </span>
            </button>
          ))}
        </div>
      }
    >
      <div
        ref={rowRef}
        className={`${ROW} sz:rounded-[4px] ${open ? 'sz:bg-under' : ''} ${side === 'below' ? 'sz:cursor-pointer' : ''}`}
      >
        {/* The value is cut before the label takes a second line. */}
        <span className="sz:shrink-0 sz:max-w-[65%]">{label}</span>
        <span className="sz:flex sz:flex-1 sz:items-center sz:justify-end sz:gap-[4px] sz:min-w-0 sz:text-muted">
          {side === 'left' && <Icon name="back" size={14} />}
          <span className="sz:min-w-0 sz:truncate">{valueLabel}</span>
          {side !== 'left' && <Icon name={side === 'below' ? 'down' : 'next'} size={14} />}
        </span>
      </div>
    </Popover>
  );
};

type CaptionToggleProps = {
  className: string;
  triggerRef: RefObject<HTMLDivElement | null>;
  tooltip: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: { key: string; label: ReactNode }[];
  // Replaces the activate/deactivate buttons, e.g. with a consent prompt.
  footer?: ReactNode;
  activateLabel: string;
  deactivateLabel: string;
  onActivate: ButtonClick;
  onDeactivate: ButtonClick;
  isLoading: boolean;
  isActivated: boolean;
  // Netflix sizes the icon like its own controls; YouTube and Twitch keep 24px.
  iconSize?: string;
  // Where the page around the controls would clip the menu, its rows scroll within this height.
  menuMaxHeight?: number;
  // Where the bar under an activated icon starts, from the top of the icon's own box (whose middle
  // is the icon's); by default 10% above the bottom of the controls.
  underlineTop?: string;
  // How far the name stands over the button; YouTube's own names stand closer.
  tooltipGap?: string;
};

export const CaptionToggle = ({
  className,
  triggerRef,
  tooltip,
  open,
  onOpenChange,
  items,
  footer,
  activateLabel,
  deactivateLabel,
  onActivate,
  onDeactivate,
  isLoading,
  isActivated,
  iconSize = '24px',
  underlineTop,
  tooltipGap = '27px',
  menuMaxHeight,
}: CaptionToggleProps) => (
  <div className={className} ref={triggerRef}>
    <Tooltip
      placement="top"
      title={tooltip}
      arrow={false}
      styles={{
        body: {
          color: '#ffffff',
          backgroundColor: TIP,
          fontSize: '13px',
          lineHeight: '18px',
          fontWeight: 500,
          minHeight: 0,
          // Over the player's controls, whose height the button has.
          marginBottom: tooltipGap,
          padding: '3px 8px',
          display: open ? 'none' : 'block',
        },
      }}
    >
      <Dropdown
        placement="top"
        trigger={['click']}
        overlayStyle={{
          paddingBottom: '24px',
        }}
        open={open}
        onOpenChange={onOpenChange}
        // A closed menu is not drawn again, so a row's list that was open would never hear to close.
        destroyOnHidden
        popupRender={() => (
          <div
            className="sz-dropdown-caption-menu sz-items sz:w-max sz:min-w-[280px] sz:max-w-[340px] sz:overflow-visible"
            onClick={(e) => e.stopPropagation()}
          >
            <div style={menuMaxHeight ? { maxHeight: menuMaxHeight, overflowY: 'auto' } : undefined}>
              {items.map(({ key, label }) => (
                <Fragment key={key}>{label}</Fragment>
              ))}
            </div>
            <div className="sz-apart" />
            {footer ?? (
              <CaptionMenuButtons
                activateLabel={activateLabel}
                deactivateLabel={deactivateLabel}
                onActivate={onActivate}
                onDeactivate={onDeactivate}
              />
            )}
          </div>
        )}
      >
        <div
          className="sz:flex sz:justify-center sz:items-center sz:h-full sz:px-3 sz:text-white sz:cursor-pointer"
          style={underlineTop ? { position: 'relative' } : undefined}
        >
          <span className="sz:flex" style={{ width: iconSize, height: iconSize }}>
            {isLoading ? (
              <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" className="sz:w-full sz:h-full sz:animate-spin">
                <circle cx="12" cy="12" r="8.5" opacity={0.3} />
                <path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5" />
              </svg>
            ) : (
              <Icon name="book" size="100%" />
            )}
          </span>
          <div
            className="sz:bg-mint"
            style={{
              position: 'absolute',
              borderRadius: '1px',
              height: '3px',
              width: isActivated ? iconSize : 0,
              ...(underlineTop ? { top: underlineTop } : { bottom: '10%' }),
              transition: 'width 0.5s ease-in-out',
            }}
          />
        </div>
      </Dropdown>
    </Tooltip>
  </div>
);

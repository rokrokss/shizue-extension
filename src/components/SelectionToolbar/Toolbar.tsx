import RabbitIcon from '@/assets/icons/selection/rabbit.svg?react';
import { keepSelection, TOP } from '@/components/SelectionToolbar/parts';
import { ComponentType, ReactNode, SVGProps, useState } from 'react';
import { useTranslation } from 'react-i18next';

export type ToolbarButton =
  | {
      key: string;
      label: string;
      icon: ComponentType<SVGProps<SVGSVGElement>>;
      onClick: () => void;
      active?: boolean;
    }
  | { sep: true; key: string };

export const TOOLBAR_HEIGHT = 32;

// The toolbar's width, to place it before it is drawn: the rabbit and borders, 26 px a button
// and 7 a line.
export const toolbarWidth = (buttons: ToolbarButton[]) =>
  39 + buttons.reduce((width, b) => width + ('sep' in b ? 7 : 26), 0);

// A row in the cards' style: the rabbit, which opens the side panel, and icons only, since labels run long in many languages,
// with each name in a tooltip, as compact as Sider's.
// Pixel icons are drawn at 1.5 times their grid, whole device pixels on a Retina screen. A menu opened from it (more, rewrite) hangs under or over it.
const Toolbar = ({
  buttons,
  left,
  top,
  menu,
  menuAbove,
  onOpenPanel,
}: {
  buttons: ToolbarButton[];
  left: number;
  top: number;
  menu: ReactNode;
  menuAbove: boolean;
  onOpenPanel: () => void;
}) => {
  const { t } = useTranslation();
  const [hovered, setHovered] = useState<string | null>(null);
  const tip = (key: string, label: string) =>
    hovered === key &&
    !menu && (
      <span
        role="tooltip"
        className="sz:absolute sz:top-[32px] sz:left-1/2 sz:-translate-x-1/2 sz:py-[2px] sz:px-[7px] sz:bg-tip sz:rounded-[4px] sz:text-[12px] sz:font-medium sz:whitespace-nowrap sz:text-white sz:pointer-events-none"
      >
        {label}
      </span>
    );

  return (
    <div
      onMouseDown={keepSelection}
      style={{ position: 'fixed', left, top, zIndex: TOP }}
      className="sz:font-sans sz:text-[14px] sz:leading-[1.5] sz:text-ink"
    >
      <div
        role="toolbar"
        aria-label={t('selectionToolbar.toolbar')}
        style={{ height: TOOLBAR_HEIGHT }}
        className="sz-float sz:inline-flex sz:items-center sz:p-0 sz:pr-[3px] sz:whitespace-nowrap sz:box-border"
      >
        <span className="sz:relative sz:w-[32px] sz:self-stretch sz:mr-[2px] sz:flex sz:border-0 sz:border-r sz:border-solid sz:border-line">
          <button
            type="button"
            aria-label={t('selectionToolbar.openPanel')}
            onClick={onOpenPanel}
            onMouseEnter={() => setHovered('rabbit')}
            onMouseLeave={() => setHovered(null)}
            className="sz:flex-1 sz:p-0 sz:border-0 sz:rounded-l-[7px] sz:flex sz:items-center sz:justify-center sz:bg-transparent sz:hover:bg-under sz:cursor-pointer"
          >
            <RabbitIcon className="sz:w-[16px] sz:h-[16px] sz:block" />
          </button>
          {tip('rabbit', t('selectionToolbar.openPanel'))}
        </span>
        {buttons.map((button) =>
          'sep' in button ? (
            <span
              key={button.key}
              className="sz:w-px sz:h-[14px] sz:bg-line sz:mx-[3px]"
            />
          ) : (
            <span key={button.key} className="sz:relative sz:flex">
              <button
                type="button"
                aria-label={button.label}
                onClick={button.onClick}
                onMouseEnter={() => setHovered(button.key)}
                onMouseLeave={() => setHovered(null)}
                className={[
                  'sz:w-[26px] sz:h-[26px] sz:p-0 sz:border-0 sz:rounded-[4px] sz:flex sz:items-center',
                  'sz:justify-center sz:cursor-pointer',
                  button.active
                    ? 'sz:bg-picked sz:text-on-picked'
                    : 'sz:bg-transparent sz:text-ink sz:hover:bg-under',
                ].join(' ')}
              >
                <button.icon className="sz:w-[16.5px] sz:h-[16.5px] sz:block" />
              </button>
              {tip(button.key, button.label)}
            </span>
          )
        )}
      </div>
      {menu && (
        <div
          className="sz:absolute sz:left-[3px]"
          style={menuAbove ? { bottom: TOOLBAR_HEIGHT + 6 } : { top: TOOLBAR_HEIGHT + 6 }}
        >
          {menu}
        </div>
      )}
    </div>
  );
};

export default Toolbar;

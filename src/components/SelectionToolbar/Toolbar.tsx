import RabbitIcon from '@/assets/icons/selection/rabbit.svg?react';
import { INVERT, keepSelection, POPOVER, TOP } from '@/components/SelectionToolbar/parts';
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

export const TOOLBAR_HEIGHT = 40;

// The toolbar's width, to place it before it is drawn: the rabbit and borders, 32 px a button
// and 7 a line.
export const toolbarWidth = (buttons: ToolbarButton[]) =>
  50 + buttons.reduce((width, b) => width + ('sep' in b ? 7 : 32), 0);

// A row in the cards' white style: icons only, since labels run long in many languages,
// with each name in a tooltip. A menu opened from it (more, rewrite) hangs under or over it.
const Toolbar = ({
  buttons,
  left,
  top,
  dark,
  menu,
  menuAbove,
}: {
  buttons: ToolbarButton[];
  left: number;
  top: number;
  dark: boolean;
  menu: ReactNode;
  menuAbove: boolean;
}) => {
  const { t } = useTranslation();
  const [hovered, setHovered] = useState<string | null>(null);

  return (
    <div
      onMouseDown={keepSelection}
      style={{ position: 'fixed', left, top, zIndex: TOP, filter: dark ? INVERT : 'none' }}
      className="sz:font-ycom sz:text-[13px] sz:leading-[1.5] sz:text-[#1f1f1f]"
    >
      <div
        role="toolbar"
        aria-label={t('selectionToolbar.toolbar')}
        style={{ height: TOOLBAR_HEIGHT }}
        className={`${POPOVER} sz:inline-flex sz:items-center sz:pr-[4px] sz:border sz:border-solid sz:border-[#e6ecea] sz:whitespace-nowrap sz:box-border`}
      >
        {/* The rabbit on the cards' mint header color. */}
        <span className="sz:w-[40px] sz:self-stretch sz:mr-[4px] sz:rounded-l-[9px] sz:flex sz:items-center sz:justify-center sz:bg-[#effcf9] sz:border-0 sz:border-r sz:border-solid sz:border-[#d5f2ed]">
          <RabbitIcon
            className="sz:w-[18px] sz:h-[18px] sz:block"
            style={{ filter: dark ? INVERT : 'none' }}
          />
        </span>
        {buttons.map((button) =>
          'sep' in button ? (
            <span key={button.key} className="sz:w-px sz:h-[18px] sz:bg-[#e5e5e5] sz:mx-[3px]" />
          ) : (
            <span key={button.key} className="sz:relative sz:flex">
              <button
                type="button"
                aria-label={button.label}
                onClick={button.onClick}
                onMouseEnter={() => setHovered(button.key)}
                onMouseLeave={() => setHovered(null)}
                className={[
                  'sz:w-[32px] sz:h-[32px] sz:p-0 sz:border-0 sz:rounded-[7px] sz:flex sz:items-center',
                  'sz:justify-center sz:cursor-pointer sz:hover:bg-[#e6f7f4]',
                  button.active
                    ? 'sz:bg-[#e6f7f4] sz:text-[#0d6e63]'
                    : 'sz:bg-transparent sz:text-[#1f1f1f]',
                ].join(' ')}
              >
                <button.icon className="sz:w-[22px] sz:h-[22px] sz:block" />
              </button>
              {hovered === button.key && !menu && (
                <span
                  role="tooltip"
                  className="sz:absolute sz:top-[38px] sz:left-1/2 sz:-translate-x-1/2 sz:py-[3px] sz:px-[8px] sz:bg-white sz:rounded-[6px] sz:shadow-[0_2px_10px_rgba(0,0,0,0.15)] sz:text-[12px] sz:whitespace-nowrap sz:text-black sz:pointer-events-none"
                >
                  {button.label}
                </span>
              )}
            </span>
          )
        )}
      </div>
      {menu && (
        <div
          className="sz:absolute sz:left-[3px]"
          style={menuAbove ? { bottom: TOOLBAR_HEIGHT + 8 } : { top: TOOLBAR_HEIGHT + 8 }}
        >
          {menu}
        </div>
      )}
    </div>
  );
};

export default Toolbar;

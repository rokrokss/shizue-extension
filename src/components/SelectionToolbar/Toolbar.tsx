import RabbitIcon from '@/assets/icons/selection/rabbit.svg?react';
import { INVERT, keepSelection, TOP } from '@/components/SelectionToolbar/parts';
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

// A row in the cards' white style: icons only, since labels run long in many languages,
// with each name in a tooltip, as compact as Sider's.
// Pixel icons are drawn at 1.5 times their grid, whole device pixels on a Retina screen. A menu opened from it (more, rewrite) hangs under or over it.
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
      className="sz:font-answer sz:text-[14px] sz:leading-[1.5] sz:text-[#1f1f1f]"
    >
      <div
        role="toolbar"
        aria-label={t('selectionToolbar.toolbar')}
        style={{ height: TOOLBAR_HEIGHT }}
        className={`sz:bg-white sz:rounded-[8px] sz:shadow-[0_8px_24px_-6px_rgba(0,0,0,0.18),0_2px_5px_rgba(0,0,0,0.06)] sz:inline-flex sz:items-center sz:pr-[3px] sz:border sz:border-solid sz:border-[#e6ecea] sz:whitespace-nowrap sz:box-border`}
      >
        {/* The rabbit on the cards' mint header color. */}
        <span className="sz:w-[32px] sz:self-stretch sz:mr-[2px] sz:rounded-l-[7px] sz:flex sz:items-center sz:justify-center sz:bg-[#effcf9] sz:border-0 sz:border-r sz:border-solid sz:border-[#d5f2ed]">
          <RabbitIcon
            className="sz:w-[16px] sz:h-[16px] sz:block"
            style={{ filter: dark ? INVERT : 'none' }}
          />
        </span>
        {buttons.map((button) =>
          'sep' in button ? (
            <span key={button.key} className="sz:w-px sz:h-[14px] sz:bg-[#e5e5e5] sz:mx-[3px]" />
          ) : (
            <span key={button.key} className="sz:relative sz:flex">
              <button
                type="button"
                aria-label={button.label}
                onClick={button.onClick}
                onMouseEnter={() => setHovered(button.key)}
                onMouseLeave={() => setHovered(null)}
                className={[
                  'sz:w-[26px] sz:h-[26px] sz:p-0 sz:border-0 sz:rounded-[6px] sz:flex sz:items-center',
                  'sz:justify-center sz:cursor-pointer sz:hover:bg-[#e6f7f4]',
                  button.active
                    ? 'sz:bg-[#e6f7f4] sz:text-[#0d6e63]'
                    : 'sz:bg-transparent sz:text-[#1f1f1f]',
                ].join(' ')}
              >
                <button.icon className="sz:w-[16.5px] sz:h-[16.5px] sz:block" />
              </button>
              {hovered === button.key && !menu && (
                // Dark mode has the toggle's dark tooltip (Toggle/OverlayMenuItem), inverted back
                // as the rabbit is, so the toolbar's inversion doesn't turn it light.
                <span
                  role="tooltip"
                  style={{ filter: dark ? INVERT : 'none' }}
                  className={`sz:absolute sz:top-[32px] sz:left-1/2 sz:-translate-x-1/2 sz:py-[2px] sz:px-[7px] sz:rounded-[5px] sz:shadow-[0_2px_10px_rgba(0,0,0,0.15)] sz:text-[12px] sz:whitespace-nowrap sz:pointer-events-none ${
                    dark ? 'sz:bg-[#505362] sz:text-white' : 'sz:bg-white sz:text-black'
                  }`}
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
          style={menuAbove ? { bottom: TOOLBAR_HEIGHT + 6 } : { top: TOOLBAR_HEIGHT + 6 }}
        >
          {menu}
        </div>
      )}
    </div>
  );
};

export default Toolbar;

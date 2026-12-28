import { VALUES } from '@/config/values';
import type { Theme } from '@/hooks/layout';
import { theme, type ThemeConfig } from 'antd';

// As --font-sans in assets/theme.css.
export const SANS = `'Shizue Pretendard', ui-sans-serif, system-ui, sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol', 'Noto Color Emoji'`;

// As --color-tip in assets/theme.css.
export const TIP = '#505362';

// antd's components drawn with the apps' values. Trouble is told in words: no red, no yellow.
export const antdTheme = (look: Theme): ThemeConfig => {
  const v = VALUES[look];
  const over = `0 8px 24px ${look === 'dark' ? 'rgb(0 0 0 / 40%)' : 'rgb(17 17 17 / 12%)'}`;
  const under = `color-mix(in srgb, ${v.mint} 8%, ${v.surface})`;
  return {
    algorithm: look === 'dark' ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      fontFamily: SANS,
      fontSize: 13,
      borderRadius: 4,
      borderRadiusLG: 8,
      controlHeight: 32,
      colorPrimary: v.mint,
      colorPrimaryHover: v.mint,
      colorPrimaryActive: v.mint,
      colorInfo: v.mint,
      colorSuccess: v.mint,
      colorWarning: v.ink,
      colorError: v.ink,
      colorLink: v.action,
      colorLinkHover: v.action,
      colorLinkActive: v.action,
      colorText: v.ink,
      colorTextHeading: v.ink,
      colorTextSecondary: v.muted,
      colorTextTertiary: v.muted,
      colorTextDescription: v.muted,
      colorTextPlaceholder: v.muted,
      colorTextLightSolid: v.onInk,
      colorIcon: v.muted,
      colorIconHover: v.ink,
      colorBgContainer: v.surface,
      colorBgElevated: v.surface,
      colorBgLayout: v.paper,
      colorBorder: v.edge,
      colorBorderSecondary: v.line,
      colorSplit: v.line,
      controlItemBgHover: under,
      controlItemBgActive: v.picked,
      controlItemBgActiveHover: v.picked,
      controlOutline: 'transparent',
      boxShadow: over,
      boxShadowSecondary: over,
    },
    components: {
      Button: {
        paddingInline: 10,
        primaryColor: v.onInk,
        primaryShadow: 'none',
        defaultShadow: 'none',
        dangerShadow: 'none',
        defaultHoverColor: v.ink,
        defaultHoverBorderColor: v.ink,
        defaultHoverBg: v.surface,
        defaultActiveColor: v.ink,
        defaultActiveBorderColor: v.ink,
        defaultActiveBg: v.surface,
        textHoverBg: under,
      },
      Select: { optionSelectedBg: v.picked, optionSelectedColor: v.onPicked, optionSelectedFontWeight: 400 },
      Tooltip: { colorBgSpotlight: TIP, colorTextLightSolid: '#ffffff', fontSize: 12 },
    },
  };
};

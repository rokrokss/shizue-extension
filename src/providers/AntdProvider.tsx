import { antdTheme } from '@/config/antdTheme';
import { type Theme, useThemeValue } from '@/hooks/layout';
import { debugLog } from '@/logs';
import { StyleContext } from '@ant-design/cssinjs';
import { ConfigProvider } from 'antd';
import { type ReactNode, useContext, useEffect, useLayoutEffect } from 'react';

// `look` is for what stands over a video: dark, whichever look the user picked.
const AntdProvider = ({ children, look }: { children: ReactNode; look?: Theme }) => {
  const picked = useThemeValue();
  const themeValue = look ?? picked;
  const { container } = useContext(StyleContext);

  useEffect(() => {
    debugLog('theme: ', themeValue);
  }, [themeValue]);

  // Which look assets/values.css gives a shadow root. public/panel-theme.js tells the side panel.
  useLayoutEffect(() => {
    if (container instanceof ShadowRoot) container.host.setAttribute('data-sz-look', themeValue);
  }, [container, themeValue]);

  return (
    <ConfigProvider prefixCls="sz-ant-" iconPrefixCls="sz-ant-icon-" theme={antdTheme(themeValue)}>
      {children}
    </ConfigProvider>
  );
};

export default AntdProvider;

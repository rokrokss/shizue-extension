import { useThemeValue } from '@/hooks/layout';
import {
  type SelectionToolbarMode,
  type SelectionToolbarScope,
  useSelectionToolbar,
  useSelectionToolbarHiddenSites,
  useSelectionToolbarMode,
  useSelectionToolbarScope,
  useSelectionWriteLanguage,
} from '@/hooks/selectionToolbar';
import type { Language } from '@/hooks/language';
import { languageOptions } from '@/lib/language';
import { Button, Select, Switch } from 'antd';
import { useTranslation } from 'react-i18next';

// The selection toolbar's settings: in the side panel's settings, and in the toolbar's own menu,
// where the dropdowns open inside its popover (`popupContainer`) to stay above the page.
const SelectionToolbarSettings = ({
  popupContainer,
}: {
  popupContainer?: (trigger: HTMLElement) => HTMLElement;
}) => {
  const { t } = useTranslation();
  const theme = useThemeValue();
  const [enabled, setEnabled] = useSelectionToolbar();
  const [mode, setMode] = useSelectionToolbarMode();
  const [scope, setScope] = useSelectionToolbarScope();
  const [writeLanguage, setWriteLanguage] = useSelectionWriteLanguage();
  const [hiddenSites, setHiddenSites] = useSelectionToolbarHiddenSites();
  const text = theme == 'dark' ? 'sz:text-gray-200' : 'sz:text-gray-800';
  const row = `sz:flex sz:flex-row sz:items-center sz:justify-between sz:gap-3 sz:w-full sz:text-[14px] ${text}`;

  return (
    <div className="sz:flex sz:flex-col sz:items-center sz:gap-3 sz:w-full sz:max-w-[340px] sz:font-ycom">
      <div className={`sz:text-[16px] sz:leading-[16px] ${text}`}>
        {t('selectionToolbar.settingsTitle')}
      </div>
      <label className={row}>
        <span>{t('selectionToolbar.enabled')}</span>
        <Switch size="small" checked={enabled} onChange={setEnabled} />
      </label>
      <div className={row}>
        <span>{t('selectionToolbar.mode')}</span>
        <Select<SelectionToolbarMode>
          value={mode}
          onChange={setMode}
          popupMatchSelectWidth={false}
          disabled={!enabled}
          getPopupContainer={popupContainer}
          className="sz:font-ycom sz:w-44"
          options={(['button', 'toolbar', 'alt'] as const).map((value) => ({
            value,
            label: t(`selectionToolbar.modes.${value}`),
            className: 'sz:font-ycom',
          }))}
        />
      </div>
      <div className={row}>
        <span>{t('selectionToolbar.scope')}</span>
        <Select<SelectionToolbarScope>
          value={scope}
          onChange={setScope}
          disabled={!enabled}
          getPopupContainer={popupContainer}
          className="sz:font-ycom sz:w-44"
          options={(['all', 'reading', 'writing'] as const).map((value) => ({
            value,
            label: t(`selectionToolbar.scopes.${value}`),
            className: 'sz:font-ycom',
          }))}
        />
      </div>
      <div className={row}>
        <span>{t('selectionToolbar.writeLanguage')}</span>
        <Select<Language>
          value={writeLanguage}
          onChange={setWriteLanguage}
          disabled={!enabled}
          getPopupContainer={popupContainer}
          className="sz:font-ycom sz:w-44"
          options={languageOptions(t).map((option) => ({
            value: option.value as Language,
            label: option.label,
            className: 'sz:font-ycom',
          }))}
        />
      </div>
      {hiddenSites.length > 0 && (
        <div className="sz:flex sz:flex-col sz:gap-1 sz:w-full">
          <div className={`sz:text-[14px] ${text}`}>{t('selectionToolbar.hiddenSites')}</div>
          <div
            className={`sz:flex sz:flex-col sz:rounded-lg sz:border sz:border-solid sz:max-h-[125px] sz:overflow-auto ${
              theme == 'dark' ? 'sz:border-[#333]' : 'sz:border-[#e5e5e5]'
            }`}
          >
            {hiddenSites.map((site) => (
              <div
                key={site}
                className={`sz:flex sz:flex-row sz:items-center sz:justify-between sz:px-3 sz:py-[6px] sz:text-[13px] ${text}`}
              >
                <span className="sz:truncate">{site}</span>
                <Button
                  type="dashed"
                  size="small"
                  className="sz:text-[12px] sz:font-ycom"
                  onClick={() => setHiddenSites(hiddenSites.filter((s) => s !== site))}
                >
                  {t('layout.restore')}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default SelectionToolbarSettings;

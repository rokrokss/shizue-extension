import { useThemeValue } from '@/hooks/layout';
import { useModelOptions, useTranslateModel } from '@/hooks/models';
import {
  type SelectionToolbarMode,
  type SelectionToolbarScope,
  useSelectionToolbar,
  useSelectionToolbarAltUnit,
  useSelectionToolbarHiddenSites,
  useSelectionToolbarMode,
  useSelectionToolbarScope,
  useSelectionWriteLanguage,
} from '@/hooks/selectionToolbar';
import { type Language, useTranslateTargetLanguage } from '@/hooks/language';
import { languageOptions } from '@/lib/language';
import type { TranslateModel } from '@/lib/modelRegistry';
import type { TextUnit } from '@/lib/textAtPoint';
import { Button, ConfigProvider, Select, Switch } from 'antd';
import { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

// The selection toolbar's settings: in the side panel's settings, and in the toolbar's own menu
// (`compact`), sized like the toolbar, with the translation model and language its cards translate
// with (the side panel's own, which its settings show already) and the dropdowns opening inside its
// popover (`popupContainer`) to stay above the page.
const SelectionToolbarSettings = ({
  compact,
  popupContainer,
}: {
  compact?: boolean;
  popupContainer?: (trigger: HTMLElement) => HTMLElement;
}) => {
  const { t } = useTranslation();
  const theme = useThemeValue();
  const [enabled, setEnabled] = useSelectionToolbar();
  const [mode, setMode] = useSelectionToolbarMode();
  const [scope, setScope] = useSelectionToolbarScope();
  const [altUnit, setAltUnit] = useSelectionToolbarAltUnit();
  const [writeLanguage, setWriteLanguage] = useSelectionWriteLanguage();
  const [hiddenSites, setHiddenSites] = useSelectionToolbarHiddenSites();
  const [translateModel, setTranslateModel] = useTranslateModel();
  const [targetLanguage, setTargetLanguage] = useTranslateTargetLanguage();
  const modelOptions = useModelOptions();
  const text = theme == 'dark' ? 'sz:text-gray-200' : 'sz:text-gray-800';
  const size = compact ? 'sz:text-[13px]' : 'sz:text-[14px]';
  const select = 'sz:font-ycom sz:flex-1 sz:min-w-0 sz:max-w-[176px]';

  // A label on one line, and the control in the width left.
  const row = (label: string, control: ReactNode) => (
    <div
      className={`sz:flex sz:items-center sz:justify-between sz:gap-[10px] sz:w-full ${size} ${text}`}
    >
      <span className="sz:shrink-0 sz:whitespace-nowrap">{label}</span>
      {control}
    </div>
  );

  const settings = (
    <div className="sz:flex sz:flex-col sz:items-center sz:gap-[8px] sz:w-full sz:max-w-[340px] sz:font-ycom">
      <div
        className={`${compact ? 'sz:text-[14px] sz:leading-[15px]' : 'sz:text-[16px] sz:leading-[16px]'} ${text}`}
      >
        {t('selectionToolbar.settingsTitle')}
      </div>
      {row(
        t('selectionToolbar.enabled'),
        <Switch size="small" checked={enabled} onChange={setEnabled} />
      )}
      {row(
        t('selectionToolbar.mode'),
        <Select<SelectionToolbarMode>
          size="small"
          value={mode}
          onChange={setMode}
          popupMatchSelectWidth={false}
          disabled={!enabled}
          getPopupContainer={popupContainer}
          className={select}
          options={(['button', 'toolbar', 'alt'] as const).map((value) => ({
            value,
            label: t(`selectionToolbar.modes.${value}`),
            className: 'sz:font-ycom',
          }))}
        />
      )}
      {row(
        t('selectionToolbar.altUnit'),
        <Select<TextUnit>
          size="small"
          value={altUnit}
          onChange={setAltUnit}
          popupMatchSelectWidth={false}
          disabled={!enabled}
          getPopupContainer={popupContainer}
          className={select}
          options={(['word', 'sentence'] as const).map((value) => ({
            value,
            label: t(`selectionToolbar.altUnits.${value}`),
            className: 'sz:font-ycom',
          }))}
        />
      )}
      {row(
        t('selectionToolbar.scope'),
        <Select<SelectionToolbarScope>
          size="small"
          value={scope}
          onChange={setScope}
          popupMatchSelectWidth={false}
          disabled={!enabled}
          getPopupContainer={popupContainer}
          className={select}
          options={(['all', 'reading', 'writing'] as const).map((value) => ({
            value,
            label: t(`selectionToolbar.scopes.${value}`),
            className: 'sz:font-ycom',
          }))}
        />
      )}
      {compact &&
        row(
          t('settings.translateModel'),
          <Select
            size="small"
            value={translateModel}
            onChange={(value) => setTranslateModel(value as TranslateModel)}
            popupMatchSelectWidth={false}
            getPopupContainer={popupContainer}
            className={select}
            options={modelOptions.map(({ value, label, available }) => ({
              value,
              label,
              className: available ? 'sz:font-ycom' : 'sz:font-ycom sz:opacity-40',
            }))}
          />
        )}
      {compact &&
        row(
          t('selectionToolbar.readLanguage'),
          <Select<Language>
            size="small"
            value={targetLanguage}
            onChange={setTargetLanguage}
            popupMatchSelectWidth={false}
            getPopupContainer={popupContainer}
            className={select}
            options={languageOptions(t).map((option) => ({
              value: option.value as Language,
              label: option.label,
              className: 'sz:font-ycom',
            }))}
          />
        )}
      {row(
        t('selectionToolbar.writeLanguage'),
        <Select<Language>
          size="small"
          value={writeLanguage}
          onChange={setWriteLanguage}
          popupMatchSelectWidth={false}
          disabled={!enabled}
          getPopupContainer={popupContainer}
          className={select}
          options={languageOptions(t).map((option) => ({
            value: option.value as Language,
            label: option.label,
            className: 'sz:font-ycom',
          }))}
        />
      )}
      {hiddenSites.length > 0 && (
        <div className="sz:flex sz:flex-col sz:gap-[4px] sz:w-full">
          <div className={`${size} ${text}`}>{t('selectionToolbar.hiddenSites')}</div>
          <div
            className={`sz:flex sz:flex-col sz:rounded-[8px] sz:border sz:border-solid sz:max-h-[110px] sz:overflow-auto ${
              theme == 'dark' ? 'sz:border-[#333]' : 'sz:border-[#e5e5e5]'
            }`}
          >
            {hiddenSites.map((site) => (
              <div
                key={site}
                className={`sz:flex sz:items-center sz:justify-between sz:gap-[8px] sz:pl-[10px] sz:pr-[4px] sz:py-[3px] sz:text-[13px] ${text}`}
              >
                <span className="sz:truncate">{site}</span>
                <Button
                  type="text"
                  size="small"
                  className="sz:text-[12px] sz:font-ycom sz:shrink-0"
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

  // antd's own text size follows its theme, not our classes.
  return compact ? (
    <ConfigProvider theme={{ token: { fontSize: 13 } }}>{settings}</ConfigProvider>
  ) : (
    settings
  );
};

export default SelectionToolbarSettings;

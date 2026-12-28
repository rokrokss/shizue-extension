import { Group, KeptRow, PickRow, SwitchRow } from '@/components/Parts/Rows';
import { useSelectedProvider } from '@/components/Setting/providers';
import { type Language, useTranslateTargetLanguage } from '@/hooks/language';
import { useModelOptions, useTranslateModel } from '@/hooks/models';
import {
  type SelectionToolbarMode,
  type SelectionToolbarScope,
  useSelectionToolbar,
  useSelectionToolbarAltTranslate,
  useSelectionToolbarAltTranslateUnit,
  useSelectionToolbarAltUnit,
  useSelectionToolbarHiddenSites,
  useSelectionToolbarMode,
  useSelectionToolbarScope,
} from '@/hooks/selectionToolbar';
import { languageOptions } from '@/lib/language';
import { isProviderModel } from '@/lib/modelPreferences';
import type { TranslateModel } from '@/lib/modelRegistry';
import type { TextUnit } from '@/lib/textAtPoint';
import { useTranslation } from 'react-i18next';

// The selection toolbar's settings: in the side panel's settings, and in the toolbar's own menu
// (`compact`), sized like the toolbar and without the switch that turns it off. The translation
// model and language are the side panel's own, which the cards translate with.
const SelectionToolbarSettings = ({ compact }: { compact?: boolean }) => {
  const { t } = useTranslation();
  const [enabled, setEnabled] = useSelectionToolbar();
  const [mode, setMode] = useSelectionToolbarMode();
  const [scope, setScope] = useSelectionToolbarScope();
  const [altUnit, setAltUnit] = useSelectionToolbarAltUnit();
  const [altTranslate, setAltTranslate] = useSelectionToolbarAltTranslate();
  const [altTranslateUnit, setAltTranslateUnit] = useSelectionToolbarAltTranslateUnit();
  const [hiddenSites, setHiddenSites] = useSelectionToolbarHiddenSites();
  const [translateModel, setTranslateModel] = useTranslateModel();
  const [targetLanguage, setTargetLanguage] = useTranslateTargetLanguage();
  const provider = useSelectedProvider();
  const modelOptions = useModelOptions()
    // The side panel's settings keep the model to the picked provider's.
    .filter(({ value }) => compact || isProviderModel(provider, value))
    .map(({ value, label, available }) => ({ value, label, disabled: !available }));

  const rows = (
    <>
      {compact ? null : (
        <SwitchRow label={t('selectionToolbar.enabled')} checked={enabled} onChange={setEnabled} />
      )}
      <PickRow<SelectionToolbarMode>
        label={t('selectionToolbar.mode')}
        value={mode}
        onChange={setMode}
        disabled={!enabled}
        options={(['button', 'toolbar', 'alt'] as const).map((value) => ({
          value,
          label: t(`selectionToolbar.modes.${value}`),
        }))}
      />
      <PickRow<TextUnit>
        label={t('selectionToolbar.altUnit')}
        value={altUnit}
        onChange={setAltUnit}
        disabled={!enabled}
        options={(['word', 'sentence'] as const).map((value) => ({
          value,
          label: t(`selectionToolbar.altUnits.${value}`),
        }))}
      />
      <SwitchRow
        label={t('selectionToolbar.altTranslate')}
        info={t('selectionToolbar.altTranslateInfo')}
        checked={altTranslate}
        onChange={setAltTranslate}
        disabled={!enabled}
      />
      {altTranslate ? (
        <PickRow<TextUnit>
          label={t('selectionToolbar.altTranslateUnit')}
          value={altTranslateUnit}
          onChange={setAltTranslateUnit}
          disabled={!enabled}
          options={(['sentence', 'word'] as const).map((value) => ({
            value,
            label: t(`selectionToolbar.altUnits.${value}`),
          }))}
        />
      ) : null}
      <PickRow<SelectionToolbarScope>
        label={t('selectionToolbar.scope')}
        value={scope}
        onChange={setScope}
        disabled={!enabled}
        options={(['all', 'reading', 'writing'] as const).map((value) => ({
          value,
          label: t(`selectionToolbar.scopes.${value}`),
        }))}
      />
      <PickRow<TranslateModel>
        label={t('settings.translateModel')}
        value={translateModel}
        onChange={setTranslateModel}
        options={modelOptions}
      />
      <PickRow<Language>
        label={t('settings.targetLanguage')}
        value={targetLanguage}
        onChange={setTargetLanguage}
        options={languageOptions(t)}
      />
    </>
  );
  const sites = hiddenSites.map((site) => (
    <KeptRow
      key={site}
      action={t('layout.restore')}
      onAction={() => setHiddenSites(hiddenSites.filter((kept) => kept !== site))}
    >
      {site}
    </KeptRow>
  ));

  return compact ? (
    <>
      <div className="sz-lines">{rows}</div>
      {sites.length > 0 ? (
        <>
          <div className="sz-apart" />
          <div className="sz-label sz:px-[10px] sz:pt-[6px]">{t('selectionToolbar.hiddenSites')}</div>
          <div className="sz-lines sz:max-h-[132px] sz:overflow-y-auto sz:[scrollbar-width:thin]">{sites}</div>
        </>
      ) : null}
    </>
  ) : (
    <>
      <Group>{rows}</Group>
      {sites.length > 0 ? <Group label={t('selectionToolbar.hiddenSites')}>{sites}</Group> : null}
    </>
  );
};

export default SelectionToolbarSettings;

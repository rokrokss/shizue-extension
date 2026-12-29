import { FoldRow, Group, KeptRow, PickRow, SwitchRow } from '@/components/Parts/Rows';
import TranslationGuideSettings from '@/components/Setting/TranslationGuideSettings';
import TranslationLookSettings from '@/components/Setting/TranslationLookSettings';
import { useTranslateTargetLanguageValue, useTranslationGuides, useTranslationTones } from '@/hooks/language';
import { useAutoTranslateSites, useTranslationMaskPrivate } from '@/hooks/layout';
import { clearCachedTranslations, countCachedTranslations } from '@/lib/indexDB';
import {
  TONE_NAMES,
  TONE_OPTIONS,
  TONE_REGISTERS,
  toneLanguage,
  type TranslationTone,
  type TranslationTones,
} from '@/lib/translationTone';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

// Page translation keeps emails, phone numbers, card numbers and API keys from the AI (on by
// default), and saves its translations for 30 days so a page read again costs nothing. Into
// Korean or Japanese it can also keep one sentence style. The sites set to always translate, from
// the floating button's menu, can be taken off here. Lines for a card. `guideSite` starts at that
// site's role and terms, unfolded.
export default function TranslationSettings({ guideSite }: { guideSite?: string }) {
  const { t, i18n } = useTranslation();
  const [maskPrivate, setMaskPrivate] = useTranslationMaskPrivate();
  const [saved, setSaved] = useState<number | null>(null);
  const targetLanguage = useTranslateTargetLanguageValue();
  const [tones, setTones] = useTranslationTones();
  const [guides] = useTranslationGuides();
  const guideSites = Object.keys(guides.sites ?? {}).length;
  const [autoSites, setAutoSites] = useAutoTranslateSites();
  const toneCode = toneLanguage(targetLanguage);

  useEffect(() => {
    countCachedTranslations()
      .then(setSaved)
      .catch(() => setSaved(null));
  }, []);

  const clear = () => void clearCachedTranslations().then(() => setSaved(0));

  return (
    <>
      {toneCode && (
        <PickRow<TranslationTone | 'auto'>
          label={t('settings.translationTone')}
          info={t('settings.translationToneHint')}
          value={tones[toneCode] ?? 'auto'}
          onChange={(value) =>
            void setTones({
              ...tones,
              [toneCode]: value === 'auto' ? undefined : value,
            } as TranslationTones)
          }
          options={[
            { value: 'auto', label: t('settings.translationToneAuto') },
            ...(TONE_OPTIONS[toneCode] as TranslationTone[]).map((tone) => ({
              value: tone,
              label: `${TONE_NAMES[tone]} (${t(`settings.translationTone${TONE_REGISTERS[tone]}`)})`,
            })),
          ]}
        />
      )}
      <FoldRow label={t('settings.translationLook')}>
        <TranslationLookSettings />
      </FoldRow>
      <FoldRow
        label={t('settings.translationGuide')}
        value={guideSites > 0 ? t('settings.translationGuideSites', { number: guideSites }) : undefined}
        startsOpen={guideSite !== undefined}
      >
        <TranslationGuideSettings startsAt={guideSite} />
      </FoldRow>
      <SwitchRow
        label={t('settings.maskPrivate')}
        info={t('settings.maskPrivateDescription')}
        checked={maskPrivate}
        onChange={(mask) => void setMaskPrivate(mask)}
      />
      {autoSites.length > 0 && (
        <FoldRow label={t('settings.autoTranslateSites')}>
          <Group>
            {autoSites.map((site) => (
              <KeptRow
                key={site}
                action={t('settings.autoMemoryDelete')}
                onAction={() => void setAutoSites(autoSites.filter((kept) => kept !== site))}
              >
                {site}
              </KeptRow>
            ))}
          </Group>
        </FoldRow>
      )}
      {saved !== null && saved > 0 && (
        <KeptRow action={t('settings.savedTranslationsClear')} onAction={clear}>
          {t('settings.savedTranslations', { number: saved.toLocaleString(i18n.language.replace('_', '-')) })}
        </KeptRow>
      )}
    </>
  );
}

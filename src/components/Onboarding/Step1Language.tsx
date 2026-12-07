import Pick from '@/components/Parts/Pick';
import { useLanguage } from '@/hooks/language';
import { languageOptions } from '@/lib/language';
import { useTranslation } from 'react-i18next';

export default function StepLanguage({
  onNext,
  onBack,
}: {
  onNext: () => void;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const { lang, setLang } = useLanguage();

  return (
    <>
      <h1 className="sz-title">{t('onboarding.selectLanguage.title')}</h1>
      <Pick wide label={t('settings.language')} value={lang} options={languageOptions(t)} onChange={setLang} />
      <div className="sz:flex sz:flex-col sz:gap-[8px]">
        <button type="button" className="sz-filled sz-wide" onClick={onNext}>
          {t('onboarding.next')}
        </button>
        <button type="button" className="sz-quiet sz-wide" onClick={onBack}>
          {t('onboarding.back')}
        </button>
      </div>
    </>
  );
}

import CharacterStanding from '@/components/Character/CharacterStanding';
import TypingText from '@/components/Text/TypingText';
import { useThemeValue } from '@/hooks/layout';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

export default function StepGetStarted({
  onNext,
  isBackClicked,
}: {
  onNext: () => void;
  isBackClicked: boolean;
}) {
  const { t } = useTranslation();
  const dark = useThemeValue() === 'dark';
  const [isFirstLineComplete, setIsFirstLineComplete] = useState(false);
  const [isSecondLineComplete, setIsSecondLineComplete] = useState(false);
  const [showText, setShowText] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const handleFirstLineComplete = useCallback(() => {
    timeoutRef.current = setTimeout(() => setIsFirstLineComplete(true), 300);
  }, []);

  const handleSecondLineComplete = useCallback(() => {
    timeoutRef.current = setTimeout(() => setIsSecondLineComplete(true), 200);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setShowText(true), 1000);
    return () => {
      clearTimeout(timer);
      clearTimeout(timeoutRef.current);
    };
  }, []);

  return (
    <>
      <div className="sz:flex sz:items-center sz:gap-[14px]">
        <div className="sz:flex-none">
          <CharacterStanding scale={3} marginLeft="0" dark={dark} invert={dark} />
        </div>
        <div className="sz:flex-1 sz:min-h-[60px] sz:font-pixel sz:text-[20px] sz:leading-[30px]">
          {isBackClicked ? (
            <>
              <div>{t('onboarding.greeting_0')}</div>
              <div>{t('onboarding.greeting_1')}</div>
            </>
          ) : (
            <>
              {showText && (
                <TypingText text={t('onboarding.greeting_0')} speed={50} onComplete={handleFirstLineComplete} />
              )}
              {isFirstLineComplete && (
                <TypingText text={t('onboarding.greeting_1')} speed={50} onComplete={handleSecondLineComplete} />
              )}
            </>
          )}
        </div>
      </div>
      {(isSecondLineComplete || isBackClicked) && (
        <button type="button" className="sz-filled sz-wide" onClick={onNext}>
          {t('onboarding.answer_0')}
        </button>
      )}
    </>
  );
}

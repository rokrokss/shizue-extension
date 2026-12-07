import StepGetStarted from '@/components/Onboarding/Step0GetStarted';
import StepLanguage from '@/components/Onboarding/Step1Language';
import StepProvider from '@/components/Onboarding/Step2Provider';
import { useState } from 'react';

export default function Onboarding() {
  const [step, setStep] = useState(0);
  const [isBackClicked, setIsBackClicked] = useState(false);

  const goNext = () => setStep((prev) => prev + 1);
  const goBack = () =>
    setStep((prev) => {
      setIsBackClicked(true);
      return Math.max(prev - 1, 0);
    });

  return (
    <div className="sz-paper sz:min-h-screen sz:px-[16px] sz:pt-[120px] sz:pb-[32px]">
      <div className="sz:flex sz:flex-col sz:gap-[20px] sz:w-full sz:max-w-[320px] sz:mx-auto">
        {step === 0 && <StepGetStarted onNext={goNext} isBackClicked={isBackClicked} />}
        {step === 1 && <StepLanguage onNext={goNext} onBack={goBack} />}
        {step === 2 && <StepProvider onBack={goBack} />}
      </div>
    </div>
  );
}

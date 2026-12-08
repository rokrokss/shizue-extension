import { BeatLabel } from '@/components/Parts/Beat';
import Icon from '@/components/Parts/Icon';
import { KEY_SHAPES } from '@/components/Setting/providers';
import {
  useSetAnthropicValidated,
  useSetGeminiValidated,
  useSetOpenAIValidated,
  useSetOpenRouterValidated,
} from '@/hooks/models';
import { useSetAnthropicKey, useSetGeminiKey, useSetOpenAIKey, useSetOpenRouterKey } from '@/hooks/settings';
import type { ApiKeyProvider } from '@/lib/modelRegistry';
import { validateApiKey } from '@/lib/validateApiKey';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// A provider's API key, kept once the provider has taken it. Give it the provider as its key, so
// another provider starts with an empty box.
export default function ApiKeyBox({
  provider,
  onChecked,
}: {
  provider: ApiKeyProvider;
  // Undefined while a key is being checked.
  onChecked?: (valid: boolean | undefined) => void;
}) {
  const { t } = useTranslation();
  const [apiKey, setApiKey] = useState('');
  const [checking, setChecking] = useState(false);
  const [valid, setValid] = useState<boolean>();
  const keep = {
    'openrouter-api-key': [useSetOpenRouterKey(), useSetOpenRouterValidated()],
    'openai-api-key': [useSetOpenAIKey(), useSetOpenAIValidated()],
    'gemini-api-key': [useSetGeminiKey(), useSetGeminiValidated()],
    'anthropic-api-key': [useSetAnthropicKey(), useSetAnthropicValidated()],
  } as const;

  const validate = async () => {
    if (checking) return;
    setChecking(true);
    onChecked?.(undefined);
    const key = apiKey.trim();
    const isValid = await validateApiKey(key, provider);
    if (isValid) {
      const [setKey, setValidated] = keep[provider];
      setKey(key);
      setValidated(true);
    }
    setValid(isValid);
    setChecking(false);
    onChecked?.(isValid);
  };

  return (
    <div className="sz:flex sz:flex-col sz:gap-[6px] sz:w-full sz:min-w-0">
      <div className="sz:flex sz:items-center sz:gap-[12px]">
        <input
          className="sz-typed sz:flex-1 sz:min-w-0 sz:font-mono"
          placeholder={KEY_SHAPES[provider]}
          aria-label={KEY_SHAPES[provider]}
          aria-invalid={valid === false}
          value={apiKey}
          onChange={(e) => {
            setApiKey(e.target.value);
            setValid(undefined);
          }}
        />
        <button type="button" className="sz-filled sz:self-stretch" onClick={validate}>
          <BeatLabel loading={checking}>
            {valid ? <Icon name="tick" size={18} width={2} /> : t('onboarding.selectProvider.openaiApiKey.validate')}
          </BeatLabel>
        </button>
      </div>
      {valid === false ? (
        <div role="alert" className="sz:text-[13px] sz:leading-[18px]">
          {t('onboarding.selectProvider.openaiApiKey.invalid')}
        </div>
      ) : null}
    </div>
  );
}

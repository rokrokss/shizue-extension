import Pick from '@/components/Parts/Pick';
import ApiKeyBox from '@/components/Setting/ApiKeyBox';
import ChatGPTSettings from '@/components/Setting/ChatGPTSettings';
import LocalModelSettings from '@/components/Setting/LocalModelSettings';
import { PROVIDERS } from '@/components/Setting/providers';
import { useChatModel, useProviderModelPreferences, useTranslateModel } from '@/hooks/models';
import { type AIProvider, defaultModelsFor, rememberProviderModels } from '@/lib/modelPreferences';
import type { LocalModelRef } from '@/lib/modelRegistry';
import { debugLog } from '@/logs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

export default function StepProvider({ onBack }: { onBack: () => void }) {
  const [canProceed, setCanProceed] = useState(false);
  const [isChatGPTWelcomeVisible, setIsChatGPTWelcomeVisible] = useState(false);
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [selectedProvider, setSelectedProvider] = useState<AIProvider>('chatgpt');
  const [chatModel, setChatModel] = useChatModel();
  const [translateModel, setTranslateModel] = useTranslateModel();
  const [modelPreferences, setModelPreferences] = useProviderModelPreferences();

  const handleSelect = (provider: AIProvider) => {
    if (provider === selectedProvider) return;
    setSelectedProvider(provider);
    setCanProceed(false);
  };

  const onLocalModelPicked = (model: LocalModelRef) => {
    setChatModel(model);
    setTranslateModel(model);
    setCanProceed(true);
  };

  const onClickNext = () => {
    setModelPreferences(rememberProviderModels(modelPreferences, selectedProvider, { chat: chatModel, translation: translateModel }));
    debugLog('Onboarding: [onClickNext] navigate to /chat');
    navigate('/chat');
  };

  return (
    <>
      {!isChatGPTWelcomeVisible && (
        <>
          <h1 className="sz-title">{t('onboarding.selectProvider.title')}</h1>
          <Pick
            wide
            label={t('settings.aiProvider')}
            value={selectedProvider}
            onChange={handleSelect}
            options={PROVIDERS.map(({ id, title }) => ({ value: id, label: t(title) }))}
          />
          {selectedProvider === 'chatgpt' ? null : (
            <div className="sz-small sz:-mt-[8px] sz:px-[16px]">
              {selectedProvider === 'local' ? (
                t('local.description')
              ) : (
                <>
                  <div>{t('onboarding.selectProvider.openaiApiKey.description_0')}</div>
                  <div>
                    {selectedProvider === 'openrouter-api-key'
                      ? t('onboarding.selectProvider.openRouterApiKey.description')
                      : t('onboarding.selectProvider.openaiApiKey.description_1')}
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}
      <div className="sz:flex sz:flex-col sz:gap-[8px]">
        {selectedProvider === 'chatgpt' ? (
          <ChatGPTSettings onReadyChange={setCanProceed} onWelcomeChange={setIsChatGPTWelcomeVisible} onWelcomeConfirmed={onClickNext} onConnected={(chat, translation) => {
            setChatModel(chat); setTranslateModel(translation); setCanProceed(true);
          }} />
        ) : selectedProvider === 'local' ? (
          <LocalModelSettings pickModel onModelPicked={onLocalModelPicked} />
        ) : (
          <ApiKeyBox
            key={selectedProvider}
            provider={selectedProvider}
            onChecked={(valid) => {
              if (valid) {
                const defaults = defaultModelsFor(selectedProvider);
                setChatModel(defaults.chat);
                setTranslateModel(defaults.translation);
              }
              setCanProceed(Boolean(valid));
            }}
          />
        )}
        {!isChatGPTWelcomeVisible && (
          <button type="button" className="sz-filled sz-wide" disabled={!canProceed} onClick={onClickNext}>
            {t('onboarding.next')}
          </button>
        )}
        <button type="button" className="sz-quiet sz-wide" onClick={onBack}>
          {t('onboarding.back')}
        </button>
      </div>
    </>
  );
}

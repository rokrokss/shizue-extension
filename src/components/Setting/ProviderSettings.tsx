import { Group, SwitchRow } from '@/components/Parts/Rows';
import ApiKeyBox from '@/components/Setting/ApiKeyBox';
import ChatGPTSettings from '@/components/Setting/ChatGPTSettings';
import LocalModelSettings from '@/components/Setting/LocalModelSettings';
import { PROVIDER_NAMES, PROVIDERS, useSelectedProvider } from '@/components/Setting/providers';
import {
  useAnthropicValidated,
  useChatGPTConnectionValue,
  useChatModel,
  useConnectionMode,
  useGeminiValidated,
  useLocalServerValue,
  useOpenAIValidated,
  useOpenRouterValidated,
  useProviderModelPreferences,
  useTranslateModel,
} from '@/hooks/models';
import { type AIProvider, rememberProviderModels, resolveProviderModels } from '@/lib/modelPreferences';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';

// Which AI answers. What the picked one needs (a sign-in, a key, a server) opens under it, and the
// models used with it last come back.
export default function ProviderSettings() {
  const { t } = useTranslation();
  const selected = useSelectedProvider();
  const [chatModel, setChatModel] = useChatModel();
  const [translateModel, setTranslateModel] = useTranslateModel();
  const [modelPreferences, setModelPreferences] = useProviderModelPreferences();
  const [connectionMode, setConnectionMode] = useConnectionMode();
  const [openAIValidated] = useOpenAIValidated();
  const [geminiValidated] = useGeminiValidated();
  const [anthropicValidated] = useAnthropicValidated();
  const [openRouterValidated] = useOpenRouterValidated();
  const localServer = useLocalServerValue();
  const chatGPT = useChatGPTConnectionValue();

  const select = (provider: AIProvider) => {
    if (provider === selected) return;
    const current = { chat: chatModel, translation: translateModel };
    const remembered = rememberProviderModels(modelPreferences, selected, current);
    const selection = resolveProviderModels(provider, current, remembered.selections[provider], {
      chatGPT: chatGPT.models,
      local: localServer?.models ?? [],
    });
    setModelPreferences(rememberProviderModels(remembered, provider, selection));
    if (selection.chat) setChatModel(selection.chat);
    if (selection.translation) setTranslateModel(selection.translation);
  };

  const registered: [string, boolean][] = [
    [t('local.tag'), Boolean(localServer)],
    [PROVIDER_NAMES.chatgpt, chatGPT.connected],
    [PROVIDER_NAMES['gemini-api-key'], Boolean(geminiValidated)],
    [PROVIDER_NAMES['anthropic-api-key'], Boolean(anthropicValidated)],
    [PROVIDER_NAMES['openrouter-api-key'], Boolean(openRouterValidated)],
    [PROVIDER_NAMES['openai-api-key'], Boolean(openAIValidated)],
  ];

  return (
    <>
      <div role="radiogroup" aria-label={t('settings.aiProvider')} className="sz-card sz-rows">
        {PROVIDERS.map(({ id, title }) => (
          <Fragment key={id}>
            <button
              type="button"
              role="radio"
              aria-checked={id === selected}
              className={id === selected ? 'sz-row-picked' : undefined}
              onClick={() => select(id)}
            >
              {t(title)}
            </button>
            {id === selected ? (
              <div className="sz:py-[10px]">
                {id === 'chatgpt' ? (
                  <ChatGPTSettings />
                ) : id === 'local' ? (
                  <LocalModelSettings />
                ) : (
                  <ApiKeyBox key={id} provider={id} />
                )}
              </div>
            ) : null}
          </Fragment>
        ))}
      </div>
      <section className="sz-group">
        <h2 className="sz-label">{t('settings.registered')}</h2>
        <div className="sz-card sz:flex sz:flex-wrap sz:gap-x-[16px] sz:gap-y-[8px] sz:px-[16px] sz:py-[14px]">
          {registered.map(([name, there]) => (
            <span
              key={name}
              className={`sz:flex sz:items-center sz:gap-[6px] sz:text-[13px] sz:leading-[18px] ${there ? '' : 'sz:text-muted'}`}
            >
              <span aria-hidden className={`sz-square ${there ? '' : 'sz-square-off'}`} />
              {name}
            </span>
          ))}
        </div>
      </section>
      {selected !== 'chatgpt' && openRouterValidated && (openAIValidated || geminiValidated || anthropicValidated) ? (
        <Group>
          <SwitchRow
            label={t('settings.preferOpenRouter')}
            checked={connectionMode === 'openrouter'}
            onChange={(prefer) => setConnectionMode(prefer ? 'openrouter' : 'direct')}
          />
        </Group>
      ) : null}
    </>
  );
}

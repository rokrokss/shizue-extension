import EffortSlider from '@/components/Chat/EffortSlider';
import Menu from '@/components/Parts/Menu';
import PanelPage from '@/components/Parts/PanelPage';
import { FoldRow, Group, PickRow, Row, SwitchRow } from '@/components/Parts/Rows';
import Value from '@/components/Parts/Value';
import SelectionToolbarSettings from '@/components/SelectionToolbar/SelectionToolbarSettings';
import AutoMemorySettings from '@/components/Setting/AutoMemorySettings';
import BrainSettings from '@/components/Setting/BrainSettings';
import BridgeSettings, { isBridgeBuild } from '@/components/Setting/BridgeSettings';
import BrowserAgentSettings, { useBrowserAgentKept } from '@/components/Setting/BrowserAgentSettings';
import CustomInstructionsSettings from '@/components/Setting/CustomInstructionsSettings';
import MenuButtonSettings from '@/components/Setting/MenuButtonSettings';
import { PROVIDER_NAMES, useSelectedProvider } from '@/components/Setting/providers';
import ProviderSettings from '@/components/Setting/ProviderSettings';
import ShortcutSettings from '@/components/Setting/ShortcutSettings';
import TranslationSettings from '@/components/Setting/TranslationSettings';
import { useReasoningEffort } from '@/hooks/chat';
import { type Language, useLanguage, useTranslateTargetLanguage } from '@/hooks/language';
import {
  useShowNetflixCaptionToggle,
  useShowTwitchCaptionToggle,
  useShowYoutubeCaptionToggle,
  useSpeechRecognitionConsent,
  useTheme,
} from '@/hooks/layout';
import {
  useChatGPTConnectionValue,
  useChatModel,
  useLocalServerValue,
  useModelOptions,
  useProviderModelPreferences,
  useTranslateModel,
} from '@/hooks/models';
import { languageOptions } from '@/lib/language';
import { isProviderModel, rememberProviderModels, resolveProviderModels } from '@/lib/modelPreferences';
import { type ChatModel, reasoningEffortsFor, type TranslateModel } from '@/lib/modelRegistry';
import { effortWithin } from '@/lib/reasoning';
import { lazy, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

// Where the settings start, unfolded: at the AI provider, or at a site's translation role and terms.
export type SettingsStart = { atProvider?: boolean; guideSite?: string };

// recharts loads only when its line first unfolds, not with the preloaded settings.
const TokenUsageSettings = lazy(() => import('@/components/Setting/TokenUsageSettings'));

const SettingsList = ({ atProvider, guideSite }: SettingsStart) => {
  const { t } = useTranslation();
  const { lang, setLang } = useLanguage();
  const [targetLanguage, setTargetLanguage] = useTranslateTargetLanguage();
  const [chatModel, setChatModel] = useChatModel();
  const [translateModel, setTranslateModel] = useTranslateModel();
  const [themeChoice, setTheme] = useTheme();
  const [showYoutubeCaptionToggle, setShowYoutubeCaptionToggle] = useShowYoutubeCaptionToggle();
  const [showTwitchCaptionToggle, setShowTwitchCaptionToggle] = useShowTwitchCaptionToggle();
  const [showNetflixCaptionToggle, setShowNetflixCaptionToggle] = useShowNetflixCaptionToggle();
  const [speechConsent, setSpeechConsent] = useSpeechRecognitionConsent();
  const [modelPreferences, setModelPreferences] = useProviderModelPreferences();
  const selectedProvider = useSelectedProvider();
  const localServer = useLocalServerValue();
  const chatGPT = useChatGPTConnectionValue();
  const browserAgentKept = useBrowserAgentKept();
  // The same setting as the chat field's model list, lowered to the highest the model has.
  const reasoningEfforts = reasoningEffortsFor(chatModel, localServer);
  const [chosenEffort, setReasoningEffort] = useReasoningEffort();
  const reasoningEffort = effortWithin(chosenEffort, reasoningEfforts);

  const modelOptions = useModelOptions()
    .filter(({ value }) => isProviderModel(selectedProvider, value))
    .map(({ value, label, available }) => ({ value, label, disabled: !available }));
  const modelsUnavailable = selectedProvider === 'chatgpt' && modelOptions.every(({ disabled }) => disabled);

  useEffect(() => {
    const selection = resolveProviderModels(
      selectedProvider,
      { chat: chatModel, translation: translateModel },
      modelPreferences.selections[selectedProvider],
      { chatGPT: chatGPT.models, local: localServer?.models ?? [] },
    );
    if (selection.chat && selection.chat !== chatModel) setChatModel(selection.chat);
    if (selection.translation && selection.translation !== translateModel) setTranslateModel(selection.translation);
    const remembered = rememberProviderModels(modelPreferences, selectedProvider, selection);
    if (remembered !== modelPreferences) setModelPreferences(remembered);
  }, [selectedProvider, chatGPT, localServer, chatModel, translateModel, modelPreferences, setChatModel, setTranslateModel, setModelPreferences]);

  return (
    <>
      <Group label={t('settings.groupApp')}>
        <Row label={t('layout.theme')}>
          <div role="radiogroup" aria-label={t('layout.theme')} className="sz-choice">
            {(['system', 'light', 'dark'] as const).map((choice) => (
              <button
                key={choice}
                type="button"
                role="radio"
                aria-checked={choice === themeChoice}
                onClick={() => setTheme(choice)}
              >
                {t(`layout.${choice}Mode`)}
              </button>
            ))}
          </div>
        </Row>
        <PickRow<Language> label={t('settings.language')} value={lang} options={languageOptions(t)} onChange={setLang} />
        <ShortcutSettings />
      </Group>

      <Group label="AI">
        <FoldRow
          label={t('settings.aiProvider')}
          value={selectedProvider === 'local' ? t('local.tag') : PROVIDER_NAMES[selectedProvider]}
          startsOpen={atProvider}
        >
          <ProviderSettings />
        </FoldRow>
        <PickRow<ChatModel>
          label={t('settings.chatModel')}
          value={isProviderModel(selectedProvider, chatModel) ? chatModel : undefined}
          options={modelOptions}
          onChange={setChatModel}
          disabled={modelsUnavailable}
        />
        <Row
          label={t('chat.reasoningEffort')}
          under={reasoningEfforts.length > 0 ? undefined : t('chat.reasoningEffortNotSupported')}
        >
          {reasoningEfforts.length > 0 ? (
            <Menu
              placement="bottomRight"
              className="sz:w-[264px]"
              trigger={(open) => (
                <Value
                  open={open}
                  aria-label={`${t('chat.reasoningEffort')}: ${t(`chat.reasoningEffort_${reasoningEffort}`)}`}
                >
                  {t(`chat.reasoningEffort_${reasoningEffort}`)}
                </Value>
              )}
            >
              {() => <EffortSlider effort={reasoningEffort} efforts={reasoningEfforts} onEffort={setReasoningEffort} />}
            </Menu>
          ) : null}
        </Row>
        <PickRow<TranslateModel>
          label={t('settings.translateModel')}
          value={isProviderModel(selectedProvider, translateModel) ? translateModel : undefined}
          options={modelOptions}
          onChange={setTranslateModel}
          disabled={modelsUnavailable}
        />
        <FoldRow label={t('usage.title')}>
          <TokenUsageSettings />
        </FoldRow>
      </Group>

      <Group label={t('settings.groupChat')}>
        <FoldRow label={t('settings.customInstructions')}>
          <CustomInstructionsSettings />
        </FoldRow>
        <FoldRow label={t('settings.autoMemory')}>
          <AutoMemorySettings />
        </FoldRow>
        <FoldRow label={t('settings.brain')}>
          <BrainSettings />
        </FoldRow>
        {browserAgentKept ? (
          <FoldRow label={t('settings.browserAgent')}>
            <BrowserAgentSettings />
          </FoldRow>
        ) : null}
        {isBridgeBuild() ? (
          <FoldRow label={t('bridge.title')}>
            <BridgeSettings />
          </FoldRow>
        ) : null}
      </Group>

      <Group label={t('caption.file.translation')}>
        <PickRow<Language>
          label={t('settings.translateTargetLanguage')}
          value={targetLanguage}
          options={languageOptions(t)}
          onChange={setTargetLanguage}
        />
        <TranslationSettings guideSite={guideSite} />
      </Group>

      <Group
        label={t('settings.groupButtons')}
        after={
          speechConsent ? (
            <div className="sz-ends sz:mt-[4px]">
              <button type="button" className="sz-quiet" onClick={() => setSpeechConsent(false)}>
                {t('twitch.revokeSpeechConsent')}
              </button>
            </div>
          ) : null
        }
      >
        <FoldRow label={t('layout.menuButton')}>
          <MenuButtonSettings />
        </FoldRow>
        <FoldRow label={t('selectionToolbar.settingsTitle')}>
          <SelectionToolbarSettings />
        </FoldRow>
        <SwitchRow
          label={t('youtube.youtubeCaptionButton')}
          checked={showYoutubeCaptionToggle}
          onChange={setShowYoutubeCaptionToggle}
        />
        <SwitchRow
          label={t('netflix.netflixCaptionButton')}
          checked={showNetflixCaptionToggle}
          onChange={setShowNetflixCaptionToggle}
        />
        <SwitchRow
          label={t('twitch.twitchCaptionButton')}
          checked={showTwitchCaptionToggle}
          onChange={setShowTwitchCaptionToggle}
        />
      </Group>
    </>
  );
};

const SettingsModalContent = ({ onClose, ...start }: { onClose: () => void } & SettingsStart) => {
  const { t } = useTranslation();
  return (
    <PanelPage title={t('settings.title')} onBack={onClose}>
      <SettingsList {...start} />
    </PanelPage>
  );
};

export default SettingsModalContent;

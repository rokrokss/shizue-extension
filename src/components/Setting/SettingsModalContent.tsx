import EffortSlider from '@/components/Chat/EffortSlider';
import Mark from '@/components/Parts/Mark';
import Menu from '@/components/Parts/Menu';
import PanelPage from '@/components/Parts/PanelPage';
import { Group, OpenRow, PickRow, Row, SwitchRow } from '@/components/Parts/Rows';
import Value from '@/components/Parts/Value';
import SelectionToolbarSettings from '@/components/SelectionToolbar/SelectionToolbarSettings';
import AutoMemorySettings from '@/components/Setting/AutoMemorySettings';
import BridgeSettings, { isBridgeBuild } from '@/components/Setting/BridgeSettings';
import BrowserAgentSettings, { useBrowserAgentKept } from '@/components/Setting/BrowserAgentSettings';
import CustomInstructionsSettings from '@/components/Setting/CustomInstructionsSettings';
import MenuButtonSettings from '@/components/Setting/MenuButtonSettings';
import { PROVIDER_NAMES, useSelectedProvider } from '@/components/Setting/providers';
import ProviderSettings from '@/components/Setting/ProviderSettings';
import type { SettingsScreen } from '@/components/Setting/SettingsModal';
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
import { type ComponentType, lazy, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

// recharts loads only when its screen first opens, not with the preloaded settings.
const TokenUsageSettings = lazy(() => import('@/components/Setting/TokenUsageSettings'));

// The screens behind the lines with an arrow. Each is named as its line is.
const SCREENS: Record<Exclude<SettingsScreen, 'usage'>, { title: string; Screen: ComponentType }> = {
  provider: { title: 'settings.aiProvider', Screen: ProviderSettings },
  instructions: { title: 'settings.customInstructions', Screen: CustomInstructionsSettings },
  memory: { title: 'settings.autoMemory', Screen: AutoMemorySettings },
  agent: { title: 'settings.browserAgent', Screen: BrowserAgentSettings },
  bridge: { title: 'bridge.title', Screen: BridgeSettings },
  menuButton: { title: 'layout.menuButton', Screen: MenuButtonSettings },
  selectionToolbar: { title: 'selectionToolbar.settingsTitle', Screen: SelectionToolbarSettings },
};

const SettingsList = ({ onOpen }: { onOpen: (screen: SettingsScreen) => void }) => {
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
      <Group label="AI">
        <OpenRow
          label={t('settings.aiProvider')}
          value={selectedProvider === 'local' ? t('local.tag') : PROVIDER_NAMES[selectedProvider]}
          onClick={() => onOpen('provider')}
        />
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
        <OpenRow label={t('usage.title')} onClick={() => onOpen('usage')} />
      </Group>

      <Group label={t('settings.groupChat')}>
        <OpenRow label={t('settings.customInstructions')} onClick={() => onOpen('instructions')} />
        <OpenRow label={t('settings.autoMemory')} onClick={() => onOpen('memory')} />
        {browserAgentKept ? <OpenRow label={t('settings.browserAgent')} onClick={() => onOpen('agent')} /> : null}
        {isBridgeBuild() ? <OpenRow label={t('bridge.title')} onClick={() => onOpen('bridge')} /> : null}
      </Group>

      <Group label={t('caption.file.translation')}>
        <PickRow<Language>
          label={t('settings.translateTargetLanguage')}
          value={targetLanguage}
          options={languageOptions(t)}
          onChange={setTargetLanguage}
        />
        <TranslationSettings />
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
        <OpenRow label={t('layout.menuButton')} onClick={() => onOpen('menuButton')} />
        <OpenRow label={t('selectionToolbar.settingsTitle')} onClick={() => onOpen('selectionToolbar')} />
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
    </>
  );
};

// `screen` opens one of the inner screens right away; the way back from it then leaves the settings.
const SettingsModalContent = ({ onClose, screen }: { onClose: () => void; screen?: SettingsScreen }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(screen);
  const [usageRound, setUsageRound] = useState(0);
  const back = () => (screen ? onClose() : setOpen(undefined));
  const inner = open && open !== 'usage' ? SCREENS[open] : undefined;

  return (
    <>
      <PanelPage title={t('settings.title')} onBack={onClose}>
        <SettingsList onOpen={setOpen} />
      </PanelPage>
      {/* Over the list, which keeps its place. */}
      {inner ? (
        <PanelPage title={t(inner.title)} onBack={back}>
          <inner.Screen />
        </PanelPage>
      ) : null}
      {open === 'usage' ? (
        <PanelPage
          title={t('usage.title')}
          onBack={back}
          end={
            <Mark
              label={t('usage.retry')}
              icon="again"
              placement="bottomRight"
              onClick={() => setUsageRound(usageRound + 1)}
            />
          }
        >
          <TokenUsageSettings round={usageRound} />
        </PanelPage>
      ) : null}
    </>
  );
};

export default SettingsModalContent;

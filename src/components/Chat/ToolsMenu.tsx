import Icon, { type IconName } from '@/components/Parts/Icon';
import Info from '@/components/Parts/Info';
import Menu from '@/components/Parts/Menu';
import Switch from '@/components/Parts/Switch';
import { useAgentBackground } from '@/hooks/browserAgent';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

// One way to answer, on or off. The whole line presses its switch; the (i) only shows its text.
const Tool = ({
  icon,
  name,
  info,
  note,
  checked,
  disabled = false,
  onToggle,
}: {
  // Without one it belongs to the line over it.
  icon?: IconName;
  name: string;
  info?: string;
  note?: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) => {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className={`sz-item sz:min-h-[44px] ${icon ? '' : 'sz-item-in'} ${disabled ? 'sz-item-off' : 'sz:cursor-pointer'}`}
    >
      {icon ? <Icon name={icon} size={18} /> : null}
      <span className="sz:min-w-0 sz:flex-1">
        <span className="sz:flex sz:items-center sz:gap-[6px]">
          {name}
          {info ? <Info text={info} /> : null}
        </span>
        {note ? <span className="sz:block sz:text-[12px] sz:leading-[16px] sz:text-muted">{note}</span> : null}
      </span>
      <Switch id={id} label={name} checked={checked} disabled={disabled} onChange={onToggle} />
    </label>
  );
};

// The tools button: how Shizue answers the questions that follow, with web search, with the open
// tabs or past chats and history it finds for them, or with the browser agent (asking before it
// sends, deletes or pays, or not). What goes with a question is the clip's (AttachMenu), and the model
// and how hard it thinks are under the model's name (ModelMenu).
const ToolsMenu = ({
  webSearch,
  webSearchSupported,
  onToggleWebSearch,
  browserAgent,
  webStorePage,
  onToggleBrowserAgent,
  findTabs,
  onToggleFindTabs,
  searchPast,
  historyAllowed,
  onToggleSearchPast,
  brainConnected,
  brain,
  onToggleBrain,
  autoApprove,
  onToggleAutoApprove,
}: {
  webSearch: boolean;
  webSearchSupported: boolean;
  onToggleWebSearch: () => void;
  browserAgent: boolean;
  // The page beside the panel is a Chrome Web Store page (lib/webStore.ts).
  webStorePage: boolean;
  onToggleBrowserAgent: () => void;
  // Find in open tabs, and Search past chats and history (services/chatLookup.ts).
  findTabs: boolean;
  onToggleFindTabs: () => void;
  searchPast: boolean;
  // Without the history permission only past chats are searched.
  historyAllowed: boolean;
  onToggleSearchPast: () => void;
  // Search my Shizue brain (lib/brain.ts), there only while the Shizue app is connected.
  brainConnected: boolean;
  brain: boolean;
  onToggleBrain: () => void;
  autoApprove: boolean;
  onToggleAutoApprove: () => void;
}) => {
  const { t } = useTranslation();
  const [agentBackground, setAgentBackground] = useAgentBackground();
  // Its tabs go in a group of their own when the user grants tab groups, asked here inside the
  // click; without them it works all the same.
  const toggleAgentBackground = () => {
    if (!agentBackground) void chrome.permissions?.request({ permissions: ['tabGroups'] }).catch(() => false);
    void setAgentBackground(!agentBackground);
  };

  return (
    <Menu
      hint={t('chat.tools')}
      className="sz-tools-menu sz:w-[296px]"
      trigger={(open) => (
        <button type="button" aria-label={t('chat.tools')} aria-haspopup="true" aria-expanded={open} className="sz-mark">
          <Icon name="toolbox" />
        </button>
      )}
    >
      {() => (
        <>
          <Tool
            icon="globe"
            name={t('chat.webSearch')}
            info={webSearchSupported ? t('chat.webSearchHint') : undefined}
            note={webSearchSupported ? undefined : t('chat.webSearchNotSupported')}
            checked={webSearch}
            disabled={!webSearchSupported}
            onToggle={onToggleWebSearch}
          />
          <Tool icon="tab" name={t('chat.findInTabs')} checked={findTabs} onToggle={onToggleFindTabs} />
          <Tool
            icon="history"
            name={t('chat.searchPast')}
            note={searchPast && !historyAllowed ? t('chat.searchPastChatsOnly') : undefined}
            checked={searchPast}
            onToggle={onToggleSearchPast}
          />
          {brainConnected ? (
            <Tool
              icon="person"
              name={t('chat.searchBrain')}
              info={t('chat.searchBrainHint')}
              checked={brain}
              onToggle={onToggleBrain}
            />
          ) : null}
          <div className="sz-apart" />
          {/* It starts on the page beside the panel, which can't be a Web Store page. Once on, it can
              still be turned off there. */}
          <Tool
            icon="press"
            name={t('chat.browserAgent')}
            info={webStorePage ? t('chat.webStorePage') : undefined}
            checked={browserAgent}
            disabled={webStorePage && !browserAgent}
            onToggle={onToggleBrowserAgent}
          />
          {browserAgent ? (
            <>
              <Tool name={t('chat.autoApprove')} checked={autoApprove} onToggle={onToggleAutoApprove} />
              <Tool name={t('chat.agentBackground')} checked={agentBackground} onToggle={toggleAgentBackground} />
            </>
          ) : null}
        </>
      )}
    </Menu>
  );
};

export default ToolsMenu;

import { useEffect, useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { BeatLabel } from '@/components/Parts/Beat';
import { useChatGPTConnectionValue, useChatModel, useTranslateModel } from '@/hooks/models';
import { isChatGPTModel, isSelectableChatGPTModelId, chatGPTModelId, type ChatGPTModelRef } from '@/lib/modelRegistry';
import { defaultChatGPTModels } from '@/lib/modelPreferences';
import { chatGPTSettings, chatGPTNeedsSignIn, ChatGPTSettingsError, type ChatGPTConnection, type ChatGPTSettingsOperation } from '@/lib/chatgpt';

export default function ChatGPTSettings({ onConnected, onReadyChange, onWelcomeChange, onWelcomeConfirmed }: {
  onConnected?: (chat: ChatGPTModelRef, translation: ChatGPTModelRef) => void;
  onReadyChange?: (ready: boolean) => void;
  onWelcomeChange?: (visible: boolean) => void;
  onWelcomeConfirmed?: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const connection = useChatGPTConnectionValue();
  const [chatModel, setChatModel] = useChatModel();
  const [translateModel, setTranslateModel] = useTranslateModel();
  const mounted = useRef(true);
  const requestId = useRef(0);
  const foregroundOperation = useRef<ChatGPTSettingsOperation | null>(null);
  const [pendingOperation, setPendingOperation] = useState<ChatGPTSettingsOperation | null>(null);
  const busy = pendingOperation !== null;
  const [error, setError] = useState('');
  const [welcome, setWelcome] = useState<{ chat: ChatGPTModelRef; translation: ChatGPTModelRef } | null>(null);
  const [revocationPending, setRevocationPending] = useState(false);
  const needsSignIn = chatGPTNeedsSignIn(connection);
  const needsConnectionCheck = Boolean(connection.activeId && !connection.connected && !needsSignIn);
  const activeAccount = connection.accounts.find((account) => account.id === connection.activeId);
  // Only the active connection is displayed; a returning login reuses the last saved registration.
  const savedAccount = activeAccount ?? connection.accounts.at(-1);
  const accountName = (account: ChatGPTConnection['accounts'][number]) => {
    // Older cached status replies appended an internal client ID to the email.
    const suffix = ` · ${account.id.slice(-6)}`;
    return account.label.endsWith(suffix) ? account.label.slice(0, -suffix.length) : account.label;
  };
  const primaryLabel = needsSignIn ? 'chatgpt.reconnect' : needsConnectionCheck ? 'chatgpt.retry' : 'chatgpt.continue';

  const apply = (next: ChatGPTConnection, selectModels: boolean, showWelcome: boolean, isCurrent: () => boolean) => {
    if (!isCurrent()) return;
    const models = next.models.filter(({ id }) => isSelectableChatGPTModelId(id));
    setRevocationPending(Boolean(next.revocationPending));
    onReadyChange?.(next.connected && models.length > 0 && !showWelcome);
    if (next.errorCode) setError(t(chatGPTNeedsSignIn(next) ? 'chatgpt.signInRequired' : 'chatgpt.reconnectError'));
    const defaults = defaultChatGPTModels(models);
    if (!next.connected || !defaults) return;
    const available = (model: string) => isChatGPTModel(model) && models.some((m) => m.id === chatGPTModelId(model));
    const chat = available(chatModel) ? chatModel as ChatGPTModelRef : defaults.chat;
    const translation = available(translateModel) ? translateModel as ChatGPTModelRef : defaults.translation;
    if (selectModels) { setChatModel(chat); setTranslateModel(translation); }
    // First sign-in is complete only after the user acknowledges the usage notice.
    if (showWelcome) {
      setWelcome({ chat, translation });
      onWelcomeChange?.(true);
    }
    else onConnected?.(chat, translation);
  };
  const run = async (operation: ChatGPTSettingsOperation, accountId?: string, automatic = false) => {
    if (foregroundOperation.current) return;
    const id = ++requestId.current;
    const isCurrent = () => mounted.current && requestId.current === id;
    setError('');
    if (!automatic) {
      foregroundOperation.current = operation;
      setPendingOperation(operation);
      onReadyChange?.(false);
    }
    try {
      // Read the first-sign-in flag during authentication, not after the UI is ready.
      // Background status checks must never show the welcome notice.
      const [next, flags] = await Promise.all([
        chatGPTSettings(operation, accountId),
        operation === 'signIn' ? chrome.storage.local.get('CHATGPT_WELCOME_SEEN') : undefined,
      ]);
      apply(next, operation === 'signIn', operation === 'signIn' && !flags?.CHATGPT_WELCOME_SEEN, isCurrent);
      if (isCurrent() && operation === 'signOut' && next.requiresOnboarding) navigate('/onboarding', { replace: true });
    } catch (error) {
      if (isCurrent()) {
        const errorLabels: Record<string, string> = {
          request_timeout: 'chatgpt.timeout',
          sign_in_refused: 'chatgpt.signInRefused',
          account_unavailable: 'chatgpt.accountUnavailable',
          account_already_registered: 'chatgpt.accountAlreadyRegistered',
          duplicate_account_revocation_pending: 'chatgpt.duplicateAccountRevocationPending',
        };
        const label = error instanceof ChatGPTSettingsError && errorLabels[error.code];
        setError(label ? t(label) : (error as Error).message);
      }
    } finally {
      if (isCurrent()) {
        foregroundOperation.current = null;
        setPendingOperation(null);
      }
    }
  };
  useEffect(() => {
    mounted.current = true;
    void run('status', undefined, true);
    return () => { mounted.current = false; requestId.current++; foregroundOperation.current = null; };
  }, []);

  if (welcome) return (
    <section className="sz:flex sz:flex-col sz:gap-[12px] sz:w-full sz:min-w-0">
      <h2 className="sz:text-[17px] sz:leading-[24px] sz:font-semibold">{t('chatgpt.welcomeTitle')}</h2>
      <p className="sz-small">{t('chatgpt.welcomeDescription')}</p>
      <button
        type="button"
        className="sz-filled sz-wide"
        onClick={() => {
          void chrome.storage.local.set({ CHATGPT_WELCOME_SEEN: true });
          setWelcome(null);
          onWelcomeChange?.(false);
          onConnected?.(welcome.chat, welcome.translation);
          onReadyChange?.(true);
          onWelcomeConfirmed?.();
        }}
      >{t('chatgpt.gotIt')}</button>
    </section>
  );

  return (
    <div className="sz:flex sz:flex-col sz:gap-[10px] sz:w-full sz:min-w-0">
      {connection.activeId && <div className="sz:flex sz:items-center sz:gap-[12px] sz:min-w-0">
        <span className="sz:flex-1 sz:min-w-0 sz:truncate" title={activeAccount ? accountName(activeAccount) : undefined}>
          {activeAccount ? accountName(activeAccount) : t('chatgpt.account')}
        </span>
        <button type="button" className="sz-quiet" disabled={busy} onClick={() => void run('signOut', connection.activeId!)}>
          <BeatLabel loading={pendingOperation === 'signOut'}>{t('chatgpt.signOut')}</BeatLabel>
        </button>
      </div>}
      {!connection.connected && (
        <button
          type="button"
          className="sz-filled sz-wide"
          disabled={busy}
          onClick={() => void run(needsConnectionCheck ? 'status' : 'signIn', savedAccount?.id)}
        >
          <BeatLabel loading={pendingOperation === 'signIn' || (needsConnectionCheck && pendingOperation === 'status')}>
            {t(primaryLabel)}
          </BeatLabel>
        </button>
      )}
      {revocationPending && <div role="alert" className="sz:text-[13px] sz:leading-[19px]">{t('chatgpt.revocationPending')}</div>}
      {error && <div role="alert" className="sz:text-[13px] sz:leading-[19px]">{error}</div>}
    </div>
  );
}

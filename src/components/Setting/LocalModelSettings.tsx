import { BeatLabel } from '@/components/Parts/Beat';
import Pick from '@/components/Parts/Pick';
import { useLocalServer } from '@/hooks/models';
import {
  detectLocalServer,
  isDefaultServer,
  LocalServerError,
  LocalServerErrorCode,
  normalizeBaseUrl,
  probeLocalServer,
} from '@/lib/localServer';
import { LocalModelRef, localModelRef, LocalServerConfig } from '@/lib/modelRegistry';
import { Input } from 'antd';
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

// While nothing usable is connected, check again this often, so starting the server or pulling a
// model is all the user has to do. A check only lists models; it never loads one.
const RECHECK_MS = 3000;

// Where checks look: the default addresses of Ollama, LM Studio and llama.cpp, or the one address
// the user entered.
type Target = 'defaults' | { baseUrl: string; apiKey?: string };

type Status =
  | { state: 'checking' }
  | { state: 'connected'; server: LocalServerConfig }
  | { state: 'noModels'; server: LocalServerConfig }
  | { state: 'notFound' }
  | { state: 'offline'; baseUrl: string };

type FormError = LocalServerErrorCode | 'invalidUrl';

const RECHECKED_STATES: Status['state'][] = ['noModels', 'notFound', 'offline'];

const displayAddress = (baseUrl: string) => baseUrl.replace(/^https?:\/\//, '');

// Connects a server on this computer and shows what it found: the server, its chat models (which
// the chat and translation model pickers then list), or what to do next. The address field only
// appears when the user asks for another address. Onboarding has no pickers, so there it also
// asks for a model (`pickModel`) and reports it for both uses.
export default function LocalModelSettings({
  pickModel,
  onModelPicked,
}: {
  pickModel?: boolean;
  onModelPicked?: (model: LocalModelRef) => void;
}) {
  const { t } = useTranslation();
  const addressId = useId();
  const [localServer, setLocalServer] = useLocalServer();
  // A saved server shows as connected right away and is re-checked quietly, so opening the
  // settings doesn't flash a checking state.
  const [status, setStatus] = useState<Status>(
    localServer ? { state: 'connected', server: localServer } : { state: 'checking' }
  );
  const [target, setTarget] = useState<Target>(
    localServer && !isDefaultServer(localServer.baseUrl)
      ? { baseUrl: localServer.baseUrl, apiKey: localServer.apiKey }
      : 'defaults'
  );
  const [isEditing, setIsEditing] = useState(false);
  const [address, setAddress] = useState('');
  const [apiKey, setApiKey] = useState(localServer?.apiKey ?? '');
  const [formError, setFormError] = useState<FormError>();
  const [isConnecting, setIsConnecting] = useState(false);
  const [pickedModel, setPickedModel] = useState<string>();
  // Each check or connect takes a number; a result that is no longer the latest is dropped.
  const latestRequest = useRef(0);

  const show = (server: LocalServerConfig | undefined) => {
    if (!server) {
      setStatus({ state: 'notFound' });
    } else if (server.models.length === 0) {
      setStatus({ state: 'noModels', server });
    } else {
      setLocalServer(server);
      setStatus({ state: 'connected', server });
    }
  };

  const check = async (checkTarget: Target) => {
    const request = ++latestRequest.current;
    if (checkTarget === 'defaults') {
      // The saved server first, so having both Ollama and LM Studio running doesn't switch servers.
      const saved =
        localServer && isDefaultServer(localServer.baseUrl)
          ? await probeLocalServer(localServer.baseUrl).catch(() => undefined)
          : undefined;
      const found = saved?.models.length ? saved : await detectLocalServer();
      if (request === latestRequest.current) show(found);
      return;
    }
    try {
      const found = await probeLocalServer(checkTarget.baseUrl, checkTarget.apiKey);
      if (request === latestRequest.current) show(found);
    } catch (err) {
      if (request !== latestRequest.current) return;
      const code = err instanceof LocalServerError ? err.code : 'unreachable';
      if (code === 'unreachable') {
        setStatus({ state: 'offline', baseUrl: checkTarget.baseUrl });
      } else {
        // A key or Ollama's origin setting has to change, which only the user can do.
        openEditor(checkTarget.baseUrl);
        setFormError(code);
      }
    }
  };

  // Check on open (refreshing the saved server's models), then keep checking while nothing usable
  // is connected.
  useEffect(() => {
    check(target);
  }, []);
  useEffect(() => {
    if (isEditing || !RECHECKED_STATES.includes(status.state)) return;
    const timer = setTimeout(() => check(target), RECHECK_MS);
    return () => clearTimeout(timer);
  }, [status, target, isEditing]);

  const currentAddress = () => {
    if (status.state === 'connected' || status.state === 'noModels') return status.server.baseUrl;
    if (status.state === 'offline') return status.baseUrl;
    return '';
  };

  const openEditor = (baseUrl = currentAddress()) => {
    latestRequest.current++;
    setAddress(displayAddress(baseUrl));
    setFormError(undefined);
    setIsEditing(true);
  };

  const onConnect = async () => {
    if (isConnecting) return;
    const baseUrl = normalizeBaseUrl(address);
    if (!baseUrl) {
      setFormError('invalidUrl');
      return;
    }
    const key = apiKey.trim() || undefined;
    const request = ++latestRequest.current;
    setIsConnecting(true);
    try {
      const found = await probeLocalServer(baseUrl, key);
      if (request !== latestRequest.current) return;
      setTarget({ baseUrl, apiKey: key });
      setIsEditing(false);
      setFormError(undefined);
      show(found);
    } catch (err) {
      // The previous error stays until this one replaces it, so the form doesn't jump.
      if (request === latestRequest.current) {
        setFormError(err instanceof LocalServerError ? err.code : 'unreachable');
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const onFindAutomatically = () => {
    setIsEditing(false);
    setFormError(undefined);
    setTarget('defaults');
    check('defaults');
  };

  const onSelectModel = (id: string) => {
    setPickedModel(id);
    onModelPicked?.(localModelRef(id));
  };

  // Name, address and models each stay on one line; lines break only between them.
  const serverLine = (server: { baseUrl: string; serverName?: string }, online: boolean) => (
    <div className="sz:flex sz:flex-wrap sz:items-center sz:gap-x-[6px]">
      <span aria-hidden className={`sz-square ${online ? '' : 'sz-square-off'}`} />
      {server.serverName && <span className="sz:whitespace-nowrap sz:font-semibold">{server.serverName}</span>}
      <span className="sz:whitespace-nowrap sz:text-muted">{displayAddress(server.baseUrl)}</span>
    </div>
  );

  const message = (title: string, hint: string) => (
    <div className="sz:flex sz:flex-col">
      <span className="sz:font-semibold">{title}</span>
      <span className="sz:text-muted">{hint}</span>
    </div>
  );

  const otherAddress = (label: string) => (
    <div className="sz-ends">
      <button type="button" className="sz-words" onClick={() => openEditor()}>
        {label}
      </button>
    </div>
  );

  const code = 'sz:self-start sz:px-[6px] sz:py-[2px] sz:rounded-[4px] sz:border sz:border-line sz:font-mono sz:text-[12px] sz:break-all sz:select-all';

  const connectOnEnter = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) void onConnect();
  };

  let content: ReactNode = null;
  if (isEditing) {
    content = (
      <>
        <label htmlFor={addressId} className="sz:text-muted">
          {t('local.serverAddress')}
        </label>
        <input
          id={addressId}
          className="sz-typed sz:font-mono"
          placeholder="localhost:11434"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          onKeyDown={connectOnEnter}
          autoFocus
        />
        {(formError === 'unauthorized' || apiKey) && (
          <Input.Password
            placeholder={t('local.apiKeyOptional')}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            onPressEnter={onConnect}
          />
        )}
        {formError && (
          <div role="alert" className="sz:flex sz:flex-col sz:gap-[4px]">
            <span>{t(`local.${formError}`)}</span>
            {formError === 'forbidden' && (
              <code className={code}>
                {/* chrome-extension:// or moz-extension:// plus the host. Ollama won't start with a
                    safari-web-extension:// origin that has no wildcard ("bad origin"). */}
                OLLAMA_ORIGINS=
                {chrome.runtime.getURL('/').startsWith('safari-web-extension:')
                  ? 'safari-web-extension://*'
                  : chrome.runtime.getURL('/').slice(0, -1)}
              </code>
            )}
          </div>
        )}
        <div className="sz-ends sz:items-center sz:gap-x-[16px]">
          <button type="button" className="sz-words" onClick={onFindAutomatically}>
            {t('local.findAutomatically')}
          </button>
          <button type="button" className="sz-filled" onClick={onConnect}>
            <BeatLabel loading={isConnecting}>{t('local.connect')}</BeatLabel>
          </button>
        </div>
      </>
    );
  } else if (status.state === 'connected') {
    content = (
      <>
        {serverLine(status.server, true)}
        <div className="sz:flex sz:flex-wrap sz:gap-[4px]">
          {status.server.models.map((model) => (
            <span key={model.id} className="sz:px-[6px] sz:rounded-[4px] sz:border sz:border-line sz:font-mono sz:text-[12px]">
              {model.id}
            </span>
          ))}
        </div>
        {pickModel && (
          <Pick
            wide
            label={t('local.selectModel')}
            value={pickedModel}
            onChange={onSelectModel}
            options={status.server.models.map((model) => ({ value: model.id, label: model.id }))}
          />
        )}
        {otherAddress(t('local.changeAddress'))}
      </>
    );
  } else if (status.state === 'noModels') {
    const isOllama = status.server.kind === 'ollama';
    content = (
      <>
        {serverLine(status.server, false)}
        {message(
          t('local.noModelsTitle'),
          t(isOllama ? 'local.noModelsHintOllama' : 'local.noModelsHint')
        )}
        {isOllama && <code className={code}>ollama pull gemma4:12b</code>}
        {otherAddress(t('local.useOtherAddress'))}
      </>
    );
  } else if (status.state === 'notFound') {
    content = (
      <>
        {message(t('local.notFoundTitle'), t('local.notFoundHint'))}
        {otherAddress(t('local.useOtherAddress'))}
      </>
    );
  } else if (status.state === 'offline') {
    content = (
      <>
        {serverLine({ baseUrl: status.baseUrl }, false)}
        {message(t('local.offlineTitle'), t('local.offlineHint'))}
        {otherAddress(t('local.changeAddress'))}
      </>
    );
  }

  return (
    <div className="sz:flex sz:flex-col sz:gap-[8px] sz:w-full sz:min-w-0 sz:text-[13px] sz:leading-[18px]">{content}</div>
  );
}

import Icon from '@/components/Parts/Icon';
import Info from '@/components/Parts/Info';
import Menu from '@/components/Parts/Menu';
import { MAX_ATTACHED_TABS } from '@/config/constants';
import { OFFICE_FILE_ACCEPT, TEXT_FILE_ACCEPT } from '@/lib/tabText';
import { isWebStorePage } from '@/lib/webStore';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

export const isWebTab = (tab: chrome.tabs.Tab) =>
  tab.id !== undefined && /^https?:/.test(tab.url ?? '');

// A tab's icon, title and site, as the attach list and the @ list show it.
export const TabSummary = ({ tab }: { tab: chrome.tabs.Tab }) => {
  const { t } = useTranslation();
  return (
    <>
      {tab.favIconUrl ? (
        <img src={tab.favIconUrl} alt="" className="sz:w-[16px] sz:h-[16px] sz:shrink-0" />
      ) : (
        <Icon name="tab" size={16} />
      )}
      <span className="sz:min-w-0 sz:flex-1">
        <span className="sz:block sz:truncate">{tab.title || tab.url}</span>
        {/* A Web Store tab can't be attached; its (i) says why. The @ list leaves those tabs out,
            so the (i) never lands inside its row buttons. */}
        <span className="sz:flex sz:items-center sz:gap-[4px] sz:text-[12px] sz:leading-[16px] sz:text-muted">
          <span className="sz:min-w-0 sz:truncate">
            {tab.discarded ? t('chat.tabAsleep') : new URL(tab.url!).host}
          </span>
          {isWebStorePage(tab.url) ? <Info text={t('chat.webStorePage')} /> : null}
        </span>
      </span>
    </>
  );
};

// The web tabs open in this window, to attach to the next question or take off. The count against
// the limit says why the other tabs are off once it is reached.
const OpenTabs = ({
  tabs,
  attachedTabIds,
  attachedTotal,
  onToggleTab,
  onToggleAllTabs,
  open,
  onChanged,
}: {
  tabs: chrome.tabs.Tab[];
  attachedTabIds: number[];
  attachedTotal: number;
  onToggleTab: (tab: chrome.tabs.Tab, attach: boolean) => void;
  onToggleAllTabs: (tabs: chrome.tabs.Tab[], attach: boolean) => void;
  open: boolean;
  onChanged: () => void;
}) => {
  const { t } = useTranslation();
  // While the list is open, a tab that goes to another page or changes its title shows it there.
  useEffect(() => {
    if (!open) return;
    const refresh = (_tabId: number, change: chrome.tabs.TabChangeInfo) => {
      if (change.title || change.url || change.favIconUrl) onChanged();
    };
    chrome.tabs.onUpdated.addListener(refresh);
    return () => chrome.tabs.onUpdated.removeListener(refresh);
  }, [open]);
  const full = attachedTotal >= MAX_ATTACHED_TABS;
  // "Select all" takes the tabs with a page to read, as many as still fit; once they are all in,
  // or no more fit, it becomes "Clear all".
  const readableTabs = tabs.filter((tab) => !tab.discarded && !isWebStorePage(tab.url));
  const attachedCount = readableTabs.filter((tab) => attachedTabIds.includes(tab.id!)).length;
  const clearsAll = attachedCount > 0 && (attachedCount === readableTabs.length || full);

  return (
    <>
      <div className="sz-attach-tabs sz-item">
        <Icon name="tab" size={18} />
        <span>{t('chat.attachTabs')}</span>
        {attachedTotal > 0 ? (
          <span className="sz:tabular-nums sz:text-[12px] sz:text-muted">
            {attachedTotal} / {MAX_ATTACHED_TABS}
          </span>
        ) : null}
        {readableTabs.length > 1 ? (
          <button
            type="button"
            disabled={!clearsAll && full}
            onClick={() => onToggleAllTabs(readableTabs, !clearsAll)}
            className="sz-words sz:ml-auto"
          >
            {clearsAll ? t('chat.deselectAllTabs') : t('chat.selectAllTabs')}
          </button>
        ) : null}
      </div>
      {/* Four tabs show, each row 48px high; the rest scroll. */}
      <div className="sz-attach-tabs-list sz:max-h-[192px] sz:overflow-y-auto sz:[scrollbar-width:thin]">
        {tabs.length === 0 ? <div className="sz-small sz:px-[10px] sz:py-[6px]">{t('chat.noOpenTabs')}</div> : null}
        {tabs.map((tab) => {
          const attached = attachedTabIds.includes(tab.id!);
          // A discarded tab has no page to read until it is opened again; a Web Store tab never
          // has one. Off without `disabled`, so the (i) on a Web Store tab still answers the pointer.
          const disabled = !attached && (full || Boolean(tab.discarded) || isWebStorePage(tab.url));
          return (
            <div
              key={tab.id}
              role="checkbox"
              tabIndex={disabled ? -1 : 0}
              aria-checked={attached}
              aria-disabled={disabled}
              aria-label={tab.title || tab.url}
              onClick={() => !disabled && onToggleTab(tab, !attached)}
              onKeyDown={(e) => {
                if (disabled || e.target !== e.currentTarget || (e.key !== ' ' && e.key !== 'Enter')) return;
                e.preventDefault();
                onToggleTab(tab, !attached);
              }}
              className={`sz-item sz:min-h-[48px] ${disabled ? 'sz-item-off' : 'sz-item-press'}`}
            >
              <TabSummary tab={tab} />
              <span className="sz-tick">
                <Icon name="tick" size={12} width={2.5} />
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
};

// The + button: what goes with the next question. PDF and text files, images, a capture of what the
// current tab shows for models that read images (a dragged part has its own button), and open tabs.
const AttachMenu = ({
  attachedTabIds,
  attachedTotal,
  imagesSupported,
  onPickFiles,
  onPickImages,
  onCapture,
  onToggleTab,
  onToggleAllTabs,
}: {
  attachedTabIds: number[];
  // The tabs and files the next message has, which share the MAX_ATTACHED_TABS limit.
  attachedTotal: number;
  imagesSupported: boolean;
  onPickFiles: (files: File[]) => void;
  onPickImages: (files: File[]) => void;
  onCapture: () => void;
  onToggleTab: (tab: chrome.tabs.Tab, attach: boolean) => void;
  onToggleAllTabs: (tabs: chrome.tabs.Tab[], attach: boolean) => void;
}) => {
  const { t } = useTranslation();
  const fileInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const [tabs, setTabs] = useState<chrome.tabs.Tab[]>([]);
  const readTabs = async () => setTabs((await chrome.tabs.query({ currentWindow: true })).filter(isWebTab));
  const full = attachedTotal >= MAX_ATTACHED_TABS;
  const picked = (close: () => void, onPick: (files: File[]) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;
    close();
    onPick(files);
  };
  const imageRow = (icon: 'image' | 'shot', words: string, onClick: () => void) => (
    <button type="button" disabled={!imagesSupported} onClick={onClick} className="sz-item">
      <Icon name={icon} size={18} />
      <span>
        {words}
        {imagesSupported ? null : (
          <span className="sz:block sz:text-[12px] sz:leading-[16px] sz:text-muted">{t('chat.imageUploadNotSupported')}</span>
        )}
      </span>
    </button>
  );

  return (
    <Menu
      hint={t('chat.attach')}
      className="sz-attach-menu sz:w-[304px]"
      onOpen={readTabs}
      trigger={(open) => (
        <button type="button" aria-label={t('chat.attach')} aria-haspopup="true" aria-expanded={open} className="sz-mark">
          <Icon name="clip" />
        </button>
      )}
    >
      {(close, open) => (
        <>
          {full ? (
            <div className="sz-small sz:px-[10px] sz:py-[6px]">{t('chat.attachLimit', { max: MAX_ATTACHED_TABS })}</div>
          ) : null}
          <input
            ref={fileInput}
            type="file"
            accept={`application/pdf,.pdf,${OFFICE_FILE_ACCEPT},text/*,${TEXT_FILE_ACCEPT}`}
            multiple
            hidden
            onChange={picked(close, onPickFiles)}
          />
          {/* The (i) lies over the row beside its button, not inside it, so pressing it doesn't open
              the file picker. */}
          <div className="sz:relative">
            <button type="button" disabled={full} onClick={() => fileInput.current?.click()} className="sz-item sz:pr-[36px]">
              <Icon name="file" size={18} />
              {t('chat.attachFile')}
            </button>
            <span className="sz:absolute sz:right-[10px] sz:top-1/2 sz:-translate-y-1/2 sz:flex">
              <Info text={t('chat.attachFileTypes')} />
            </span>
          </div>
          <input ref={imageInput} type="file" accept="image/*" multiple hidden onChange={picked(close, onPickImages)} />
          {imageRow('image', t('chat.imageUpload'), () => imageInput.current?.click())}
          {imageRow('shot', t('chat.captureScreen'), () => {
            close();
            onCapture();
          })}
          <div className="sz-apart" />
          <OpenTabs
            tabs={tabs}
            attachedTabIds={attachedTabIds}
            attachedTotal={attachedTotal}
            onToggleTab={onToggleTab}
            onToggleAllTabs={onToggleAllTabs}
            open={open}
            onChanged={() => void readTabs()}
          />
        </>
      )}
    </Menu>
  );
};

export default AttachMenu;

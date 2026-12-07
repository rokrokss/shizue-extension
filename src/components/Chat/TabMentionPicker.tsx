import { isWebTab, TabSummary } from '@/components/Chat/AttachMenu';
import Icon from '@/components/Parts/Icon';
import { BARE } from '@/components/Parts/Menu';
import { MAX_ATTACHED_TABS } from '@/config/constants';
import { isWebStorePage } from '@/lib/webStore';
import { Popover } from 'antd';
import { forwardRef, ReactNode, useEffect, useImperativeHandle, useState } from 'react';
import { useTranslation } from 'react-i18next';

// Chrome's tab group colors, as its tab strip draws them.
const GROUP_COLORS: Record<string, string> = {
  grey: '#5F6368',
  blue: '#1A73E8',
  red: '#D93025',
  yellow: '#F9AB00',
  green: '#188038',
  pink: '#D01884',
  purple: '#A142F4',
  cyan: '#007B83',
  orange: '#FA903E',
};

type Row =
  | { kind: 'group'; group: chrome.tabGroups.TabGroup; tabs: chrome.tabs.Tab[] }
  | { kind: 'tab'; tab: chrome.tabs.Tab }
  | { kind: 'allowGroups' };

export interface TabMentionPickerHandle {
  // Arrow keys, Enter, Tab and Escape while the list is open; true when the key was used.
  handleKey: (e: React.KeyboardEvent) => boolean;
}

// Typing @ in the chat box lists this window's web tabs, and its tab groups once the user lets
// Shizue read their names (the optional tabGroups permission, asked for here, not at install).
// The text after @ narrows the list; picking a tab or group attaches it.
const TabMentionPicker = forwardRef<
  TabMentionPickerHandle,
  {
    query: string | null;
    attachedTabIds: number[];
    attachedCount: number;
    onPick: (tabs: chrome.tabs.Tab[]) => void;
    onClose: () => void;
    children: ReactNode;
  }
>(({ query, attachedTabIds, attachedCount, onPick, onClose, children }, ref) => {
  const { t } = useTranslation();
  const [tabs, setTabs] = useState<chrome.tabs.Tab[]>([]);
  const [groups, setGroups] = useState<chrome.tabGroups.TabGroup[] | null>(null);
  const [active, setActive] = useState(0);
  const open = query !== null;
  const room = MAX_ATTACHED_TABS - attachedCount;

  const load = async () => {
    setTabs((await chrome.tabs.query({ currentWindow: true })).filter(isWebTab));
    const allowed = await chrome.permissions.contains({ permissions: ['tabGroups'] });
    setGroups(
      allowed ? await chrome.tabGroups.query({ windowId: chrome.windows.WINDOW_ID_CURRENT }) : null
    );
  };

  useEffect(() => {
    if (open) void load();
  }, [open]);

  useEffect(() => setActive(0), [query]);

  const needle = (query ?? '').toLowerCase();
  const matches = (text?: string) => (text ?? '').toLowerCase().includes(needle);
  const pickable = (tab: chrome.tabs.Tab) =>
    !attachedTabIds.includes(tab.id!) && !tab.discarded && !isWebStorePage(tab.url);
  const rows: Row[] = [
    ...(groups ?? [])
      .map((group) => ({
        kind: 'group' as const,
        group,
        tabs: tabs.filter((tab) => tab.groupId === group.id && pickable(tab)),
      }))
      .filter((row) => row.tabs.length > 0 && matches(row.group.title || t('chat.untitledGroup'))),
    ...tabs
      .filter((tab) => pickable(tab) && (matches(tab.title) || matches(new URL(tab.url!).host)))
      .map((tab) => ({ kind: 'tab' as const, tab })),
    ...(groups === null && !needle ? [{ kind: 'allowGroups' as const }] : []),
  ];

  const pick = async (row: Row) => {
    if (row.kind === 'allowGroups') {
      // Chrome shows its own prompt; the chat box gets focus back once it closes.
      if (await chrome.permissions.request({ permissions: ['tabGroups'] })) await load();
      return;
    }
    if (room <= 0) return;
    onPick(row.kind === 'group' ? row.tabs.slice(0, room) : [row.tab]);
  };

  useImperativeHandle(ref, () => ({
    handleKey: (e) => {
      if (!open) return false;
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (rows.length === 0) return false;
        const step = e.key === 'ArrowDown' ? 1 : -1;
        setActive((current) => (current + step + rows.length) % rows.length);
      } else if ((e.key === 'Enter' || e.key === 'Tab') && rows[active]) {
        void pick(rows[active]);
      } else {
        return false;
      }
      e.preventDefault();
      return true;
    },
  }));

  const content = (
    // mousedown would move focus out of the chat box and close the list before the click lands.
    <div
      className="sz-tab-mention sz-items sz:w-[304px] sz:max-h-[288px]"
      onMouseDown={(e) => e.preventDefault()}
    >
      {room <= 0 ? (
        <div className="sz-small sz:px-[10px] sz:py-[6px]">
          {t('chat.attachLimit', { max: MAX_ATTACHED_TABS })}
        </div>
      ) : null}
      {rows.length === 0 ? (
        <div className="sz-small sz:px-[10px] sz:py-[6px]">{t('chat.noMatchingTabs')}</div>
      ) : (
        rows.map((row, index) => (
          <button
            key={
              row.kind === 'group'
                ? `group-${row.group.id}`
                : row.kind === 'tab'
                  ? `tab-${row.tab.id}`
                  : 'allow'
            }
            type="button"
            disabled={row.kind !== 'allowGroups' && room <= 0}
            onMouseEnter={() => setActive(index)}
            onClick={() => void pick(row)}
            className={`sz-item sz:min-h-[48px] ${index === active ? 'sz-item-under' : ''}`}
          >
            {row.kind === 'group' ? (
              <>
                <span
                  className="sz:w-[12px] sz:h-[12px] sz:shrink-0 sz:rounded-full sz:mx-[2px]"
                  style={{ backgroundColor: GROUP_COLORS[row.group.color] ?? GROUP_COLORS.grey }}
                />
                <span className="sz:min-w-0 sz:flex-1">
                  <span className="sz:block sz:truncate">{row.group.title || t('chat.untitledGroup')}</span>
                  <span className="sz:block sz:truncate sz:text-[12px] sz:leading-[16px] sz:text-muted">
                    {t('chat.groupTabs', { count: row.tabs.length })}
                  </span>
                </span>
              </>
            ) : row.kind === 'tab' ? (
              <TabSummary tab={row.tab} />
            ) : (
              <>
                <Icon name="group" size={16} />
                <span className="sz:min-w-0 sz:flex-1">
                  <span className="sz:block">{t('chat.showTabGroups')}</span>
                  <span className="sz:block sz:text-[12px] sz:leading-[16px] sz:text-muted">{t('chat.showTabGroupsHint')}</span>
                </span>
              </>
            )}
          </button>
        ))
      )}
    </div>
  );

  return (
    <Popover content={content} open={open} placement="topLeft" arrow={false} trigger={[]} styles={BARE}>
      {/* The list is placed against a DOM element; the chat box's ref is not one. */}
      <div className="sz:w-full">{children}</div>
    </Popover>
  );
});

export default TabMentionPicker;

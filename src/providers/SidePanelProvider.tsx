import {
  isSelectionActionType,
  MESSAGE_UPDATE_PANEL_INIT_DATA,
  MESSAGE_WAIT_PANEL_SUMMARY,
  STORAGE_GLOBAL_STATE,
} from '@/config/constants';
import { chatStatusAtom, isChatWaiting } from '@/hooks/chat';
import {
  browserControlRequestedAtom,
  continueSelectionAtom,
  formFillRequestAtom,
  guideSiteRequestAtom,
  sidePanelHydratedAtom,
  threadIdAtom,
  updateGlobalStateAtom,
} from '@/hooks/global';
import { useTranslateTargetLanguageValue } from '@/hooks/language';
import { addMessage, addMessages, createThread, loadThread } from '@/lib/indexDB';
import { nextPageLine } from '@/lib/pageLines';
import { getSelectionActionPrompt, getSummarizePageTextPrompt } from '@/lib/prompts';
import { readStorage } from '@/lib/storageBackend';
import { debugLog, errorLog } from '@/logs';
import { useAtomValue, useSetAtom, useStore } from 'jotai';
import { ReactNode, startTransition, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

// The memo and word list pages, which an action that starts a chat leaves.
const isOutsideChat = () => ['#/shizue-memo', '#/shizue-words'].includes(window.location.hash);

const SidePanelProvider = ({
  loadingComponent,
  children,
}: {
  loadingComponent: ReactNode;
  children: ReactNode;
}) => {
  const [panelInitialized, setPanelInitialized] = useState(false);
  const sidePanelHydrated = useAtomValue(sidePanelHydratedAtom);
  const setThreadId = useSetAtom(threadIdAtom);
  const updateGlobalState = useSetAtom(updateGlobalStateAtom);
  const store = useStore();
  const chatStatus = useAtomValue(chatStatusAtom);
  const targetLanguage = useTranslateTargetLanguageValue();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const isProcessingActionRef = useRef(false);
  const actionRefreshPendingRef = useRef(false);
  const refreshActionRef = useRef<() => Promise<void>>(async () => {});

  const rollbackActionType = useCallback(async () => {
    // Clear once through the atom so its selected thread and storage stay in sync.
    await updateGlobalState({
      actionType: 'chat',
      summaryTitle: undefined,
      summaryPageLink: undefined,
      summaryText: undefined,
      selectionText: undefined,
      xray: undefined,
      selectionCard: undefined,
      imageBase64: undefined,
      imageUrl: undefined,
      formFillTabId: undefined,
      formFillFrameId: undefined,
      guideSite: undefined,
    });
  }, [updateGlobalState]);

  const getInitData = useCallback(async () => {
    if (!sidePanelHydrated) return;
    if (isProcessingActionRef.current) {
      actionRefreshPendingRef.current = true;
      debugLog('SidePanelProvider: [getInitData] already processing action, skipping');
      return;
    }
    
    // Lock before reading storage: mount, storage and message events can arrive together.
    isProcessingActionRef.current = true;
    try {
      await chrome.runtime.sendMessage({ action: MESSAGE_WAIT_PANEL_SUMMARY });
      const initData = await readStorage<GlobalState>(STORAGE_GLOBAL_STATE);
      // Continue the current panel's conversation only. Legacy storage may still
      // contain a threadId from a panel that has already been closed.
      const threadId = store.get(threadIdAtom);
      debugLog('initData', initData);
    
      if (initData?.actionType === 'fillForm') {
        // A card over the chat, not a message, so a running answer doesn't hold it back.
        await rollbackActionType();
        store.set(guideSiteRequestAtom, null);
        const { formFillTabId, formFillFrameId } = initData;
        if (formFillTabId !== undefined) {
          store.set(formFillRequestAtom, { tabId: formFillTabId, frameId: formFillFrameId ?? 0, at: Date.now() });
        }
        if (isOutsideChat()) navigate('/');
      } else if (initData?.actionType === 'translationGuide') {
        // The settings stand over the chat too.
        await rollbackActionType();
        if (initData.guideSite) store.set(guideSiteRequestAtom, { site: initData.guideSite, at: Date.now() });
        if (isOutsideChat()) navigate('/');
      } else if (isChatWaiting(store.get(chatStatusAtom))) {
        debugLog('SidePanelProvider: [getInitData] skip initData while a chat is running');
        return;
      } else if (initData?.actionType === 'chat' && isOutsideChat()) {
        debugLog('SidePanelProvider: [getInitData] skip initData for actionType chat outside the chat');
        return;
      } else if (initData?.actionType === 'askForSummary') {
        // Clear the action immediately to prevent duplicate processing
        await rollbackActionType();
        const {
          summaryTitle,
          summaryText,
          summaryPageLink,
          summaryVideo,
          summaryCaptions,
          summaryStoryboard,
          summaryPdf,
        } = initData;

        debugLog('SidePanelProvider: [getInitData] summaryTitle', summaryTitle);
        debugLog('SidePanelProvider: [getInitData] threadId', threadId);

        let isNewThread = false;

        const outsideChat = isOutsideChat();

        let tid = threadId;
        if (!tid || outsideChat) {
          tid = await createThread(summaryTitle!.slice(0, 20));
          isNewThread = true;
        }

        const summarizePageTextPrompt = getSummarizePageTextPrompt(
          summaryTitle!,
          summaryText!,
          !!summaryCaptions,
          !!summaryPdf,
          isNewThread ? 1 : nextPageLine(await loadThread(tid))
        );

        await addMessage({
          id: crypto.randomUUID(),
          threadId: tid,
          role: 'human',
          actionType: 'askForSummary',
          summaryTitle: summaryTitle,
          summaryPageLink: summaryPageLink,
          summaryVideo: summaryVideo,
          summaryCaptions: summaryCaptions,
          ...(summaryStoryboard ? { summaryStoryboard } : {}),
          ...(summaryPdf ? { summaryPdf } : {}),
          translateMode: false,
          content: summarizePageTextPrompt,
          createdAt: Date.now(),
          done: true,
          onInterrupt: false,
          stopped: false,
        });

        debugLog('SidePanelProvider: [getInitData] setThreadId', tid);

        if (isNewThread) {
          await setThreadId(tid);
        }

        if (outsideChat) {
          debugLog('SidePanelProvider: [getInitData] navigate to /');
          navigate('/');
        }
      } else if (initData && isSelectionActionType(initData.actionType)) {
        // Clear the action immediately to prevent duplicate processing
        await rollbackActionType();
        const actionType = initData.actionType;
        const { selectionText, summaryTitle, summaryPageLink, xray } = initData;

        debugLog('SidePanelProvider: [getInitData] selection action', actionType);
        debugLog('SidePanelProvider: [getInitData] threadId', threadId);

        let isNewThread = false;
        const outsideChat = isOutsideChat();

        let tid = threadId;
        if (!tid || outsideChat) {
          tid = await createThread(selectionText!.slice(0, 20));
          isNewThread = true;
        }

        await addMessage({
          id: crypto.randomUUID(),
          threadId: tid,
          role: 'human',
          actionType,
          summaryTitle,
          summaryPageLink,
          selectionText,
          content: getSelectionActionPrompt(
            actionType,
            selectionText!,
            summaryTitle ?? '',
            targetLanguage,
            xray
          ),
          createdAt: Date.now(),
          done: true,
          onInterrupt: false,
          stopped: false,
        });

        debugLog('SidePanelProvider: [getInitData] setThreadId', tid);

        if (isNewThread) {
          await setThreadId(tid);
        }

        if (outsideChat) {
          debugLog('SidePanelProvider: [getInitData] navigate to /');
          navigate('/');
        }
      } else if (initData?.actionType === 'attachSelection') {
        await rollbackActionType();
        // The chat box takes it as pasted text (Chat/ChatInput.tsx).
        if (initData.selectionText) store.set(continueSelectionAtom, initData.selectionText);
        if (isOutsideChat()) navigate('/');
      } else if (initData?.actionType === 'selectionCard') {
        await rollbackActionType();
        const { selectionText, summaryTitle, summaryPageLink, xray, selectionCard } = initData;
        if (selectionText && selectionCard) {
          const outsideChat = isOutsideChat();
          let tid = threadId;
          const isNewThread = !tid || outsideChat;
          if (isNewThread) tid = await createThread(selectionText.slice(0, 20));
          // The card's question as the side panel would have asked it, so the chat goes on from there.
          const action = (
            {
              translate: 'translateSelection',
              explain: 'explainSelection',
              summarize: 'summarizeSelection',
              lookup: 'xraySelection',
            } as const
          )[selectionCard.task as 'translate' | 'explain' | 'summarize' | 'lookup'];
          const now = Date.now();
          const common = { threadId: tid!, done: true, onInterrupt: false, stopped: false };
          await addMessages([
            action
              ? {
                  ...common,
                  id: crypto.randomUUID(),
                  role: 'human',
                  actionType: action,
                  summaryTitle,
                  summaryPageLink,
                  selectionText,
                  content: getSelectionActionPrompt(
                    action,
                    selectionText,
                    summaryTitle ?? '',
                    selectionCard.language ?? targetLanguage,
                    xray
                  ),
                  createdAt: now,
                }
              : {
                  ...common,
                  id: crypto.randomUUID(),
                  role: 'human',
                  actionType: 'chat',
                  content: selectionCard.question ?? '',
                  attachments: [
                    {
                      title: t('selectionToolbar.selectedText'),
                      url: '',
                      text: selectionText,
                      pasted: true,
                    },
                  ],
                  createdAt: now,
                },
            {
              ...common,
              id: crypto.randomUUID(),
              role: 'ai',
              actionType: 'chat',
              content: selectionCard.answer,
              createdAt: now + 1,
            },
          ]);
          if (isNewThread) await setThreadId(tid);
          if (outsideChat) navigate('/');
        }
      } else if (initData?.actionType === 'browserControl') {
        debugLog('SidePanelProvider: [getInitData] browserControl');
        await rollbackActionType();
        // The chat starts a new chat with browser control on (Chat/index.tsx).
        store.set(browserControlRequestedAtom, true);
        if (isOutsideChat()) navigate('/');
      } else if (initData?.actionType === 'words') {
        await rollbackActionType();
        if (window.location.hash !== '#/shizue-words') navigate('/shizue-words');
      } else if (initData?.actionType === 'describeImage') {
        // Clear the action immediately to prevent duplicate processing
        await rollbackActionType();
        const { imageBase64, imageUrl } = initData;

        debugLog('SidePanelProvider: [getInitData] describeImage', imageUrl);
        debugLog('SidePanelProvider: [getInitData] threadId', threadId);

        if (!imageBase64) {
          debugLog('SidePanelProvider: [getInitData] imageBase64 is undefined');
          return;
        }

        let isNewThread = false;
        const outsideChat = isOutsideChat();

        let tid = threadId;
        if (!tid || outsideChat) {
          tid = await createThread(t('chat.describeImageRequest'));
          isNewThread = true;
        }

        // Base64 이미지 처리 (File 변환은 필요시에만)
        await addMessage({
          id: crypto.randomUUID(),
          threadId: tid,
          role: 'human',
          actionType: 'describeImage',
          content: t('chat.describeImageRequest'),
          images: [imageBase64],
          createdAt: Date.now(),
          done: true,
          onInterrupt: false,
          stopped: false,
        });

        debugLog('SidePanelProvider: [getInitData] setThreadId', tid);

        if (isNewThread) {
          await setThreadId(tid);
        }

        if (outsideChat) {
          debugLog('SidePanelProvider: [getInitData] navigate to /');
          navigate('/');
        }
      } else if (initData?.actionType === 'extractImageText') {
        // Clear the action immediately to prevent duplicate processing
        await rollbackActionType();
        const { imageBase64, imageUrl } = initData;

        debugLog('SidePanelProvider: [getInitData] extractImageText', imageUrl);
        debugLog('SidePanelProvider: [getInitData] threadId', threadId);

        if (!imageBase64) {
          debugLog('SidePanelProvider: [getInitData] imageBase64 is undefined');
          return;
        }

        let isNewThread = false;
        const outsideChat = isOutsideChat();

        let tid = threadId;
        if (!tid || outsideChat) {
          tid = await createThread(t('chat.extractImageTextRequest'));
          isNewThread = true;
        }

        await addMessage({
          id: crypto.randomUUID(),
          threadId: tid,
          role: 'human',
          actionType: 'extractImageText',
          content: t('chat.extractImageTextRequest'),
          images: [imageBase64],
          createdAt: Date.now(),
          done: true,
          onInterrupt: false,
          stopped: false,
        });

        debugLog('SidePanelProvider: [getInitData] setThreadId', tid);

        if (isNewThread) {
          await setThreadId(tid);
        }

        if (outsideChat) {
          debugLog('SidePanelProvider: [getInitData] navigate to /');
          navigate('/');
        }
      }
    } catch (error) {
      errorLog('Unable to initialize the side panel action', error);
    } finally {
      isProcessingActionRef.current = false;
      if (actionRefreshPendingRef.current) {
        actionRefreshPendingRef.current = false;
        void refreshActionRef.current();
      } else {
        // HashRouter moves to a navigate() above in a transition. Shown sooner on its own, the routes
        // of a panel just opened would render '/' first, whose redirect to /chat replaces the memo
        // or word list page.
        startTransition(() => setPanelInitialized(true));
      }
    }
  }, [sidePanelHydrated, setThreadId, rollbackActionType, chatStatus, navigate, t, targetLanguage, store]);
  refreshActionRef.current = getInitData;

  // Not async: Chrome takes a listener's returned promise as its reply, so an async listener here
  // answered every message (e.g. a content script's translation batch) with undefined before the
  // background could.
  const handleMessage = useCallback(
    (request: any) => {
      if (request.action === MESSAGE_UPDATE_PANEL_INIT_DATA) {
        debugLog('handleMessage: MESSAGE_UPDATE_PANEL_INIT_DATA');
        void getInitData();
      }
    },
    [getInitData]
  );

  useEffect(() => {
    if (!sidePanelHydrated) return;
    getInitData();
  }, [sidePanelHydrated, getInitData]);

  useEffect(() => {
    const handleStorage = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      const action = changes[STORAGE_GLOBAL_STATE]?.newValue?.actionType;
      if (area === 'local' && action && action !== 'chat') void getInitData();
    };
    chrome.runtime.onMessage.addListener(handleMessage);
    chrome.storage.onChanged.addListener(handleStorage);

    return () => {
      chrome.runtime.onMessage.removeListener(handleMessage);
      chrome.storage.onChanged.removeListener(handleStorage);
    };
  }, [handleMessage, getInitData]);

  return <>{sidePanelHydrated && panelInitialized ? children : loadingComponent}</>;
};

export default SidePanelProvider;

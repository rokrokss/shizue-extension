import AttachMenu from '@/components/Chat/AttachMenu';
import AttachmentChips, { AttachedItem } from '@/components/Chat/AttachmentChips';
import ModelMenu from '@/components/Chat/ModelMenu';
import TabMentionPicker, { TabMentionPickerHandle } from '@/components/Chat/TabMentionPicker';
import PastFindsCard from '@/components/Chat/PastFindsCard';
import ToolsMenu from '@/components/Chat/ToolsMenu';
import Footer from '@/components/Footer';
import { BeatLabel } from '@/components/Parts/Beat';
import Icon from '@/components/Parts/Icon';
import Mark from '@/components/Parts/Mark';
import Notice from '@/components/Parts/Notice';
import { LONG_PASTE_CHARS, MAX_ATTACHED_TABS, SUMMARY_PAGE_TEXT_MAX_CHARS } from '@/config/constants';
import { VALUES } from '@/config/values';
import { PDF_UNREADABLE, requestPageSummary } from '@/services/pageSummary';
import { useActiveWebTab } from '@/hooks/activeTab';
import { ChatStatus, isChatWaiting, useReasoningEffort, useWebSearch } from '@/hooks/chat';
import {
  continueConversationAtom,
  continueSelectionAtom,
  continueTabsAtom,
  threadIdAtom,
} from '@/hooks/global';
import { useThemeValue } from '@/hooks/layout';
import { draftKeyOf, loadChatDraft, saveChatDraft } from '@/lib/chatDrafts';
import { useBrainConnected } from '@/hooks/brain';
import {
  brainFoundCount,
  brainTalkText,
  brainText,
  MOST_CONVERSATIONS,
  type BrainFailure,
} from '@/lib/brain';
import { pastFindsText, type PastFinds } from '@/lib/chatLookup';
import {
  findOpenTabPages,
  readConversation,
  requestHistoryPermission,
  searchBrain,
  searchPast,
} from '@/services/chatLookup';
import { useChatModel, useLocalServerValue, useModelOptions } from '@/hooks/models';
import type { PageAttachment } from '@/lib/indexDB';
import {
  isChatGPTModel,
  modelSupportsImages,
  modelSupportsWebSearch,
  reasoningEffortsFor,
} from '@/lib/modelRegistry';
import { BASE_REASONING_EFFORTS, effortWithin } from '@/lib/reasoning';
import { panelPageTab, withPageShown } from '@/lib/panelHost';
import { MAX_QUESTION_LINKS, questionLinks, readQuestionLink } from '@/lib/questionLinks';
import { cancelRegion, cropCapture, selectRegion } from '@/lib/regionCapture';
import {
  isOfficeFile,
  isPdfFile,
  isPdfTab,
  isTextFile,
  PageRead,
  PageText,
  readOfficeFile,
  readPdfPage,
  readTabPage,
  readTextFile,
  readVideoTab,
  toPageAttachments,
} from '@/lib/tabText';
import { videoKey } from '@/lib/videoTranscript';
import { currentVideoTime } from '@/lib/videoSeek';
import { isWebStorePage } from '@/lib/webStore';
import type { VideoMoment } from '@/components/Chat';
import { debugLog } from '@/logs';
import { Input } from 'antd';
import { useAtom, useAtomValue } from 'jotai';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

// The "@word" the caret is at the end of: an @ at the start or after a space, with no space after
// it, so e-mail addresses don't open the tab list.
const mentionAt = (value: string, caret: number) => {
  const match = /(^|\s)@(\S*)$/.exec(value.slice(0, caret));
  return match ? { start: caret - match[2].length - 1, query: match[2] } : null;
};

// A tab that doesn't answer, as a page that never finishes loading, counts as unreadable after this
// long, so a question isn't held for good. A video's captions get longer: YouTube waits out an ad
// before it reads them.
const TAB_READ_TIMEOUT_MS = 30_000;
const CAPTION_READ_TIMEOUT_MS = 90_000;
const inTime = (read: Promise<PageRead>, ms: number): Promise<PageRead> =>
  Promise.race([
    read,
    new Promise<PageRead>((resolve) => setTimeout(() => resolve({ error: 'unreadable' }), ms)),
  ]);

const ChatInput = ({
  chatStatus,
  threadPageUrls,
  threadVideo,
  contextUsage,
  previousPrompts,
  browserAgentTurnedOn,
  agentWorking,
  onSteerAgent,
  onSubmit,
  onCancel,
  summaryPending,
  onSummaryStart,
  onSummaryFailed,
}: {
  chatStatus: ChatStatus;
  // Pages already in this chat (attached or summarized), not offered for attaching again.
  threadPageUrls: string[];
  // The video whose captions this chat has read (a videoKey), for asking about where it is now.
  threadVideo: string | null;
  // How full the model's context was for the latest answer (0–1), if known.
  contextUsage: number | null;
  // This chat's questions, oldest first, for recalling with the arrow keys.
  previousPrompts: string[];
  // Bumped when the hint under an answer turns browser control on.
  browserAgentTurnedOn: number;
  // The browser agent is working on the answer: Enter sends it what is typed, as a change to the
  // task or the answer to its question, instead of stopping it.
  agentWorking: boolean;
  onSteerAgent: (text: string) => void;
  onSubmit: (
    text: string,
    images?: File[],
    attachments?: PageAttachment[],
    webSearch?: boolean,
    videoMoment?: VideoMoment,
    browserAgent?: boolean,
    autoApprove?: boolean,
    // Search my Shizue brain: run once the question shows in the chat, as a web search is; what it
    // found goes with the question.
    readBrain?: () => Promise<PageAttachment | undefined>
  ) => Promise<void>;
  onCancel: () => Promise<void>;
  // A summary request shows in the chat while its page is read; the summary button waits for it.
  summaryPending: boolean;
  onSummaryStart: (tab: chrome.tabs.Tab, pdf: boolean) => void;
  onSummaryFailed: () => void;
}) => {
  const { t } = useTranslation();
  const theme = useThemeValue();
  const [chatInput, setChatInput] = useState('');
  // The message key of a failed summary's alert.
  const [summaryFailed, setSummaryFailed] = useState<string | null>(null);
  const [isComposing, setIsComposing] = useState(false);
  const [uploadedImages, setUploadedImages] = useState<File[]>([]);
  const [attached, setAttached] = useState<AttachedItem[]>([]);
  const [isReadingPages, setIsReadingPages] = useState(false);
  // The question was held back because an attachment couldn't be read: said in a notice, until the
  // attachment is taken off or the question is sent again.
  const [held, setHeld] = useState(false);
  const [captureFailed, setCaptureFailed] = useState(false);
  // The links of the question sent last whose pages couldn't be read.
  const [unreadLinks, setUnreadLinks] = useState<string[]>([]);
  // Which of previousPrompts the chat box shows after ↑, until it is edited or sent.
  const [recallIndex, setRecallIndex] = useState<number | null>(null);
  const [mention, setMention] = useState<{ start: number; query: string } | null>(null);
  // The web search setting, kept for the chats after it (on by default).
  const [webSearchOn, setWebSearch] = useWebSearch();
  // The browser agent does the questions in the tab, until it is turned off. Web search is off
  // meanwhile, the setting kept: the agent reads the page itself.
  const [browserAgent, setBrowserAgent] = useState(false);
  useEffect(() => {
    if (!browserAgentTurnedOn) return;
    setBrowserAgent(true);
    setFindTabs(false);
    setSearchPastOn(false);
    setBrainOn(false);
  }, [browserAgentTurnedOn]);
  // Find in open tabs, and Search past chats and history: looked up for each question until turned
  // off (services/chatLookup.ts). The browser agent reads the tab itself, so they are off with it.
  const [findTabs, setFindTabs] = useState(false);
  const [searchPastOn, setSearchPastOn] = useState(false);
  // Whether the browsing history may be read; past chats are searched either way.
  const [historyAllowed, setHistoryAllowed] = useState(true);
  // Search my Shizue brain (lib/brain.ts), offered while the Shizue app is connected, and why the
  // latest question got nothing from it.
  const brainConnected = useBrainConnected();
  const [brainOn, setBrainOn] = useState(false);
  const [brainFailed, setBrainFailed] = useState<BrainFailure | 'conversation' | null>(null);
  useEffect(() => {
    if (!brainConnected) setBrainOn(false);
  }, [brainConnected]);
  const [looking, setLooking] = useState<'tabs' | 'links' | 'past' | null>(null);
  // What Search past chats and history found for the question going out, until the user says
  // whether it goes with it (true), not (false), or takes the question back (null).
  const [pastFinds, setPastFinds] = useState<{
    finds: PastFinds;
    answer: (send: boolean | null) => void;
  } | null>(null);
  // A question is on its way: looked up for, waiting at the past finds card, or its tabs being
  // read. It and what is attached stay as they were sent until it goes.
  const underWay = Boolean(looking || pastFinds || isReadingPages);
  // Nothing can be sent yet: that, or an attachment (a video's captions, a file) still being read,
  // which its chip shows.
  const notYet = underWay || attached.some((item) => item.loading);
  // The browser agent sends, deletes and pays without asking first. Only with browser control on,
  // and only in this chat: another chat, a new one or the panel opened again starts with it off.
  const [autoApprove, setAutoApprove] = useState(false);
  useEffect(() => {
    if (!browserAgent) setAutoApprove(false);
  }, [browserAgent]);
  const threadId = useAtomValue(threadIdAtom);
  const chatOfAutoApprove = useRef(threadId);
  useEffect(() => {
    // The chat a first question starts keeps it.
    if (chatOfAutoApprove.current !== undefined && chatOfAutoApprove.current !== threadId) setAutoApprove(false);
    chatOfAutoApprove.current = threadId;
  }, [threadId]);

  // What was typed and not sent stays with its chat (lib/chatDrafts.ts), through closing the panel,
  // the memos and other chats: saved a moment after typing stops, and at once when leaving.
  const draftKey = draftKeyOf(threadId);
  const draftLoadedFor = useRef<string | null>(null);
  const pendingDraft = useRef<{ key: string; text: string } | null>(null);
  const draftTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flushDraft = useCallback(() => {
    clearTimeout(draftTimer.current);
    const pending = pendingDraft.current;
    pendingDraft.current = null;
    if (pending) void saveChatDraft(pending.key, pending.text);
  }, []);
  useEffect(() => {
    flushDraft();
    // Another chat's text doesn't stay in the box while this one's draft loads. What the user
    // types meanwhile wins over the draft.
    draftLoadedFor.current = null;
    setChatInput('');
    let current = true;
    void loadChatDraft(draftKey).then((text) => {
      if (!current) return;
      draftLoadedFor.current = draftKey;
      setChatInput((typed) => typed || text);
    });
    return () => {
      current = false;
    };
  }, [draftKey, flushDraft]);
  useEffect(() => {
    if (draftLoadedFor.current !== draftKey) return;
    pendingDraft.current = { key: draftKey, text: chatInput };
    clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(flushDraft, 400);
  }, [chatInput]);
  useEffect(() => {
    window.addEventListener('pagehide', flushDraft);
    return () => {
      window.removeEventListener('pagehide', flushDraft);
      flushDraft();
    };
  }, [flushDraft]);

  // A question waiting at the past finds card is taken back when the user goes to another chat.
  useEffect(() => {
    setPastFinds((waiting) => {
      waiting?.answer(null);
      return null;
    });
  }, [threadId]);
  const mentionPicker = useRef<TabMentionPickerHandle>(null);
  const activeTab = useActiveWebTab();
  // Chrome keeps extensions out of its Web Store, so its pages aren't offered, summarized or
  // controlled; the summary button and the tools menu say why.
  const webStorePage = isWebStorePage(activeTab?.url);
  // A PDF tab is summarized from the PDF, so the summary button and its request say so.
  const [activePdf, setActivePdf] = useState(false);
  useEffect(() => {
    let current = true;
    setActivePdf(false);
    if (activeTab?.id !== undefined) isPdfTab(activeTab.id).then((pdf) => current && setActivePdf(pdf));
    return () => {
      current = false;
    };
  }, [activeTab?.id, activeTab?.url, activeTab?.status]);
  const suggestedTab =
    activeTab &&
    !webStorePage &&
    attached.length < MAX_ATTACHED_TABS &&
    !attached.some((item) => item.tabId === activeTab.id || item.url === activeTab.url) &&
    !threadPageUrls.includes(activeTab.url!)
      ? activeTab
      : undefined;
  const [chatModel, setChatModel] = useChatModel();
  // The model list's: the usable ones on the current model's side, the ChatGPT plan's or the
  // keys' and local server's. Changing side is the AI provider in settings.
  const chatModelOptions = useModelOptions().filter(
    ({ value, available }) => available && isChatGPTModel(value) === isChatGPTModel(chatModel)
  );
  const localServer = useLocalServerValue();
  const imagesSupported = modelSupportsImages(chatModel, localServer);
  const webSearchSupported = modelSupportsWebSearch(chatModel);
  // Whether the next question goes with web search: the setting, unless the model can't search or
  // the browser agent does the question.
  const webSearch = webSearchOn && webSearchSupported && !browserAgent;
  const reasoningEfforts = reasoningEffortsFor(chatModel, localServer);
  const reasoningSupported = reasoningEfforts.length > 0;
  // The chosen effort, lowered to the highest the model has; the choice stays for other models.
  const [chosenEffort, setReasoningEffort] = useReasoningEffort();
  const reasoningEffort = effortWithin(chosenEffort, reasoningSupported ? reasoningEfforts : BASE_REASONING_EFFORTS);

  // Drop attached images when the chat model is switched to a text-only one.
  useEffect(() => {
    if (!imagesSupported) setUploadedImages([]);
  }, [imagesSupported]);

  // "Now": questions go with the moment the chat's video is at, read when each is sent. Stays on
  // for the questions after it, like web search; the chip shows the time while it is on.
  const [moment, setMoment] = useState(false);
  const [momentTime, setMomentTime] = useState<number | null>(null);
  useEffect(() => {
    if (!threadVideo) setMoment(false);
  }, [threadVideo]);
  useEffect(() => {
    if (!moment || !threadVideo) return;
    let stopped = false;
    const read = () =>
      void currentVideoTime(threadVideo).then((seconds) => {
        if (!stopped) setMomentTime(seconds);
      });
    read();
    const timer = setInterval(read, 2000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [moment, threadVideo]);
  const askedMoment = async (): Promise<VideoMoment | undefined> => {
    if (!moment || !threadVideo) return undefined;
    const seconds = await currentVideoTime(threadVideo);
    return seconds === null ? undefined : { video: threadVideo, seconds };
  };

  // Attached tabs are read as they are now; files and pasted text were read when added. They can go
  // out without a question.
  const handleSubmitWithPages = async (text: string, found: PageText[] = []) => {
    if (isReadingPages || attached.some((item) => item.loading)) return;
    const items = attached;
    const videoMoment = askedMoment();
    setIsReadingPages(true);
    const reads = await Promise.all(
      items.map((item): PageRead | Promise<PageRead> =>
        item.tabId !== undefined
          ? item.video
            ? inTime(readAttachedVideo(item), CAPTION_READ_TIMEOUT_MS)
            : inTime(readTabPage(item.tabId), TAB_READ_TIMEOUT_MS)
          : item.page
          ? { page: item.page }
          : { error: item.error ?? 'unreadable' }
      )
    );
    setIsReadingPages(false);

    // A tab with no text to read goes with the question as its title and address, and the model is
    // told there was none: the question isn't held back for it.
    const results = reads.map((read, i): PageRead => {
      const { tabId, title, url, video } = items[i];
      return 'error' in read && read.error === 'empty' && tabId !== undefined
        ? { page: { title, url, text: '', ...(video ? { video: true } : {}) } }
        : read;
    });
    const pages = results.flatMap((result) => ('page' in result ? [result.page] : []));
    if (pages.length < items.length) {
      setAttached((current) =>
        current.map((item) => {
          const result = results[items.findIndex((i) => i.key === item.key)];
          return { ...item, error: result && 'error' in result ? result.error : undefined };
        })
      );
      setHeld(true);
      return;
    }
    onSubmit(
      text,
      uploadedImages,
      toPageAttachments([...pages, ...found], SUMMARY_PAGE_TEXT_MAX_CHARS),
      webSearch,
      await videoMoment,
      browserAgent,
      browserAgent && autoApprove,
      brainReader(text)
    );
    setChatInput('');
    setUploadedImages([]);
    setAttached([]);
  };

  // A YouTube video's or Netflix title's captions are read as soon as it is attached (on YouTube,
  // pressing the player's CC button and putting it back if the player hasn't fetched them yet), not
  // when the question is sent.
  const attachTab = (tab: chrome.tabs.Tab) => {
    if (underWay) return;
    const key = `tab-${tab.id}`;
    const video = videoKey(tab.url) !== null;
    setAttached((current) => [
      ...current,
      {
        key,
        tabId: tab.id!,
        title: tab.title ?? '',
        url: tab.url!,
        favicon: tab.favIconUrl,
        ...(video ? { video: true, loading: true } : {}),
      },
    ]);
    if (!video) return;
    void inTime(readVideoTab(tab.id!), CAPTION_READ_TIMEOUT_MS).then((result) => {
      const page = 'page' in result && result.page.captions ? result.page : undefined;
      setAttached((current) =>
        current.map((item) =>
          // Not if the tab went to another video meanwhile; that one is read when sent.
          item.key === key && videoKey(item.url) === videoKey(tab.url)
            ? { ...item, loading: false, page, captions: !!page, videoId: videoKey(page?.url) }
            : item
        )
      );
    });
  };

  // An attached tab that goes to another page or changes its title stays attached and shows it.
  // Captions read for a video it no longer shows are dropped; the tab is read when the question is
  // sent, like any tab.
  useEffect(() => {
    const onUpdated = (tabId: number, change: chrome.tabs.TabChangeInfo, tab: chrome.tabs.Tab) => {
      if (change.title === undefined && change.url === undefined && change.favIconUrl === undefined) return;
      setAttached((current) =>
        current.some((item) => item.tabId === tabId)
          ? current.map((item) => {
              if (item.tabId !== tabId) return item;
              const url = tab.url ?? item.url;
              const shown = { ...item, title: tab.title ?? item.title, url, favicon: tab.favIconUrl };
              if (videoKey(url) === videoKey(item.url)) return shown;
              return {
                ...shown,
                video: videoKey(url) !== null || undefined,
                page: undefined,
                captions: undefined,
                videoId: undefined,
                loading: false,
                error: undefined,
              };
            })
          : current
      );
    };
    chrome.tabs.onUpdated.addListener(onUpdated);
    return () => chrome.tabs.onUpdated.removeListener(onUpdated);
  }, []);

  // Captions read when the video was attached, while its tab still shows that video. Otherwise
  // (another video now, or none read) the tab is read again.
  const readAttachedVideo = async (item: AttachedItem): Promise<PageRead> => {
    const tab = await chrome.tabs.get(item.tabId!).catch(() => null);
    if (item.page && item.videoId && videoKey(tab?.url) === item.videoId) {
      return { page: item.page };
    }
    return readVideoTab(item.tabId!);
  };

  // Picking from the @ list attaches the tabs and takes the "@word" out of the chat box.
  const handleMentionPick = (tabs: chrome.tabs.Tab[]) => {
    if (mention) {
      setChatInput(
        (value) => value.slice(0, mention.start) + value.slice(mention.start + 1 + mention.query.length)
      );
    }
    tabs.forEach(attachTab);
    setMention(null);
  };

  const handleToggleTab = (tab: chrome.tabs.Tab, attach: boolean) => {
    if (attach) attachTab(tab);
    else setAttached((current) => current.filter((item) => item.tabId !== tab.id));
  };

  // The attach list's "Select all": the tabs not attached yet, in their order, as many as still
  // fit; "Clear all" takes every one of them off.
  const handleToggleAllTabs = (tabs: chrome.tabs.Tab[], attach: boolean) => {
    if (!attach) {
      const ids = new Set(tabs.map((tab) => tab.id));
      setAttached((current) => current.filter((item) => item.tabId === undefined || !ids.has(item.tabId)));
      return;
    }
    tabs
      .filter((tab) => !attached.some((item) => item.tabId === tab.id))
      .slice(0, Math.max(0, MAX_ATTACHED_TABS - attached.length))
      .forEach(attachTab);
  };

  const attachFile = async (file: File) => {
    if (underWay) return;
    const key = crypto.randomUUID();
    const pdf = isPdfFile(file);
    setAttached((current) => [
      ...current,
      { key, title: file.name, url: '', pdf, file: !pdf, loading: true },
    ]);
    const result = pdf
      ? await readPdfPage(await file.arrayBuffer(), file.name, '')
      : isOfficeFile(file)
      ? await readOfficeFile(file)
      : await readTextFile(file);
    setAttached((current) =>
      current.map((item) =>
        item.key === key
          ? { ...item, loading: false, ...('page' in result ? { page: result.page } : { error: result.error }) }
          : item
      )
    );
  };

  // PDF, office, text and code files, picked or dropped, until the message holds MAX_ATTACHED_TABS.
  const handlePickFiles = (files: File[]) => {
    const readable = files.filter(
      (file) => isPdfFile(file) || isOfficeFile(file) || isTextFile(file)
    );
    readable.slice(0, MAX_ATTACHED_TABS - attached.length).forEach((file) => void attachFile(file));
  };

  // What the page the panel works on shows now, attached like any other image.
  const handleCapture = async () => {
    setCaptureFailed(false);
    try {
      const dataUrl = await withPageShown((tab) =>
        chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 90 })
      );
      const blob = await (await fetch(dataUrl)).blob();
      setUploadedImages((prev) => [...prev, new File([blob], 'screenshot.jpg', { type: blob.type })]);
    } catch (error) {
      debugLog('ChatInput: [handleCapture] error', error);
      setCaptureFailed(true);
    }
  };

  // A part of the page the user drags over, cut from a capture of the view.
  const handleCaptureRegion = async () => {
    setCaptureFailed(false);
    try {
      const image = await withPageShown(async (tab) => {
        const target = { tabId: tab.id! };
        // The focus stays in the panel after the click, where the page doesn't hear Escape.
        const onKey = (e: KeyboardEvent) => {
          if (e.key !== 'Escape') return;
          e.preventDefault();
          e.stopPropagation();
          void chrome.scripting.executeScript({ target, func: cancelRegion });
        };
        window.addEventListener('keydown', onKey, true);
        const [injection] = await chrome.scripting
          .executeScript({
            target,
            func: selectRegion,
            args: [t('chat.captureRegionHint'), VALUES[theme]],
          })
          .finally(() => window.removeEventListener('keydown', onKey, true));
        const region = injection?.result;
        if (!region) return undefined;
        const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
        return cropCapture(dataUrl, region);
      });
      if (image) setUploadedImages((prev) => [...prev, image]);
    } catch (error) {
      debugLog('ChatInput: [handleCaptureRegion] error', error);
      setCaptureFailed(true);
    }
  };

  // The pages of the links in the question, read without opening them (lib/questionLinks.ts), as
  // many as there is room for besides `found`. Those that can't be read are named in a notice.
  const readLinks = async (text: string, found: PageText[]): Promise<PageText[]> => {
    const known = new Set([
      ...threadPageUrls,
      ...attached.map((item) => item.url),
      ...found.map((page) => page.url),
    ]);
    const room =
      MAX_ATTACHED_TABS - attached.length - found.length - (searchPastOn ? 1 : 0) - (brainOn ? 1 : 0);
    const links = questionLinks(text)
      .filter((link) => !known.has(link))
      .slice(0, Math.max(0, Math.min(room, MAX_QUESTION_LINKS)));
    setUnreadLinks([]);
    if (links.length === 0) return [];
    setLooking('links');
    const pages = await Promise.all(links.map(readQuestionLink));
    setUnreadLinks(links.filter((_, i) => !pages[i]));
    return pages.filter((page): page is PageText => page !== null);
  };

  // Find in open tabs, the question's links and Search past chats and history, for a question about
  // to go out: the pages to send with it, or null when the user took the question back at the past
  // finds card.
  const lookUp = async (text: string): Promise<PageText[] | null> => {
    if (!text || browserAgent) return [];
    const found: PageText[] = [];
    try {
      if (findTabs && attached.length === 0) {
        setLooking('tabs');
        // Room is left for the past finds and the brain's lines, each one more attachment.
        const room = MAX_ATTACHED_TABS - (searchPastOn ? 1 : 0) - (brainOn ? 1 : 0);
        found.push(...(await findOpenTabPages(text, threadPageUrls, room).catch(() => [])));
      }
      found.push(...(await readLinks(text, found)));
      if (searchPastOn) {
        setLooking('past');
        const finds = await searchPast(text, threadId);
        setLooking(null);
        // Every time: nothing from the history or past chats reaches the model unless the user
        // says so for this question.
        const send = await new Promise<boolean | null>((answer) => setPastFinds({ finds, answer }));
        setPastFinds(null);
        if (send === null) return null;
        const count = finds.pages.length + finds.chats.length;
        if (send && count > 0) {
          const title = t('chat.pastFindsTitle', { count });
          found.push({ title, url: '', text: pastFindsText(finds), history: true });
        }
      }
    } finally {
      setLooking(null);
    }
    return found;
  };

  // Search my Shizue brain for a question, once it shows in the chat (Chat's handleSubmit): what
  // was found (the brain's lines, the calendar and tasks, notes, sentences, briefings and moods), as
  // one more attachment that says so when there is nothing, or a notice of why it could not be read.
  const brainReader = (text: string) => {
    setBrainFailed(null);
    if (!brainOn || !text || browserAgent) return undefined;
    return async () => {
      const read = await searchBrain(text);
      if ('failure' in read) {
        setBrainFailed(read.failure);
        return undefined;
      }
      const count = brainFoundCount(read);
      const title =
        count > 0 ? t('chat.brainFindsTitle', { count }) : t('chat.brainFindsNone');
      // The notes found, for attaching a whole conversation from under the question.
      const conversations = read.notes
        ?.slice(0, MOST_CONVERSATIONS)
        .map((note) => ({ note: note.id, title: note.title, start: note.start }));
      const lines = {
        title,
        url: '',
        text: brainText(read, Date.now()),
        brain: true,
        ...(conversations?.length ? { conversations } : {}),
      };
      return toPageAttachments([lines], SUMMARY_PAGE_TEXT_MAX_CHARS)[0];
    };
  };

  const handleSubmit = async (text: string) => {
    setRecallIndex(null);
    setMention(null);
    if (notYet) return;
    setHeld(false);
    const found = await lookUp(text);
    if (found === null) return;
    if (attached.length > 0) return handleSubmitWithPages(text, found);
    if (text !== '' || uploadedImages.length > 0) {
      const images = uploadedImages;
      setChatInput('');
      setUploadedImages([]);
      onSubmit(
        text,
        images,
        found.length > 0 ? toPageAttachments(found, SUMMARY_PAGE_TEXT_MAX_CHARS) : undefined,
        webSearch,
        await askedMoment(),
        browserAgent,
        browserAgent && autoApprove,
        brainReader(text)
      );
    }
  };

  // Tabs a continue card in the greeting brought along: attached once their chat is open, as many
  // as still fit.
  const [continueTabs, setContinueTabs] = useAtom(continueTabsAtom);
  useEffect(() => {
    if (continueTabs.length === 0) return;
    setContinueTabs([]);
    void Promise.all(continueTabs.map((id) => chrome.tabs.get(id).catch(() => null))).then((tabs) =>
      tabs
        .filter((tab): tab is chrome.tabs.Tab => !!tab && /^https?:/.test(tab.url ?? ''))
        .filter((tab) => !attached.some((item) => item.tabId === tab.id))
        .slice(0, Math.max(0, MAX_ATTACHED_TABS - attached.length))
        .forEach(attachTab)
    );
  }, [continueTabs]);

  // Text the selection toolbar sent here (components/SelectionToolbar), as pasted text.
  const [continueSelection, setContinueSelection] = useAtom(continueSelectionAtom);
  useEffect(() => {
    if (!continueSelection) return;
    setContinueSelection(null);
    if (attached.length >= MAX_ATTACHED_TABS) return;
    const title = t('selectionToolbar.selectedText');
    setAttached((current) => [
      ...current,
      {
        key: crypto.randomUUID(),
        title,
        url: '',
        pasted: true,
        page: { title, url: '', text: continueSelection, pasted: true },
      },
    ]);
  }, [continueSelection]);

  // A note picked under a question that searched the Shizue brain: its whole conversation is read
  // from the app's server and attached, as a file is.
  const [continueConversation, setContinueConversation] = useAtom(continueConversationAtom);
  useEffect(() => {
    if (!continueConversation) return;
    setContinueConversation(null);
    const { note, title: named, start } = continueConversation;
    if (attached.length >= MAX_ATTACHED_TABS || attached.some((item) => item.key === note)) return;
    const title = named || start.slice(0, 16);
    setBrainFailed(null);
    setAttached((current) => [
      ...current,
      { key: note, title, url: '', conversation: true, loading: true },
    ]);
    void readConversation(note).then((read) => {
      if ('failure' in read) {
        setBrainFailed(read.failure === 'failed' ? 'conversation' : read.failure);
        setAttached((current) => current.filter((item) => item.key !== note));
        return;
      }
      const page = { title, url: '', text: brainTalkText(named, read), conversation: true };
      setAttached((current) =>
        current.map((item) => (item.key === note ? { ...item, loading: false, page } : item))
      );
    });
  }, [continueConversation]);

  // ↑ in an empty chat box brings back this chat's earlier questions, newest first; ↓ goes the
  // other way and past the newest clears the box. Inside a recalled question of several lines
  // the arrows move the caret until it reaches the first or last line.
  const handleRecall = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const box = e.currentTarget;
    if (e.key === 'ArrowUp') {
      if (recallIndex === null ? chatInput !== '' : box.value.slice(0, box.selectionStart).includes('\n')) return;
      const next = recallIndex === null ? previousPrompts.length - 1 : recallIndex - 1;
      if (next < 0) return;
      e.preventDefault();
      setRecallIndex(next);
      setChatInput(previousPrompts[next]);
    } else {
      if (recallIndex === null || box.value.slice(box.selectionEnd).includes('\n')) return;
      e.preventDefault();
      const next = recallIndex + 1;
      setRecallIndex(next < previousPrompts.length ? next : null);
      setChatInput(next < previousPrompts.length ? previousPrompts[next] : '');
    }
  };

  const handleKeyDown = async (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!isComposing && mentionPicker.current?.handleKey(e)) return;
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !isComposing) {
      handleRecall(e);
      return;
    }
    if (e.key === 'Enter') {
      if (e.shiftKey || isComposing) {
        return;
      }

      e.preventDefault();
      // The question before it is still on its way, or an attachment is still being read.
      if (notYet) return;
      const currentValue = e.currentTarget.value.trim();
      if (agentWorking && currentValue && uploadedImages.length === 0 && attached.length === 0) {
        onSteerAgent(currentValue);
        setChatInput('');
        setRecallIndex(null);
        return;
      }
      if (isChatWaiting(chatStatus)) {
        // A new question while an answer is still coming stops that answer and goes out instead.
        if (currentValue === '' && uploadedImages.length === 0 && attached.length === 0) return;
        await onCancel();
      }
      handleSubmit(currentValue);
    }
  };

  const handleSummaryClick = async () => {
    debugLog('ChatInput: [handleSummaryClick] trigger summarize page');

    setSummaryFailed(null);
    try {
      const tab = await panelPageTab();

      if (tab?.id === undefined) {
        throw new Error('No active page available.');
      }

      // Like a question sent while an answer is coming, it stops that answer and goes out instead.
      if (isChatWaiting(chatStatus)) await onCancel();
      onSummaryStart(tab, activePdf && tab.id === activeTab?.id);
      await requestPageSummary(tab.id);
    } catch (error) {
      debugLog('ChatInput: [handleSummaryClick] error', error);
      onSummaryFailed();
      setSummaryFailed(
        (error as { reason?: string }).reason === PDF_UNREADABLE ? 'chat.pdfUnreadable' : 'chat.pageUnavailable'
      );
    }
  };

  const handlePickImages = (files: File[]) => {
    setUploadedImages((prev) => [...prev, ...files]);
  };

  const handleRemoveImage = (index: number) => {
    setUploadedImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    // Long text goes in as an attachment, leaving the chat box for the question about it.
    const text = e.clipboardData?.getData('text/plain') ?? '';
    if (text.length > LONG_PASTE_CHARS && attached.length < MAX_ATTACHED_TABS) {
      e.preventDefault();
      const title = t('chat.pastedText');
      setAttached((current) => [
        ...current,
        { key: crypto.randomUUID(), title, url: '', pasted: true, page: { title, url: '', text, pasted: true } },
      ]);
      return;
    }

    const items = e.clipboardData?.items;
    if (!items || !imagesSupported) return;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.indexOf('image') !== -1) {
        const file = item.getAsFile();
        if (file) {
          setUploadedImages((prev) => [...prev, file]);
        }
      }
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const files = Array.from(e.dataTransfer.files);
    const imageFiles = files.filter((file) => file.type.startsWith('image/'));

    if (imageFiles.length > 0 && imagesSupported) {
      setUploadedImages((prev) => [...prev, ...imageFiles]);
    }
    handlePickFiles(files.filter((file) => !file.type.startsWith('image/')));
  };

  const attachedTabIds = attached.flatMap((item) => (item.tabId !== undefined ? [item.tabId] : []));
  const nothingToSend = chatInput.trim() === '' && uploadedImages.length === 0 && attached.length === 0;
  const focusField = (within: HTMLElement) =>
    within.closest('.sz-chat-input')?.querySelector<HTMLElement>('textarea')?.focus();

  // The summary button says what it would read, or why it can't.
  const summaryLabel = t(
    videoKey(activeTab?.url)
      ? 'overlayMenu.summarizeVideo'
      : activePdf
        ? 'overlayMenu.summarizePdf'
        : 'overlayMenu.summarizePage'
  );

  return (
    <div className="sz-chat-input sz:w-full sz:px-[12px] sz:pt-[8px] sz:pb-[12px] sz:flex sz:flex-col sz:gap-[8px]">
      {summaryFailed && <Notice onClose={() => setSummaryFailed(null)}>{t(summaryFailed)}</Notice>}
      {held && attached.some((item) => item.error) && (
        <Notice onClose={() => setHeld(false)}>{t('chat.attachmentHeld')}</Notice>
      )}
      {captureFailed && <Notice onClose={() => setCaptureFailed(false)}>{t('chat.captureFailed')}</Notice>}
      {brainFailed && <Notice onClose={() => setBrainFailed(null)}>{t(`chat.brainFailed_${brainFailed}`)}</Notice>}
      {unreadLinks.length > 0 && (
        <Notice onClose={() => setUnreadLinks([])}>
          {t('chat.linksUnread', {
            sites: unreadLinks.map((link) => new URL(link).hostname).join(', '),
          })}
        </Notice>
      )}
      {pastFinds ? (
        <PastFindsCard
          finds={pastFinds.finds}
          onSend={() => pastFinds.answer(true)}
          onSkip={() => pastFinds.answer(false)}
          onCancel={() => pastFinds.answer(null)}
        />
      ) : null}
      <div
        className="sz-field"
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        // A chip's button is gone once it is pressed (the offered page is attached, a chip is taken
        // off), and the focus with it: it goes to the field, so the question can be typed at once.
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('.sz-chips button')) focusField(e.currentTarget);
        }}
      >
        <AttachmentChips
          attached={attached}
          suggestion={suggestedTab}
          browserAgent={browserAgent}
          autoApprove={autoApprove}
          onBrowserAgentOff={() => setBrowserAgent(false)}
          findTabs={findTabs}
          onFindTabsOff={() => setFindTabs(false)}
          searchPast={searchPastOn}
          onSearchPastOff={() => setSearchPastOn(false)}
          brain={brainOn}
          onBrainOff={() => setBrainOn(false)}
          looking={looking}
          reasoningEffort={reasoningSupported ? reasoningEffort : undefined}
          onReasoningEffortReset={() => void setReasoningEffort('medium')}
          videoMoment={threadVideo ? { on: moment, seconds: momentTime } : undefined}
          onVideoMoment={setMoment}
          contextUsage={contextUsage}
          onAttach={attachTab}
          onRemove={(key) => {
            if (!underWay) setAttached((current) => current.filter((item) => item.key !== key));
          }}
        />
        {uploadedImages.length > 0 && (
          <div className="sz:flex sz:flex-wrap sz:gap-[8px] sz:pt-[8px] sz:px-[8px]">
            {uploadedImages.map((file, index) => (
              <div key={index} className="sz:relative">
                <img
                  src={URL.createObjectURL(file)}
                  alt={`Preview ${index + 1}`}
                  className="sz:w-[64px] sz:h-[64px] sz:object-cover sz:rounded-[8px] sz:border sz:border-line"
                />
                <button
                  type="button"
                  aria-label={t('words.close')}
                  onClick={() => handleRemoveImage(index)}
                  className="sz:absolute sz:-top-[6px] sz:-right-[6px] sz:grid sz:place-items-center sz:w-[20px] sz:h-[20px] sz:rounded-full sz:bg-tip sz:text-white sz:cursor-pointer"
                >
                  <Icon name="close" size={12} width={2.5} />
                </button>
              </div>
            ))}
          </div>
        )}
        <TabMentionPicker
          ref={mentionPicker}
          query={mention?.query ?? null}
          attachedTabIds={attachedTabIds}
          attachedCount={attached.length}
          onPick={handleMentionPick}
          onClose={() => setMention(null)}
        >
          <Input.TextArea
            value={chatInput}
            variant="borderless"
            // The question and its tabs stay as they were sent while they are looked up and read.
            readOnly={underWay}
            onChange={(e) => {
              setChatInput(e.target.value);
              setRecallIndex(null);
              setMention(mentionAt(e.target.value, e.target.selectionStart));
            }}
            // Chrome's permission prompt for tab groups takes focus from the whole panel; only a
            // click elsewhere in the panel closes the @ list.
            onBlur={() => {
              if (document.hasFocus()) setMention(null);
            }}
            onCompositionStart={() => setIsComposing(true)}
            onCompositionEnd={() => setIsComposing(false)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={
              agentWorking
                ? t('chat.agentSteerPlaceholder')
                : browserAgent
                ? t('chat.browserAgentPlaceholder')
                : attached.length === 0
                ? t('chat.askAnything')
                : attached.every((item) => item.video)
                  ? t('chat.askAboutVideos')
                  : t('chat.askAboutPages')
            }
            autoSize={{ minRows: 1, maxRows: 10 }}
            className="sz-write sz:min-h-[44px] sz:px-[12px] sz:pt-[8px] sz:pb-0 sz:text-[15px] sz:leading-[22px] sz:text-ink sz:[scrollbar-width:thin]"
          />
        </TabMentionPicker>
        {/* What goes into the question at the start, how it is answered at the end. Where the line is
            short, as in a narrow panel, the model's name is cut. */}
        <div className="sz:flex sz:items-center">
          <AttachMenu
            attachedTabIds={attachedTabIds}
            attachedTotal={attached.length}
            imagesSupported={imagesSupported}
            onPickFiles={handlePickFiles}
            onPickImages={handlePickImages}
            onCapture={handleCapture}
            onToggleTab={handleToggleTab}
            onToggleAllTabs={handleToggleAllTabs}
          />
          <Mark
            label={t('chat.captureRegion')}
            hint={imagesSupported ? undefined : t('chat.imageUploadNotSupported')}
            icon="region"
            disabled={!imagesSupported}
            onClick={() => handleCaptureRegion()}
          />
          <Mark
            label={summaryLabel}
            hint={webStorePage ? t('chat.webStoreSummary') : undefined}
            icon="book"
            disabled={webStorePage || summaryPending}
            onClick={() => handleSummaryClick()}
          />
          <span className="sz:flex-1 sz:min-w-[16px]" />
          <ToolsMenu
            webSearch={webSearch}
            webSearchSupported={webSearchSupported}
            onToggleWebSearch={() => {
              // Off while the browser agent is on, which answers without search: turned on, it turns
              // the agent off.
              void setWebSearch(!webSearch);
              if (!webSearch) setBrowserAgent(false);
            }}
            browserAgent={browserAgent}
            webStorePage={webStorePage}
            onToggleBrowserAgent={() => {
              setBrowserAgent((on) => !on);
              setFindTabs(false);
              setSearchPastOn(false);
              setBrainOn(false);
            }}
            findTabs={findTabs}
            onToggleFindTabs={() => {
              setFindTabs((on) => !on);
              setBrowserAgent(false);
            }}
            searchPast={searchPastOn}
            historyAllowed={historyAllowed}
            onToggleSearchPast={() => {
              if (searchPastOn) {
                setSearchPastOn(false);
                return;
              }
              // Asked for first, while the click still counts as the user's gesture. Without
              // it, past chats are still searched.
              void requestHistoryPermission().then(setHistoryAllowed);
              setSearchPastOn(true);
              setBrowserAgent(false);
            }}
            brainConnected={brainConnected}
            brain={brainOn}
            onToggleBrain={() => {
              setBrainOn((on) => !on);
              setBrowserAgent(false);
            }}
            autoApprove={autoApprove}
            onToggleAutoApprove={() => setAutoApprove((on) => !on)}
          />
          <ModelMenu
            chatModel={chatModel}
            chatModelOptions={chatModelOptions}
            onChatModel={(model) => void setChatModel(model)}
            reasoningEffort={reasoningEffort}
            reasoningEfforts={reasoningEfforts}
            onReasoningEffort={(effort) => void setReasoningEffort(effort)}
          />
          <span className="sz:w-[6px] sz:shrink-0" />
          {/* One takes the other's place under the pointer, so the second press of a double click is
              neither's, and the focus goes to the field rather than from one to the other. */}
          {isChatWaiting(chatStatus) ? (
            <button
              key="stop"
              type="button"
              aria-label={t('agent.overlayStop')}
              className="sz-send sz-stop-button"
              onClick={(e) => {
                if (e.detail > 1) return;
                focusField(e.currentTarget);
                onCancel();
              }}
            >
              <span aria-hidden className="sz:w-[12px] sz:h-[12px] sz:rounded-[1px] sz:bg-current" />
            </button>
          ) : (
            <button
              key="send"
              type="button"
              aria-label={t('chat.pastFindsSend')}
              disabled={nothingToSend || notYet}
              aria-busy={isReadingPages}
              className="sz-send sz-send-button"
              onClick={(e) => {
                if (e.detail > 1) return;
                focusField(e.currentTarget);
                void handleSubmit(chatInput.trim());
              }}
            >
              {/* The square beats in the arrow's place while the attached tabs are read. */}
              <BeatLabel loading={isReadingPages}>
                <Icon name="up" width={2} />
              </BeatLabel>
            </button>
          )}
        </div>
      </div>
      <Footer />
    </div>
  );
};

export default ChatInput;

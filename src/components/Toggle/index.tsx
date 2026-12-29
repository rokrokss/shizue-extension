import { characterCountChat } from '@/components/Character/CharacterPickToggle';
import Face from '@/components/Character/Face';
import Icon, { type IconName } from '@/components/Parts/Icon';
import Notice from '@/components/Parts/Notice';
import { PickRow, SwitchRow } from '@/components/Parts/Rows';
import { translationLabels } from '@/components/Translation/ShizueTranslationOverlay';
import {
  MESSAGE_CONTEXT_MENU_DESCRIBE_IMAGE,
  MESSAGE_CONTEXT_MENU_EXTRACT_IMAGE_TEXT,
  MESSAGE_CONTEXT_MENU_SELECTION_ACTION,
  MESSAGE_CONTEXT_MENU_TRANSLATE_IMAGE,
  MESSAGE_CONTEXT_MENU_TRANSLATE_PAGE,
  MESSAGE_CONTEXT_MENU_TRANSLATE_PAGE_IMAGES,
  MESSAGE_SET_DRAG_FREE,
  MESSAGE_UPDATE_PANEL_INIT_DATA,
  SelectionActionType,
  SUMMARY_PAGE_TEXT_MAX_CHARS,
} from '@/config/constants';
import { Language, useTranslateTargetLanguage, useTranslationGuides } from '@/hooks/language';
import {
  PageTranslationMode,
  useAutoTranslateSites,
  usePageTranslationMode,
  useShowToggle,
  useToggleHiddenSiteList,
  useToggleYPosition,
  useThemeValue,
} from '@/hooks/layout';
import {
  useAnyModelAvailable,
  useModelOptions,
  useTranslateModel,
} from '@/hooks/models';
import { hashStringToIndex } from '@/lib/hash';
import { getImageTranslator, ImageTranslationLabels } from '@/lib/imageTranslator';
import { videoKey } from '@/lib/videoTranscript';
import { xrayOfPage } from '@/lib/xrayPage';
import {
  initDescribeImageContent,
  initBrowserControlContent,
  initExtractImageTextContent,
  initSelectionActionContent,
  initTranslationGuideContent,
} from '@/lib/initPanelData';
import { languageOptions } from '@/lib/language';
import { TranslateModel } from '@/lib/modelRegistry';
import { getPageTranslator } from '@/lib/pageTranslator';
import { guideSite, pageGuide, roleName, siteName } from '@/lib/translationGuide';
import { debugLog } from '@/logs';
import { PDF_UNREADABLE } from '@/services/pageSummary';
import { panelService } from '@/services/panelService';
import { ConfigProvider } from 'antd';
import { motion, PanInfo, useDragControls } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

// Chrome draws a PDF in its own viewer, out of reach of page and image translation; this page is
// left empty around it.
const isPdfPage = () => document.contentType === 'application/pdf';

// The floating button and its menu stand on pages of any color: the hairline parts them from one of
// their own, where the shadow alone doesn't show.
const SURFACE = {
  light: 'sz:bg-white sz:shadow-[0_0_0_1px_rgb(17_17_17/12%),0_2px_8px_rgb(17_17_17/18%)]',
  dark: 'sz:bg-[#1c1d26] sz:shadow-[0_0_0_1px_rgb(255_255_255/18%),0_2px_8px_rgb(17_17_17/18%)]',
};

// A round button of the menu over the floating button, named in a tooltip at its left unless what the
// menu opens stands there.
const Item = ({
  icon,
  label,
  open,
  named,
  onClick,
}: {
  icon: IconName;
  label: string;
  open?: boolean;
  named: boolean;
  onClick: () => void;
}) => (
  <button
    type="button"
    aria-label={label}
    aria-haspopup={open === undefined ? undefined : true}
    aria-expanded={open}
    onClick={onClick}
    className={`sz:group sz:relative sz:grid sz:place-items-center sz:w-[34px] sz:h-[34px] sz:p-0 sz:border-0 sz:rounded-full sz:text-ink sz:cursor-pointer sz:hover:bg-under ${
      open ? 'sz:bg-picked' : 'sz:bg-transparent'
    }`}
  >
    <Icon name={icon} size={22} />
    {named && (
      <span
        aria-hidden
        className="sz:absolute sz:right-full sz:mr-[8px] sz:py-[3px] sz:px-[8px] sz:rounded-[4px] sz:bg-tip sz:text-white sz:text-[13px] sz:leading-[18px] sz:font-medium sz:whitespace-nowrap sz:pointer-events-none sz:invisible sz:group-hover:visible sz:group-focus-visible:visible"
      >
        {label}
      </span>
    )}
  </button>
);

// How tall the menu gets with the translation settings beside it; with less room than this over the
// button, it opens under it.
const MENU_HEIGHT = 218;

// How tall the ways to hide the button get; with this room under the button, they open there.
const HIDE_HEIGHT = 98;

const Toggle = () => {
  const { t } = useTranslation();
  const theme = useThemeValue();

  const toggleRef = useRef<HTMLDivElement>(null);
  const dragControls = useDragControls();

  const [isHovering, setIsHovering] = useState(false);
  const [opensUnder, setOpensUnder] = useState(false);
  const [hideOpensUnder, setHideOpensUnder] = useState(false);
  const [characterIndex, setCharacterIndex] = useState(0);
  // What is open: the translation settings beside the menu, or the ways to hide the button instead of it.
  const [inner, setInner] = useState<'translate' | 'hide' | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  // The message key of the alert above the toggle: a lost connection, or what a PDF can't do.
  const [notice, setNotice] = useState<string | null>(null);
  const [toggleYPosition, setToggleYPosition] = useToggleYPosition();
  const [isTranslationActive, setIsTranslationActive] = useState(false);
  const [isDragFreeActive, setIsDragFreeActive] = useState(false);
  const isTranslationActiveRef = useRef(isTranslationActive);
  const [targetLanguage, setTargetLanguage] = useTranslateTargetLanguage();
  const [translateModel, setTranslateModel] = useTranslateModel();
  const [pageTranslationMode, setPageTranslationMode] = usePageTranslationMode();
  const [autoTranslateSites, setAutoTranslateSites] = useAutoTranslateSites();
  const [translationGuides] = useTranslationGuides();
  const [motionDivId, setMotionDivId] = useState(0);
  const modelOptions = useModelOptions();
  const anyModelAvailable = useAnyModelAvailable();
  const [showToggle, setShowToggle] = useShowToggle();
  const [toggleHiddenSiteList, setToggleHiddenSiteList] = useToggleHiddenSiteList();

  const isVisible = isHovering || inner !== null;

  // A press anywhere else closes what is open.
  useEffect(() => {
    if (!inner) return;
    const onMouseDown = (event: MouseEvent) => {
      if (toggleRef.current && !event.composedPath().includes(toggleRef.current)) setInner(null);
    };
    document.addEventListener('mousedown', onMouseDown, true);
    return () => document.removeEventListener('mousedown', onMouseDown, true);
  }, [inner]);

  const getCurrentDomain = useCallback(() => {
    return window.location.hostname;
  }, []);

  const isCurrentSiteHidden = useMemo(() => {
    if (!showToggle) return true;
    const currentDomain = getCurrentDomain();
    debugLog('currentDomain', currentDomain, 'toggleHiddenSiteList', toggleHiddenSiteList);
    return toggleHiddenSiteList.includes(currentDomain);
  }, [toggleHiddenSiteList, showToggle, getCurrentDomain]);

  useEffect(() => {
    const date = new Date();
    const charIndex = hashStringToIndex(
      date.toISOString().split('T')[0] + date.getHours(),
      null,
      characterCountChat
    );
    setCharacterIndex(charIndex);
    const newYPosition = constrain(toggleYPosition);
    setToggleYPosition(newYPosition);
    setMotionDivId(motionDivId + 1);
  }, []);

  useEffect(() => {
    isTranslationActiveRef.current = isTranslationActive;
  }, [isTranslationActive]);

  const setPanelOpenOrNot = () => {
    void panelService.setPanelOpenOrNot().then((opened) => setNotice(opened ? null : 'chat.pageUnavailable'));
  };

  const setPanelOpen = () => {
    void panelService.openPanel().then((opened) => setNotice(opened ? null : 'chat.pageUnavailable'));
  };

  const handleClick = () => {
    debugLog('Toggle clicked');
    if (isDragging) return;
    setInner(null);
    setPanelOpenOrNot();
  };

  // A button that does something also closes what is open beside the menu.
  const closing = (run: () => void) => () => {
    setInner(null);
    run();
  };

  const handleTranslateSettings = () => {
    if (!anyModelAvailable) {
      debugLog('Translate page clicked but not able to open translate settings');
      setPanelOpen();
      return;
    }
    setInner(inner === 'translate' ? null : 'translate');
  };

  const handleHideToggle = () => {
    setInner(null);
    setShowToggle(false);
  };

  const handleHideToggleFromCurrentSite = () => {
    setInner(null);
    setToggleHiddenSiteList([...toggleHiddenSiteList, getCurrentDomain()]);
  };

  const handleSummarizePage = useCallback(async () => {
    debugLog('Summarize page clicked');
    if (isDragging) return;
    // The background opens immediately and tracks the summary handoff for the panel.
    const { opened, reason } = await panelService.summarizePage();
    setNotice(opened ? null : reason === PDF_UNREADABLE ? 'chat.pdfUnreadable' : 'chat.pageUnavailable');
  }, [isDragging]);

  const handleDescribeImage = useCallback(
    async (srcUrl: string) => {
      debugLog('Describe image clicked', srcUrl);
      if (isDragging) return;

      setPanelOpen();
      // 이미지를 다운로드하여 Base64로 변환
      try {
        const response = await fetch(srcUrl);
        const blob = await response.blob();
        const reader = new FileReader();

        reader.onload = async () => {
          const base64 = reader.result as string;
          // GlobalState에 이미지 데이터 저장
          await initDescribeImageContent(base64, srcUrl);
          void chrome.runtime
            .sendMessage({ action: MESSAGE_UPDATE_PANEL_INIT_DATA })
            .catch((err) => {
              debugLog('handleDescribeImage: Panel not opened yet', err);
            });
        };

        reader.readAsDataURL(blob);
      } catch (error) {
        debugLog('handleDescribeImage: Failed to load image', error);
      }
    },
    [isDragging]
  );

  const handleExtractImageText = useCallback(
    async (srcUrl: string) => {
      debugLog('Extract image text clicked', srcUrl);
      if (isDragging) return;

      setPanelOpen();
      // 이미지를 다운로드하여 Base64로 변환
      try {
        const response = await fetch(srcUrl);
        const blob = await response.blob();
        const reader = new FileReader();

        reader.onload = async () => {
          const base64 = reader.result as string;
          // GlobalState에 이미지 데이터 저장
          await initExtractImageTextContent(base64, srcUrl);
          void chrome.runtime
            .sendMessage({ action: MESSAGE_UPDATE_PANEL_INIT_DATA })
            .catch((err) => {
              debugLog('handleExtractImageText: Panel not opened yet', err);
            });
        };

        reader.readAsDataURL(blob);
      } catch (error) {
        debugLog('handleExtractImageText: Failed to load image', error);
      }
    },
    [isDragging]
  );

  const handleSelectionAction = useCallback(
    async (actionType: SelectionActionType, menuSelectionText: string, frameId: number) => {
      debugLog('Selection action clicked', actionType);
      // The menu's selectionText loses line breaks, so prefer the page's own selection. This
      // script runs only in the top frame, where that selection is stale if the click was in a frame.
      const pageSelectionText = frameId === 0 ? window.getSelection()?.toString().trim() : '';
      const text = (pageSelectionText || menuSelectionText.trim()).slice(
        0,
        SUMMARY_PAGE_TEXT_MAX_CHARS
      );
      if (!text) return;
      setPanelOpen();
      // An X-ray reads the page's passages that mention the selection (lib/xrayPage.ts). This script
      // can read only the top frame, so a selection in a frame (an e-book reader) goes without them.
      const xray = actionType === 'xraySelection' && frameId === 0 ? xrayOfPage(text) : undefined;
      await initSelectionActionContent(actionType, text, document.title, window.location.href, xray);
      void chrome.runtime.sendMessage({ action: MESSAGE_UPDATE_PANEL_INIT_DATA }).catch((err) => {
        debugLog('handleSelectionAction: Panel not opened yet', err);
      });
    },
    []
  );

  const constrain = (yPosition: number) => {
    const viewportHeight = window.innerHeight;
    const toggleHeight = 90;
    const minY = toggleHeight - viewportHeight;
    const maxY = 18;

    return Math.max(minY, Math.min(maxY, yPosition));
  };

  const handleDragEnd = (event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    setIsDragging(false);
    const newYPosition = constrain(toggleYPosition + info.offset.y);
    setToggleYPosition(newYPosition);
    setMotionDivId(motionDivId + 1);
    debugLog('Toggle: [handleDragEnd] newYPosition', newYPosition);
  };

  useEffect(() => {
    debugLog('Toggle: [useEffect] toggleYPosition', toggleYPosition, 'motionDivId', motionDivId);
    setMotionDivId(motionDivId + 1);
  }, [toggleYPosition]);

  // Opens the panel on a new chat with browser control on, for this tab.
  const handleBrowserControlClick = async () => {
    debugLog('handleBrowserControlClick');
    if (isDragging) return;
    setPanelOpen();
    await initBrowserControlContent();
    void chrome.runtime.sendMessage({ action: MESSAGE_UPDATE_PANEL_INIT_DATA }).catch((err) => {
      debugLog('handleBrowserControlClick: Panel not opened yet', err);
    });
  };

  // Opens the panel on this site's translation role and terms, in its settings.
  const handleTranslationGuideClick = async () => {
    setPanelOpen();
    const hostname = getCurrentDomain();
    await initTranslationGuideContent(guideSite(hostname, translationGuides) ?? siteName(hostname));
    void chrome.runtime.sendMessage({ action: MESSAGE_UPDATE_PANEL_INIT_DATA }).catch((err) => {
      debugLog('handleTranslationGuideClick: Panel not opened yet', err);
    });
  };

  // Lifts the page's blocks on selecting, copying and the context menu until it reloads, or puts
  // them back (lib/dragFree.ts).
  const handleDragFreeClick = async () => {
    if (isDragging) return;
    const active = !isDragFreeActive;
    setIsDragFreeActive(active);
    const response = await chrome.runtime
      .sendMessage({ action: MESSAGE_SET_DRAG_FREE, active })
      .catch(() => null);
    if (response?.status !== 'success') {
      setIsDragFreeActive(!active);
      setNotice('chat.pageUnavailable');
    }
  };

  const handleTranslatePage = useCallback(async () => {
    debugLog('Translate page clicked');

    if (isDragging) return;

    if (isPdfPage()) {
      setNotice('pageTranslation.pdfUnsupported');
      return;
    }

    if (!anyModelAvailable) {
      debugLog('Translate page clicked but not able to translate, no model available');
      setPanelOpen();
      return;
    }

    if (isTranslationActive) {
      getPageTranslator().deactivate();
    } else {
      getPageTranslator().activate(targetLanguage as Language, translationLabels(t));
    }

    setIsTranslationActive(!isTranslationActive);
  }, [isDragging, isTranslationActive, targetLanguage, anyModelAvailable, t]);

  const isAutoTranslateSite = autoTranslateSites.includes(getCurrentDomain());

  const handleAutoTranslateSite = (always: boolean) => {
    const site = getCurrentDomain();
    void setAutoTranslateSites(
      always ? [...autoTranslateSites, site] : autoTranslateSites.filter((kept) => kept !== site)
    );
  };

  // On a site set to always translate, the page translates itself once a model can, as it does when
  // the site is set while the page is open. Translation removed by hand stays off on this page.
  const autoTranslated = useRef(false);
  useEffect(() => {
    if (!isAutoTranslateSite) {
      autoTranslated.current = false;
      return;
    }
    if (autoTranslated.current || !anyModelAvailable || isPdfPage()) return;
    autoTranslated.current = true;
    if (!isTranslationActive) void handleTranslatePage();
  }, [isAutoTranslateSite, anyModelAvailable, isTranslationActive, handleTranslatePage]);

  // From the page's load, so it knows which image a context menu opens on.
  useEffect(() => void getImageTranslator(), []);

  const handleTranslateImage = useCallback(
    (srcUrl: string | undefined, wholePage: boolean) => {
      if (wholePage && isPdfPage()) {
        setNotice('pageTranslation.pdfUnsupported');
        return;
      }
      if (!anyModelAvailable) {
        setPanelOpen();
        return;
      }
      const labels: ImageTranslationLabels = {
        translating: t('imageTranslation.translating'),
        translated: t('imageTranslation.translated'),
        original: t('imageTranslation.original'),
        showOriginal: t('imageTranslation.showOriginal'),
        showTranslation: t('imageTranslation.showTranslation'),
        noText: t('imageTranslation.noText'),
        failed: t('imageTranslation.failed'),
        retry: t('imageTranslation.retry'),
        noImageModel: t('imageTranslation.noImageModel'),
        close: t('imageTranslation.close'),
        pageActive: t('imageTranslation.pageActive'),
        stop: t('imageTranslation.stop'),
      };
      const translator = getImageTranslator();
      if (wholePage) translator.togglePage(targetLanguage as Language, labels, theme);
      else if (srcUrl) translator.translateImageAt(srcUrl, targetLanguage as Language, labels, theme);
    },
    [anyModelAvailable, targetLanguage, theme, t]
  );

  useEffect(() => {
    const messageListener = (message: any) => {
      if (message.action === MESSAGE_CONTEXT_MENU_TRANSLATE_IMAGE) {
        handleTranslateImage(message.srcUrl, false);
      } else if (message.action === MESSAGE_CONTEXT_MENU_TRANSLATE_PAGE_IMAGES) {
        handleTranslateImage(message.srcUrl, true);
      } else if (message.action === MESSAGE_CONTEXT_MENU_TRANSLATE_PAGE) {
        if (!isTranslationActiveRef.current) handleTranslatePage();
      } else if (message.action === MESSAGE_CONTEXT_MENU_DESCRIBE_IMAGE) {
        handleDescribeImage(message.srcUrl);
      } else if (message.action === MESSAGE_CONTEXT_MENU_EXTRACT_IMAGE_TEXT) {
        handleExtractImageText(message.srcUrl);
      } else if (message.action === MESSAGE_CONTEXT_MENU_SELECTION_ACTION) {
        handleSelectionAction(message.actionType, message.selectionText ?? '', message.frameId);
      }
    };
    chrome.runtime.onMessage.addListener(messageListener);

    return () => {
      chrome.runtime.onMessage.removeListener(messageListener);
    };
  }, [handleTranslatePage, handleDescribeImage, handleExtractImageText, handleSelectionAction, handleTranslateImage]);

  return (
    !isCurrentSiteHidden && (
      <motion.div
        key={motionDivId}
        drag="y"
        dragControls={dragControls}
        dragListener={false}
        dragMomentum={false}
        dragElastic={0}
        onDragStart={() => setIsDragging(true)}
        onDragEnd={handleDragEnd}
        style={{ y: toggleYPosition }}
        className="sz:fixed sz:right-0 sz:bottom-[36px] sz:flex sz:flex-col sz:items-end sz:z-2147483647"
      >
        {notice && (
          <div className="sz-float sz:p-0 sz:rounded-[16px] sz:w-[280px] sz:max-w-[calc(100vw-16px)] sz:mr-[8px] sz:mb-[8px]">
            <Notice onClose={() => setNotice(null)}>{t(notice)}</Notice>
          </div>
        )}
        <div
          ref={toggleRef}
          className="sz:relative"
          onMouseEnter={() => {
            const { top, bottom } = toggleRef.current!.getBoundingClientRect();
            setOpensUnder(top < MENU_HEIGHT && window.innerHeight - bottom > top);
            setIsHovering(true);
          }}
          onMouseLeave={() => setIsHovering(false)}
          // Not the page's to answer.
          onClick={(event) => event.stopPropagation()}
        >
          {/* The room between the menu and the button is the menu's, so the pointer can cross it. */}
          <div
            className={`sz:absolute sz:right-[8px] sz:transition-[opacity,visibility] sz:duration-150 ${
              opensUnder ? 'sz:top-full sz:pt-[8px]' : 'sz:bottom-full sz:pb-[8px]'
            } ${isVisible && inner !== 'hide' && !isDragging ? 'sz:opacity-100' : 'sz:opacity-0 sz:invisible'}`}
          >
            <div className="sz:relative">
              {/* The likeliest nearest to the button. */}
              <div
                className={`sz:flex sz:flex-col sz:rounded-[17px] ${SURFACE[theme]}`}
              >
                <Item
                  icon={isDragFreeActive ? 'unlock' : 'lock'}
                  label={isDragFreeActive ? t('overlayMenu.dragFreeOff') : t('overlayMenu.dragFree')}
                  named={!inner}
                  onClick={closing(handleDragFreeClick)}
                />
                <Item
                  icon="press"
                  label={t('chat.browserAgent')}
                  named={!inner}
                  onClick={closing(handleBrowserControlClick)}
                />
                <Item
                  icon="gear"
                  label={t('overlayMenu.translateSettings')}
                  open={inner === 'translate'}
                  named={!inner}
                  onClick={handleTranslateSettings}
                />
                <Item
                  icon={isTranslationActive ? 'translated' : 'translate'}
                  label={isTranslationActive ? t('overlayMenu.removeTranslation') : t('overlayMenu.translatePage')}
                  named={!inner}
                  onClick={closing(handleTranslatePage)}
                />
                <Item
                  icon="book"
                  label={
                    // A YouTube video or Netflix title is summarized from its captions, and a PDF
                    // tab from the PDF (services/pageSummary.ts).
                    videoKey(window.location.href)
                      ? t('overlayMenu.summarizeVideo')
                      : isPdfPage()
                        ? t('overlayMenu.summarizePdf')
                        : t('overlayMenu.summarizePage')
                  }
                  named={!inner}
                  onClick={closing(handleSummarizePage)}
                />
              </div>
              {inner === 'translate' && (
                <div
                  role="dialog"
                  aria-label={t('overlayMenu.translateSettings')}
                  // Over the menu where the window has no room beside it.
                  className="sz-float sz:absolute sz:bottom-0 sz:right-full sz:mr-[8px] sz:w-max sz:max-[380px]:right-0 sz:max-[380px]:mr-0"
                >
                  {/* Their lists open inside the button's own box, so they stay above it. */}
                  <ConfigProvider getPopupContainer={() => toggleRef.current!}>
                    <div className="sz-lines sz:w-[288px]">
                      <PickRow<TranslateModel>
                        label={t('settings.translateModel')}
                        value={translateModel}
                        onChange={setTranslateModel}
                        options={modelOptions.map(({ value, label, available }) => ({
                          value,
                          label,
                          disabled: !available,
                        }))}
                      />
                      <PickRow<Language>
                        label={t('settings.targetLanguage')}
                        value={targetLanguage}
                        onChange={setTargetLanguage}
                        options={languageOptions(t)}
                      />
                      <PickRow<PageTranslationMode>
                        label={t('settings.translationDisplay')}
                        value={pageTranslationMode}
                        onChange={setPageTranslationMode}
                        options={[
                          { value: 'bilingual', label: t('settings.translationDisplayBilingual') },
                          { value: 'translationOnly', label: t('settings.translationDisplayTranslationOnly') },
                        ]}
                      />
                      <SwitchRow
                        label={t('settings.autoTranslateSite')}
                        checked={isAutoTranslateSite}
                        onChange={handleAutoTranslateSite}
                      />
                      {/* A file on this computer has no site. */}
                      {getCurrentDomain() && (
                        <button type="button" className="sz-item" onClick={closing(handleTranslationGuideClick)}>
                          <span className="sz:flex-1 sz:min-w-0">{t('settings.translationGuideSite')}</span>
                          <span className="sz-small sz:max-w-[45%] sz:text-right">
                            {t(roleName(pageGuide(getCurrentDomain(), translationGuides, targetLanguage).role))}
                          </span>
                          <Icon name="next" size={14} />
                        </button>
                      )}
                    </div>
                  </ConfigProvider>
                </div>
              )}
            </div>
          </div>
          {inner === 'hide' && (
            <div
              role="dialog"
              aria-label={t('layout.hideToggle')}
              className={`sz-float sz:absolute sz:right-[8px] sz:w-max ${
                hideOpensUnder ? 'sz:top-full sz:mt-[8px]' : 'sz:bottom-full sz:mb-[8px]'
              }`}
            >
              <button type="button" className="sz-item" onClick={handleHideToggleFromCurrentSite}>
                {t('layout.hideFromCurrentSite')}
              </button>
              <button type="button" className="sz-item" onClick={handleHideToggle}>
                {t('layout.hideFromAllSites')}
              </button>
            </div>
          )}
          <div
            onPointerDown={(event) => dragControls.start(event)}
            onClick={handleClick}
            className={`sz:relative sz:box-border sz:flex sz:items-center sz:justify-center sz:h-[36px] sz:rounded-l-full sz:cursor-pointer sz:touch-none sz:select-none sz:transition-[min-width,padding] sz:duration-300 ${
              SURFACE[theme]
            } ${isVisible ? 'sz:min-w-[51px] sz:pl-[11px] sz:pr-[8px]' : 'sz:min-w-[39px] sz:pl-[5px] sz:pr-[2px]'}`}
          >
            {/* Its padding keeps the face's corners off the button's round end. */}
            <Face index={characterIndex} scale={2} />
            {/* While the page is translated and the menu, which says so, is closed. */}
            {isTranslationActive && !isVisible && (
              <span className="sz:absolute sz:-top-[9px] sz:left-0 sz:p-[2px] sz:rounded-[4px] sz:border sz:border-line sz:bg-surface">
                <Icon name="translated" size={14} />
              </span>
            )}
          </div>
          <button
            type="button"
            aria-label={t('layout.hideToggle')}
            aria-haspopup
            aria-expanded={inner === 'hide'}
            onClick={() => {
              setHideOpensUnder(window.innerHeight - toggleRef.current!.getBoundingClientRect().bottom >= HIDE_HEIGHT);
              setInner(inner === 'hide' ? null : 'hide');
            }}
            className={`sz:absolute sz:-left-[6px] sz:-bottom-[6px] sz:grid sz:place-items-center sz:box-border sz:w-[18px] sz:h-[18px] sz:p-0 sz:rounded-full sz:border-0 sz:bg-tip sz:text-white sz:cursor-pointer sz:transition-[opacity,visibility] sz:duration-150 ${
              isVisible && !isDragging ? 'sz:opacity-100' : 'sz:opacity-0 sz:invisible'
            }`}
          >
            <Icon name="close" size={10} width={2.5} />
          </button>
        </div>
      </motion.div>
    )
  );
};

export default Toggle;

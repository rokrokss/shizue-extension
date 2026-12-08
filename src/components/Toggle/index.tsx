import BookIcon from '@/assets/icons/book.svg?react';
import BrowserControlIcon from '@/assets/icons/browser_control.svg?react';
import DragFreeIcon from '@/assets/icons/drag_free.svg?react';
import DragFreeOpenIcon from '@/assets/icons/drag_free_open.svg?react';
import CloseIcon from '@/assets/icons/selection/s_close.svg?react';
import SettingIcon from '@/assets/icons/setting.svg?react';
import TranslateIcon from '@/assets/icons/translate.svg?react';
import TranslateCheckIcon from '@/assets/icons/translate_check.svg?react';
import CharacterPickToggle, {
  characterCountChat,
} from '@/components/Character/CharacterPickToggle';
import Icon from '@/components/Parts/Icon';
import Notice from '@/components/Parts/Notice';
import { PickRow } from '@/components/Parts/Rows';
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
import { Language, useTranslateTargetLanguage } from '@/hooks/language';
import {
  PageTranslationMode,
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
} from '@/lib/initPanelData';
import { languageOptions } from '@/lib/language';
import { TranslateModel } from '@/lib/modelRegistry';
import { getPageTranslator } from '@/lib/pageTranslator';
import { debugLog } from '@/logs';
import { PDF_UNREADABLE } from '@/services/pageSummary';
import { panelService } from '@/services/panelService';
import { ConfigProvider } from 'antd';
import { motion, PanInfo, useDragControls } from 'framer-motion';
import { ComponentType, SVGProps, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

// Chrome draws a PDF in its own viewer, out of reach of page and image translation; this page is
// left empty around it.
const isPdfPage = () => document.contentType === 'application/pdf';

// A line of the button's list. One with more behind it opens that to the left, as the list stands
// at the right edge of the page, so its arrow is at that end and points there.
const Item = ({
  icon: ItemIcon,
  label,
  open,
  onClick,
}: {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  label: string;
  open?: boolean;
  onClick: () => void;
}) => (
  <button
    type="button"
    aria-haspopup={open === undefined ? undefined : true}
    aria-expanded={open}
    onClick={onClick}
    className={`sz-item sz:relative sz:pl-[18px] ${open ? 'sz-item-picked' : ''}`}
  >
    {open === undefined ? null : (
      <span className={`sz:absolute sz:left-[3px] ${open ? '' : 'sz:text-muted'}`}>
        <Icon name="back" size={12} width={2.5} />
      </span>
    )}
    <ItemIcon aria-hidden className="sz:w-[18px] sz:h-[18px]" />
    {label}
  </button>
);

// How tall the list gets; with less room than this over the button, it opens under it.
const LIST_HEIGHT = 250;

const Toggle = () => {
  const { t } = useTranslation();
  const theme = useThemeValue();

  const toggleRef = useRef<HTMLDivElement>(null);
  const dragControls = useDragControls();

  const [isHovering, setIsHovering] = useState(false);
  const [opensUnder, setOpensUnder] = useState(false);
  const [characterIndex, setCharacterIndex] = useState(0);
  // What is open beside the list.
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
  const [motionDivId, setMotionDivId] = useState(0);
  const modelOptions = useModelOptions();
  const anyModelAvailable = useAnyModelAvailable();
  const [showToggle, setShowToggle] = useShowToggle();
  const [toggleHiddenSiteList, setToggleHiddenSiteList] = useToggleHiddenSiteList();

  const isVisible = isHovering || inner !== null;

  const [delayedVisible, setDelayedVisible] = useState(isVisible);

  useEffect(() => {
    if (isVisible) {
      // 즉시 표시
      setDelayedVisible(true);
    } else {
      // 0.2초 지연 후 숨김
      const timeout = setTimeout(() => {
        setDelayedVisible(false);
      }, 200);

      return () => clearTimeout(timeout);
    }
  }, [isVisible]);

  // A press anywhere else closes what is open beside the list.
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

  // A line that does something also closes what is open beside the list.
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
      getPageTranslator().activate(targetLanguage as Language, {
        failed: t('pageTranslation.failed'),
        retry: t('pageTranslation.retry'),
      });
    }

    setIsTranslationActive(!isTranslationActive);
  }, [isDragging, isTranslationActive, targetLanguage, anyModelAvailable, t]);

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
            setOpensUnder(top < LIST_HEIGHT && window.innerHeight - bottom > top);
            setIsHovering(true);
          }}
          onMouseLeave={() => setIsHovering(false)}
          // Not the page's to answer.
          onClick={(event) => event.stopPropagation()}
        >
          {/* The room between the list and the button is the list's, so the pointer can cross it. */}
          <div
            className={`sz:absolute sz:right-[8px] sz:transition-[opacity,visibility] sz:duration-150 ${
              opensUnder ? 'sz:top-full sz:pt-[8px]' : 'sz:bottom-full sz:pb-[8px]'
            } ${delayedVisible && !isDragging ? 'sz:opacity-100' : 'sz:opacity-0 sz:invisible'}`}
          >
            <div className="sz:relative">
              <div className="sz-float sz:w-max sz:min-w-[184px] sz:max-w-[min(320px,calc(100vw-16px))]">
                <Item
                  icon={BookIcon}
                  label={
                    // A YouTube video or Netflix title is summarized from its captions, and a PDF
                    // tab from the PDF (services/pageSummary.ts).
                    videoKey(window.location.href)
                      ? t('overlayMenu.summarizeVideo')
                      : isPdfPage()
                        ? t('overlayMenu.summarizePdf')
                        : t('overlayMenu.summarizePage')
                  }
                  onClick={closing(handleSummarizePage)}
                />
                <Item
                  icon={isTranslationActive ? TranslateCheckIcon : TranslateIcon}
                  label={isTranslationActive ? t('overlayMenu.removeTranslation') : t('overlayMenu.translatePage')}
                  onClick={closing(handleTranslatePage)}
                />
                <Item icon={BrowserControlIcon} label={t('chat.browserAgent')} onClick={closing(handleBrowserControlClick)} />
                <Item
                  icon={isDragFreeActive ? DragFreeOpenIcon : DragFreeIcon}
                  label={isDragFreeActive ? t('overlayMenu.dragFreeOff') : t('overlayMenu.dragFree')}
                  onClick={closing(handleDragFreeClick)}
                />
                <div className="sz-apart" />
                <Item
                  icon={SettingIcon}
                  label={t('overlayMenu.translateSettings')}
                  open={inner === 'translate'}
                  onClick={handleTranslateSettings}
                />
                <Item
                  icon={CloseIcon}
                  label={t('layout.hideToggle')}
                  open={inner === 'hide'}
                  onClick={() => setInner(inner === 'hide' ? null : 'hide')}
                />
              </div>
              {inner && (
                <div
                  role="dialog"
                  aria-label={t(inner === 'translate' ? 'overlayMenu.translateSettings' : 'layout.hideToggle')}
                  // Over the list where the window has no room beside it.
                  className="sz-float sz:absolute sz:bottom-0 sz:right-full sz:mr-[8px] sz:w-max sz:max-[640px]:right-0 sz:max-[640px]:mr-0"
                >
                  {inner === 'translate' ? (
                    // Their lists open inside the button's own box, so they stay above it.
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
                      </div>
                    </ConfigProvider>
                  ) : (
                    <>
                      <button type="button" className="sz-item" onClick={handleHideToggleFromCurrentSite}>
                        {t('layout.hideFromCurrentSite')}
                      </button>
                      <button type="button" className="sz-item" onClick={handleHideToggle}>
                        {t('layout.hideFromAllSites')}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
          <div
            onPointerDown={(event) => dragControls.start(event)}
            onClick={handleClick}
            className={`sz:relative sz:box-border sz:flex sz:items-center sz:justify-center sz:h-[43px] sz:rounded-l-full sz:bg-mint sz:shadow-[0_2px_8px_rgb(17_17_17/18%)] sz:cursor-pointer sz:touch-none sz:select-none sz:transition-[min-width,padding] sz:duration-300 ${
              delayedVisible ? 'sz:min-w-[55px] sz:pl-[13px] sz:pr-[8px]' : 'sz:min-w-[43px] sz:pl-[7px] sz:pr-[2px]'
            }`}
          >
            <CharacterPickToggle index={characterIndex} scale={2} />
            {/* While the page is translated and the list, which says so, is closed. */}
            {isTranslationActive && !delayedVisible && (
              <span className="sz:absolute sz:-top-[9px] sz:left-0 sz:p-[2px] sz:rounded-[4px] sz:border sz:border-line sz:bg-surface">
                <TranslateCheckIcon aria-hidden className="sz:w-[14px] sz:h-[14px]" />
              </span>
            )}
          </div>
        </div>
      </motion.div>
    )
  );
};

export default Toggle;

import Beat from '@/components/Parts/Beat';
import Icon from '@/components/Parts/Icon';
import {
  MESSAGE_LOOKUP_WORD,
  MESSAGE_SAVE_WORD,
  MESSAGE_UPDATE_PANEL_INIT_DATA,
} from '@/config/constants';
import type { Language } from '@/hooks/language';
import { initWordsPageContent } from '@/lib/initPanelData';
import { sourceLink, type WordMeaning } from '@/lib/wordLookup';
import { getVideoId, isYoutubeEmbed } from '@/lib/youtube';
import { panelService } from '@/services/panelService';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

// What the caption overlay knows about the video whose words can be looked up.
export type WordLookup = {
  video: HTMLVideoElement | null;
  // A live stream keeps playing while a word is open.
  live: boolean;
  title: string;
  targetLanguage: Language;
};

// The word whose popup is open.
export type OpenWord = {
  word: string;
  // Which piece of which line, to mark it.
  line: number;
  piece: number;
  sentence: string;
  translation: string;
  // From the caption box's center to the popup's, keeping it inside the video.
  offset: number;
  width: number;
};

// How a closed popup leaves the video: played again now, after the click that closed it (which may
// itself play the video), or as it is.
export type CloseMode = 'resume' | 'resumeAfterClick' | 'keep';

// One lookup per word in its line and language, for this page.
const meanings = new Map<string, Promise<WordMeaning | null>>();

const lookUp = (open: OpenWord, targetLanguage: Language) => {
  const key = JSON.stringify([targetLanguage, open.word, open.sentence]);
  let meaning = meanings.get(key);
  if (!meaning) {
    meaning = chrome.runtime
      .sendMessage({
        action: MESSAGE_LOOKUP_WORD,
        word: open.word,
        sentence: open.sentence,
        translation: open.translation,
        targetLanguage,
      })
      .then((response) => (typeof response?.meaning === 'string' ? (response as WordMeaning) : null))
      .catch(() => null);
    meanings.set(key, meaning);
    // A failed lookup is asked again the next time.
    void meaning.then((result) => {
      if (!result) meanings.delete(key);
    });
  }
  return meaning;
};

// Clicks on the popup and on caption words stay ours: the player under them would pause, play or
// go fullscreen.
export const stopPlayerEvents = {
  onPointerDown: (e: React.SyntheticEvent) => e.stopPropagation(),
  onPointerUp: (e: React.SyntheticEvent) => e.stopPropagation(),
  onMouseDown: (e: React.SyntheticEvent) => e.stopPropagation(),
  onMouseUp: (e: React.SyntheticEvent) => e.stopPropagation(),
  onDoubleClick: (e: React.SyntheticEvent) => e.stopPropagation(),
};

// Sizes in px: YouTube's root font size is 10px, which shrinks rem.
export const WordPopup = ({
  open,
  lookup,
  onClose,
}: {
  open: OpenWord;
  lookup: WordLookup;
  onClose: (mode: CloseMode) => void;
}) => {
  const { t } = useTranslation();
  // undefined while it is being looked up.
  const [meaning, setMeaning] = useState<WordMeaning | null>();
  const [saved, setSaved] = useState<'no' | 'saving' | 'yes' | 'failed'>('no');
  const popupRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    let current = true;
    void lookUp(open, lookup.targetLanguage).then((result) => {
      if (current) setMeaning(result);
    });
    return () => {
      current = false;
    };
  }, []);

  useEffect(() => {
    // The overlay is in a closed shadow root, so a click's path from here shows only its host.
    const host = (popupRef.current?.getRootNode() as ShadowRoot | undefined)?.host;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current('resume');
    };
    const onClick = (e: MouseEvent) => {
      if (!host || !e.composedPath().includes(host)) onCloseRef.current('resumeAfterClick');
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('click', onClick, true);
    };
  }, []);

  const save = async () => {
    if (!meaning) return;
    setSaved('saving');
    // A couple of seconds back, so the link starts before the line is spoken.
    const time = lookup.live || !lookup.video ? null : lookup.video.currentTime - 2;
    const response = await chrome.runtime
      .sendMessage({
        action: MESSAGE_SAVE_WORD,
        word: {
          word: open.word,
          ...meaning,
          sentence: open.sentence,
          sentenceTranslation: open.translation,
          sourceTitle: lookup.title,
          // An embed's own address doesn't play outside the site that embeds it.
          sourceUrl: sourceLink(
            isYoutubeEmbed() ? `https://www.youtube.com/watch?v=${getVideoId()}` : location.href,
            time
          ),
        },
      })
      .catch(() => null);
    setSaved(response?.status === 'success' ? 'yes' : 'failed');
  };

  const openWordList = () => {
    // Opening the panel has to happen within the click.
    void panelService.openPanel();
    void initWordsPageContent()
      .then(() => chrome.runtime.sendMessage({ action: MESSAGE_UPDATE_PANEL_INIT_DATA }))
      .catch(() => {});
    onClose('keep');
  };

  return (
    <div
      ref={popupRef}
      role="dialog"
      aria-label={open.word}
      {...stopPlayerEvents}
      onClick={(e) => e.stopPropagation()}
      className="shizue-preflight sz-float sz:absolute sz:z-10 sz:flex sz:flex-col sz:gap-[6px] sz:px-[14px] sz:py-[12px] sz:rounded-[12px] sz:text-left sz:pointer-events-auto sz:cursor-auto sz:select-text"
      style={{
        bottom: 'calc(100% + 8px)',
        left: `calc(50% + ${open.offset}px)`,
        transform: 'translateX(-50%)',
        width: open.width,
      }}
    >
      <div className="sz:flex sz:items-start sz:gap-[8px]">
        <div className="sz:flex-1 sz:min-w-0">
          <b className="sz:text-[17px] sz:leading-[24px] sz:font-semibold">{meaning?.lemma || open.word}</b>
          {meaning?.reading ? <span className="sz:ml-[8px] sz:text-muted">{meaning.reading}</span> : null}
        </div>
        <button
          type="button"
          aria-label={t('words.close')}
          onClick={() => onClose('resume')}
          className="sz-mark sz:-mt-[6px] sz:-mr-[8px]"
        >
          <Icon name="close" size={16} />
        </button>
      </div>
      {meaning === undefined ? (
        <div aria-busy="true">
          <Beat />
        </div>
      ) : meaning === null ? (
        <div className="sz:text-muted">{t('words.lookupFailed')}</div>
      ) : (
        <>
          {meaning.partOfSpeech ? (
            <div className="sz:text-muted">
              {meaning.partOfSpeech}
              {meaning.lemma && meaning.lemma !== open.word ? ` · ${open.word}` : ''}
            </div>
          ) : null}
          <div className="sz:text-[15px] sz:leading-[22px]">{meaning.meaning}</div>
          {meaning.note ? <div className="sz:text-muted">{meaning.note}</div> : null}
          <div className="sz-ends sz:items-center">
            {saved === 'yes' ? (
              <>
                <span className="sz-did">{t('words.saved')}</span>
                <button type="button" onClick={openWordList} className="sz-quiet">
                  {t('words.openList')}
                </button>
              </>
            ) : (
              <>
                {saved === 'failed' ? <span className="sz:text-muted">{t('words.saveFailed')}</span> : null}
                <button
                  type="button"
                  disabled={saved === 'saving'}
                  onClick={() => void save()}
                  className="sz-quiet"
                >
                  {t('words.save')}
                </button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
};

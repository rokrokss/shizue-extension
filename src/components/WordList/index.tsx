import Footer from '@/components/Footer';
import Icon from '@/components/Parts/Icon';
import Look from '@/components/Parts/Look';
import Mark from '@/components/Parts/Mark';
import PanelPage from '@/components/Parts/PanelPage';
import { deleteWord, listWords, type SavedWord } from '@/lib/indexDB';
import { localDate, wordListCsv } from '@/lib/wordLookup';
import { debugLog } from '@/logs';
import { liveQuery } from 'dexie';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

// The caption line with the saved word in bold.
const Sentence = ({ sentence, word }: { sentence: string; word: string }) => {
  const at = word ? sentence.indexOf(word) : -1;
  if (at === -1) return <>{sentence}</>;
  return (
    <>
      {sentence.slice(0, at)}
      <b>{word}</b>
      {sentence.slice(at + word.length)}
    </>
  );
};

// Words saved from the caption word popup (components/Youtube/WordPopup.tsx).
const WordList = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // null until the first load.
  const [words, setWords] = useState<SavedWord[] | null>(null);
  const [search, setSearch] = useState('');

  // Follows words saved from a video while the list is open.
  useEffect(() => {
    const subscription = liveQuery(listWords).subscribe({
      next: setWords,
      error: (error) => {
        debugLog('WordList: Failed to load words:', error);
        setWords([]);
      },
    });
    return () => subscription.unsubscribe();
  }, []);

  const shown = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!words || !query) return words ?? [];
    return words.filter((word) =>
      [word.word, word.lemma, word.reading, word.meaning, word.sentence, word.sentenceTranslation]
        .some((text) => text.toLowerCase().includes(query))
    );
  }, [words, search]);

  const exportCsv = () => {
    if (!words?.length) return;
    const url = URL.createObjectURL(new Blob([wordListCsv(words)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `shizue-words-${localDate(Date.now())}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    // Back to the chat this panel had open, if any: the word list leaves its thread as it was.
    <PanelPage
      title={
        <>
          {t('words.title')}
          {words?.length ? (
            <span className="sz:ml-[8px] sz:font-mono sz:text-[13px] sz:font-normal sz:text-muted">{words.length}</span>
          ) : null}
        </>
      }
      onBack={() => navigate('/')}
      end={
        <Mark
          label={t('words.exportCsv')}
          icon="save"
          placement="bottomRight"
          disabled={!words?.length}
          onClick={exportCsv}
        />
      }
      foot={
        <div className="sz:py-[8px]">
          <Footer />
        </div>
      }
    >
      <Look placeholder={t('words.search')} value={search} onChange={setSearch} />
      {words === null ? null : shown.length === 0 ? (
        <div className="sz:text-muted">{words.length === 0 ? t('words.empty') : t('words.noResults')}</div>
      ) : (
        <div className="sz-card sz-rows">
          {shown.map((word) => (
            <div
              key={word.id}
              className="sz:group sz:relative sz:flex-col sz:items-stretch sz:gap-[2px] sz:py-[12px] sz:text-[13px] sz:leading-[18px]"
            >
              <div className="sz:flex sz:flex-wrap sz:items-baseline sz:gap-x-[8px] sz:pr-[32px] sz:text-muted">
                <b className="sz:text-[15px] sz:leading-[22px] sz:font-semibold sz:text-ink">{word.lemma || word.word}</b>
                {word.reading ? <span>{word.reading}</span> : null}
                {word.partOfSpeech ? <span>{word.partOfSpeech}</span> : null}
              </div>
              <div className="sz:text-[15px] sz:leading-[22px]">{word.meaning}</div>
              <div className="sz:pt-[6px]">
                <Sentence sentence={word.sentence} word={word.word} />
              </div>
              {word.sentenceTranslation ? <div className="sz:text-muted">{word.sentenceTranslation}</div> : null}
              <a
                href={word.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                title={word.sourceUrl}
                className="sz:flex sz:gap-[4px] sz:min-w-0 sz:pt-[6px] sz:text-muted sz:no-underline sz:hover:text-ink"
              >
                <span className="sz:truncate">{word.sourceTitle}</span>
                <span className="sz:shrink-0">· {new Date(word.createdAt).toLocaleDateString()}</span>
              </a>
              <button
                type="button"
                aria-label={`${t('words.delete')}: ${word.lemma || word.word}`}
                title={t('words.delete')}
                onClick={() => void deleteWord(word.id)}
                className="sz-mark sz:absolute sz:right-[8px] sz:top-[6px] sz:w-[32px] sz:h-[32px] sz:opacity-0 sz:group-hover:opacity-100 sz:focus-visible:opacity-100"
              >
                <Icon name="bin" size={18} />
              </button>
            </div>
          ))}
        </div>
      )}
    </PanelPage>
  );
};

export default WordList;

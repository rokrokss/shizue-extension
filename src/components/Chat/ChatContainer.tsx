import CharacterPickChat, { characterCount } from '@/components/Character/CharacterPickChat';
import { Message } from '@/components/Chat';
import Beat from '@/components/Parts/Beat';
import Icon, { type IconName } from '@/components/Parts/Icon';
import { isSelectionActionType } from '@/config/constants';
import { useBrainConnected } from '@/hooks/brain';
import { chatStatusAtom, isChatIdle } from '@/hooks/chat';
import { continueConversationAtom } from '@/hooks/global';
import { useChatGPTConnectionValue, useChatModel } from '@/hooks/models';
import useStreamText from '@/hooks/useStreamText';
import { CHATGPT_SIGN_IN_ENDED_ERROR } from '@/lib/chatgpt';
import { hashStringToIndex } from '@/lib/hash';
import { modelSupportsWebSearch } from '@/lib/modelRegistry';
import { attachedLines, dropPageLines, hasPageLines, pageLines } from '@/lib/pageLines';
import AgentRunBlock from '@/components/Chat/AgentRunBlock';
import CopyButton from '@/components/Chat/CopyButton';
import MarkdownMessage, { type PageSource } from '@/components/Chat/MarkdownMessage';
import ThinkingBlock from '@/components/Chat/ThinkingBlock';
import { formatVideoTime, videoKey } from '@/lib/videoTranscript';
import { seekVideo } from '@/lib/videoSeek';
import { useAtomValue, useSetAtom } from 'jotai';
import { Fragment, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';

// What an answer's [12:34] times and [¶12] numbers point into (components/Chat/MarkdownMessage).
type AnswerContext = {
  video?: string | null;
  storyboard?: string;
  pages?: PageSource[];
  citations?: boolean;
};

// A line under a message's words: a small symbol and what it says, as a link when it has an address.
// `note` stays whole when the rest is cut.
const SmallLine = ({
  icon,
  href,
  onClick,
  note,
  children,
}: {
  icon: IconName;
  href?: string;
  onClick?: () => void;
  note?: string | null;
  children: ReactNode;
}) => {
  const inner = (
    <>
      <span className="sz:flex sz:shrink-0">
        <Icon name={icon} size={16} />
      </span>
      <span className="sz:min-w-0 sz:truncate">{children}</span>
      {note ? <span className="sz:shrink-0">· {note}</span> : null}
    </>
  );
  const className = 'sz:flex sz:items-center sz:gap-[6px] sz:min-w-0 sz:mt-[2px] sz:min-h-[24px] sz:text-[13px] sz:leading-[18px]';
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`${className} sz:hover:underline sz:underline-offset-2`}>
      {inner}
    </a>
  ) : onClick ? (
    <button
      type="button"
      onClick={onClick}
      className={`${className} sz:max-w-full sz:text-left sz:cursor-pointer sz:hover:underline sz:underline-offset-2`}
    >
      {inner}
    </button>
  ) : (
    <div className={className}>{inner}</div>
  );
};

// Something to know about a message, under it.
const Note = ({ children }: { children: ReactNode }) => <div className="sz-small sz:pt-[4px]">{children}</div>;

const ChatContainer = ({
  messages,
  onRetry,
  onDelete,
  onDetailedAnalysis,
  onAsk,
  onAgentApproval,
  onBrowserControl,
  onChatGPTSignIn,
}: {
  messages: Message[];
  onRetry: (messageIdxToRetry: number) => Promise<void>;
  onDelete: (messageIdx: number) => Promise<void>;
  onDetailedAnalysis: (answerIdx: number, research: boolean) => Promise<void>;
  // Sends a suggested question as the reader's own.
  onAsk: (question: string) => void;
  // The user's answer to a browser agent approval card of the answer streaming now.
  onAgentApproval: (stepId: string, approved: boolean | 'always') => void;
  // Turns browser control on and asks the question before this answer again with it.
  onBrowserControl: (answerIdx: number) => void;
  // Opens the AI provider settings, where ChatGPT is signed in again.
  onChatGPTSignIn: () => void;
}) => {
  const { t } = useTranslation();
  const characterIndexes: number[] = [];
  // An answer whose ChatGPT sign-in ended says so until the user signs in again, then that they did.
  const chatGPTSignedIn = useChatGPTConnectionValue().connected;
  const [chatModel] = useChatModel();
  const researchSupported = modelSupportsWebSearch(chatModel);
  // Sent messages can be deleted only while nothing is answering.
  const idle = isChatIdle(useAtomValue(chatStatusAtom));
  // A note the Shizue brain search found goes to the chat box, which attaches its conversation.
  const brainConnected = useBrainConnected();
  const attachConversation = useSetAtom(continueConversationAtom);
  // The answer whose detailed analysis was just asked for, so its button goes at once.
  const [detailedAskedFor, setDetailedAskedFor] = useState<number | null>(null);

  const animatedText = useStreamText(messages[messages.length - 1].content.trim());

  const showRetryButton = (message: Message) =>
    (message.onInterrupt && !message.stopped) || message.stopped;

  const getMarkdownText = (content: string, streaming = false, context: AnswerContext = {}) => {
    return <MarkdownMessage content={content} streaming={streaming} {...context} />;
  };

  // Whether a video's captions went with the question.
  const captionsNote = (captions?: boolean) => t(captions ? 'chat.withCaptions' : 'chat.withoutCaptions');

  // What an answer's references point into: the video whose captions the conversation last
  // attached or summarized (unless that was more than one), with its storyboard when summarized,
  // for its [12:34] times, and the pages and PDFs it has read, the latest first, for its [¶12]
  // numbers.
  const referenceContext = (idx: number): AnswerContext => {
    // An X-ray's passages are numbered like a summary's lines (lib/xray.ts). Its numbers hold for
    // its own answer; later answers in the chat keep to the pages before it, if any.
    const asked = messages[idx - 1];
    if (asked?.actionType === 'xraySelection') {
      return asked.summaryPageLink
        ? { pages: [{ url: asked.summaryPageLink, lines: pageLines(asked.content) }] }
        : {};
    }
    let video: AnswerContext | null = null;
    const pages: PageSource[] = [];
    for (let i = idx - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.role !== 'human' || m.actionType === 'xraySelection') continue;
      if (m.actionType === 'askForSummary') {
        video ??= m.summaryCaptions
          ? { video: videoKey(m.summaryPageLink), storyboard: m.summaryStoryboard }
          : {};
        if (m.summaryPageLink && hasPageLines(m.content)) {
          pages.push({ url: m.summaryPageLink, lines: pageLines(m.content) });
        }
        continue;
      }
      const videos = (m.attachments ?? []).filter((page) => page.captions);
      if (videos.length) video ??= { video: videos.length === 1 ? videoKey(videos[0].url) : null };
      for (const page of m.attachments ?? []) {
        if (page.firstLine !== undefined) {
          pages.push({ url: page.url, title: page.title || page.url, lines: attachedLines(page) });
        }
      }
    }
    return { ...video, pages };
  };

  // An answer's references, and whether it is a detailed analysis with web search, whose web links
  // cite what it found there.
  const answerContext = (idx: number): AnswerContext => ({
    ...referenceContext(idx),
    citations: messages[idx - 1]?.summaryMode === 'detailed' && Boolean(messages[idx - 1].webSearch),
  });

  // A summary that is the chat's last answer offers its detailed analysis.
  const offersDetailedAnalysis = (idx: number) =>
    idx === messages.length - 1 &&
    idx !== detailedAskedFor &&
    messages[idx].done &&
    !messages[idx].onInterrupt &&
    messages[idx - 1]?.role === 'human' &&
    messages[idx - 1].actionType === 'askForSummary' &&
    messages[idx - 1].summaryMode !== 'detailed';

  return (
    <div className="sz:w-full sz:max-w-[760px] sz:px-[16px] sz:pt-[8px] sz:pb-[24px]">
      <div className="sz:flex sz:flex-col sz:gap-[16px]">
        {messages.map((m, idx) => {
          if (m.role === 'ai') {
            const isDummyMessage =
              (idx < messages.length - 1 &&
                messages[idx + 1].role === 'ai' &&
                m.content.trim() === '') ||
              (idx > 0 && messages[idx - 1].role === 'ai' && m.content.trim() === '');
            const isRetryButtonVisible = showRetryButton(m);
            // A finished or stopped answer can be copied as written, in Markdown, without the
            // numbers that point into its pages.
            const copyable =
              (m.done || m.stopped) && !(m.onInterrupt && !m.stopped) && Boolean(m.content.trim());
            const showSuggestions = idle && idx === messages.length - 1 && m.done && !!m.suggestions?.length;
            const showDetailedAnalysis = offersDetailedAnalysis(idx);
            return (
              !isDummyMessage && (
                <div key={idx} className="sz-message sz-message-ai sz:w-full sz:flex sz:flex-col">
                  {m.agentRun ? (
                    <AgentRunBlock
                      run={m.agentRun}
                      messageId={m.id}
                      live={idx === messages.length - 1 && !m.done && !m.onInterrupt && !m.stopped}
                      onApproval={onAgentApproval}
                    />
                  ) : null}
                  {m.reasoning || m.webSearches?.length ? (
                    <ThinkingBlock
                      reasoning={m.reasoning ?? ''}
                      searches={m.webSearches ?? []}
                      thinkingMs={m.thinkingMs}
                      thinking={
                        idx === messages.length - 1 &&
                        !m.done &&
                        !m.onInterrupt &&
                        !m.stopped &&
                        (Boolean(m.webSearches?.some((step) => !step.done)) ||
                          (m.thinkingMs === undefined && !m.content.trim()))
                      }
                    />
                  ) : null}
                  {m.onInterrupt && !m.stopped ? (
                    m.errorCode === CHATGPT_SIGN_IN_ENDED_ERROR ? (
                      // Not a system error: OpenAI ended the sign-in, and signing in again restores it.
                      // Once signed in, the answer comes with Retry below.
                      <div className="sz-card sz-card-in">
                        {chatGPTSignedIn ? (
                          t('chatgpt.signedInAgain')
                        ) : (
                          <>
                            {t('chatgpt.signInRequired')}
                            <div className="sz-ends">
                              <button type="button" className="sz-filled" onClick={onChatGPTSignIn}>
                                {t('chatgpt.reconnect')}
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ) : (
                      <>
                        {t('chat.connectionError')}
                        {m.errorMessage ? <Note>{m.errorMessage}</Note> : null}
                      </>
                    )
                  ) : idx === messages.length - 1 && !m.done ? (
                    m.content.trim() ? (
                      getMarkdownText(animatedText, true, answerContext(idx))
                    ) : isRetryButtonVisible || m.reasoning || m.webSearches?.length || m.agentRun ? null : (
                      <div aria-busy="true" className="sz:flex sz:items-center sz:gap-[8px] sz:h-[22px]">
                        <Beat />
                        {/* Search my Shizue brain, under way before the question goes to the model. */}
                        {m.searchingBrain ? (
                          <span className="sz:text-[13px] sz:leading-[18px] sz:text-muted">{t('chat.searchingBrain')}</span>
                        ) : null}
                      </div>
                    )
                  ) : (
                    getMarkdownText(m.content, false, answerContext(idx))
                  )}
                  {m.sources?.length ? (
                    <div className="sz-message-sources sz:flex sz:flex-col sz:pt-[12px] sz:text-muted">
                      <div className="sz-label">{t('chat.sources')}</div>
                      {m.sources.map((source) => (
                        <SmallLine key={source.url} icon="link" href={source.url}>
                          <span title={source.url}>{source.title}</span>
                        </SmallLine>
                      ))}
                    </div>
                  ) : null}
                  {copyable ? (
                    <div className="sz:flex sz:pt-[4px]">
                      <CopyButton text={() => dropPageLines(m.content.trim())} className="sz-answer-copy" />
                    </div>
                  ) : null}
                  {m.contextCompacted ? <Note>{t('chat.contextCompacted')}</Note> : null}
                  {m.contextTruncated ? <Note>{t('chat.contextTruncated')}</Note> : null}
                  {isRetryButtonVisible ? (
                    <div className="sz-ends sz:pt-[8px]">
                      <button type="button" className="sz-quiet" onClick={() => onRetry(idx)}>
                        {t('chat.retry')}
                      </button>
                    </div>
                  ) : null}
                  {idle && idx === messages.length - 1 && m.done && m.browserControlHint ? (
                    <div className="sz-card sz-card-in sz:mt-[16px] sz:animate-[sz-fade-in_0.3s_ease-out] sz:motion-reduce:animate-none">
                      <div>
                        <div className="sz:font-semibold">{t('chat.browserControlHintTitle')}</div>
                        <div className="sz-small">{t('chat.browserControlHintBody')}</div>
                      </div>
                      <div className="sz-ends">
                        <button type="button" className="sz-filled" onClick={() => onBrowserControl(idx)}>
                          {t('chat.browserControlHintAction')}
                        </button>
                      </div>
                    </div>
                  ) : null}
                  {/* What to ask next under a summary, alike: its detailed analysis, then the questions,
                      which come a little later. */}
                  {showDetailedAnalysis || showSuggestions ? (
                    <div className="sz-suggestions sz-group sz:pt-[16px] sz:animate-[sz-fade-in_0.3s_ease-out] sz:motion-reduce:animate-none">
                      <div className="sz-label">{t('chat.suggestedQuestions')}</div>
                      <div className="sz-card sz-rows">
                        {showDetailedAnalysis ? (
                          <button
                            type="button"
                            onClick={() => {
                              setDetailedAskedFor(idx);
                              void onDetailedAnalysis(idx, researchSupported);
                            }}
                          >
                            <span className="sz:flex-1 sz:min-w-0 sz:py-[4px]">
                              {researchSupported
                                ? t('chat.detailedAnalysisWithWebSearch')
                                : t('chat.detailedAnalysis')}
                            </span>
                            <span className="sz:flex sz:text-muted">
                              <Icon name="up" size={16} />
                            </span>
                          </button>
                        ) : null}
                        {showSuggestions
                          ? m.suggestions!.map((question) => (
                              <button
                                key={question}
                                type="button"
                                onClick={() => onAsk(question)}
                                className="sz:animate-[sz-fade-in_0.3s_ease-out] sz:motion-reduce:animate-none"
                              >
                                <span className="sz:flex-1 sz:min-w-0 sz:py-[4px]">{question}</span>
                                <span className="sz:flex sz:text-muted">
                                  <Icon name="up" size={16} />
                                </span>
                              </button>
                            ))
                          : null}
                      </div>
                    </div>
                  ) : null}
                </div>
              )
            );
          }

          const prev = characterIndexes[characterIndexes.length - 1] ?? null;
          const charIndex = hashStringToIndex(m.content + idx.toString(), prev, characterCount);
          characterIndexes.push(charIndex);

          return (
            <div key={`${idx}-container`} className="sz:group sz:flex sz:items-end sz:gap-[4px]">
              <CharacterPickChat index={charIndex} />
              {/* A summary request still being read isn't stored yet. */}
              <button
                type="button"
                aria-label={t('chat.deleteMessage')}
                title={t('chat.deleteMessage')}
                disabled={!idle || m.pending}
                onClick={() => void onDelete(idx)}
                className={`sz-mark sz:ml-auto sz:text-muted ${idle && !m.pending ? 'sz-late' : 'sz:invisible'}`}
              >
                <Icon name="bin" size={18} />
              </button>
              <div className="sz-message sz-message-human sz-bubble sz:min-w-0">
                {m.images && m.images.length > 0 && (
                  <div className="sz:flex sz:flex-wrap sz:gap-[8px] sz:mb-[8px] sz:mt-[4px]">
                    {m.images.map((imageBase64, imgIdx) => (
                      <img
                        src={imageBase64}
                        key={`${idx}-image-${imgIdx}`}
                        alt={`Image ${imgIdx + 1}`}
                        className="sz:max-w-[min(200px,100%)] sz:max-h-[200px] sz:object-contain sz:rounded-[8px]"
                      />
                    ))}
                  </div>
                )}
                {(m.actionType === 'chat' ||
                  m.actionType === 'extractImageText' ||
                  m.actionType === 'describeImage') &&
                !m.translateMode ? (
                  <>
                    {m.videoMoment ? (
                      <button
                        type="button"
                        onClick={() => void seekVideo(m.videoMoment!.video, m.videoMoment!.seconds)}
                        className="sz:flex sz:items-center sz:gap-[4px] sz:text-[13px] sz:leading-[18px] sz:cursor-pointer sz:hover:underline sz:underline-offset-2"
                      >
                        <Icon name="clock" size={14} />
                        {t('chat.videoMomentAt', { time: formatVideoTime(m.videoMoment.seconds) })}
                      </button>
                    ) : null}
                    <div className="sz:whitespace-pre-wrap">{m.content}</div>
                    {/* A file from the computer and pasted text have no address to open. */}
                    {m.attachments?.map((page, pageIdx) => (
                      <Fragment key={`${idx}-page-${pageIdx}`}>
                        <SmallLine
                          href={page.url || undefined}
                          note={page.video ? captionsNote(page.captions) : null}
                          icon={
                            page.video
                              ? 'play'
                              : page.pdf || page.file
                                ? 'file'
                                : page.pasted
                                  ? 'memo'
                                  : page.history
                                    ? 'history'
                                    : page.brain || page.conversation
                                      ? 'shizue'
                                      : 'link'
                          }
                        >
                          {page.title || page.url}
                        </SmallLine>
                        {/* The notes the Shizue brain search found: a click reads the whole
                            conversation and attaches it to the chat box, while the app is connected. */}
                        {brainConnected
                          ? page.conversations?.map((talk) => (
                              <SmallLine
                                key={talk.note}
                                icon="memo"
                                note={t('chat.brainConversationAttach')}
                                onClick={() => attachConversation(talk)}
                              >
                                {[talk.title, talk.start.slice(5, 16)].filter(Boolean).join(' · ')}
                              </SmallLine>
                            ))
                          : null}
                      </Fragment>
                    ))}
                    {m.attachments?.some((page) => page.truncated) ? (
                      <div className="sz:pt-[4px] sz:text-[13px] sz:leading-[18px]">
                        {m.attachments.every((page) => !page.truncated || page.captions)
                          ? t('chat.attachmentTruncatedVideo')
                          : t('chat.attachmentTruncated')}
                      </div>
                    ) : null}
                  </>
                ) : m.actionType === 'askForSummary' ? (
                  <>
                    {t(
                      m.summaryMode === 'detailed'
                        ? 'chat.detailedAnalysisRequestText'
                        : m.summaryVideo
                          ? 'chat.summaryVideoRequestText'
                          : m.summaryPdf
                            ? 'chat.summaryPdfRequestText'
                            : 'chat.summaryRequestText'
                    )}
                    {m.webSearch ? <SmallLine icon="globe">{t('chat.webSearch')}</SmallLine> : null}
                    <SmallLine
                      icon={m.summaryVideo ? 'play' : m.summaryPdf ? 'file' : 'link'}
                      href={m.summaryPageLink}
                      // Whether the video has captions is known once it is read.
                      note={m.summaryVideo && !m.pending ? captionsNote(m.summaryCaptions) : null}
                    >
                      {m.summaryTitle}
                    </SmallLine>
                  </>
                ) : isSelectionActionType(m.actionType) ? (
                  <>
                    {t(`chat.${m.actionType}Request`)}
                    <div className="sz:my-[4px] sz:pl-[8px] sz:border-l-2 sz:border-mint sz:text-[13px] sz:leading-[18px] sz:whitespace-pre-wrap sz:line-clamp-6">
                      {m.selectionText}
                    </div>
                    <SmallLine icon="link" href={m.summaryPageLink}>
                      {m.summaryTitle}
                    </SmallLine>
                  </>
                ) : m.translateMode ? (
                  t('chat.activateTranslateMode')
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ChatContainer;

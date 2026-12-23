import CopyButton from '@/components/Chat/CopyButton';
import SceneThumbnail from '@/components/Chat/SceneThumbnail';
import { Waiting } from '@/components/Parts/Beat';
import Icon from '@/components/Parts/Icon';
import { switchThreadAtom } from '@/hooks/chat';
import { CHAT_LINK_PATTERN } from '@/lib/chatLookup';
import { db } from '@/lib/indexDB';
import { parseChartSpec } from '@/lib/chartSpec';
import { hasMath, prepareMath } from '@/lib/mathText';
import { linkPageLines, pdfPageOf } from '@/lib/pageLines';
import { seekPageLine, seekPdfPage } from '@/lib/pageSeek';
import { seekVideo } from '@/lib/videoSeek';
import { formatVideoTime, linkVideoTimes } from '@/lib/videoTranscript';
import { CITATION_TITLE, tidyCitations } from '@/lib/webSources';
import { useSetAtom } from 'jotai';
import { createContext, lazy, Suspense, useContext, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Markdown, { type Components, type ExtraProps, type Options } from 'react-markdown';
import remarkCjkFriendly from 'remark-cjk-friendly';
import remarkGfm from 'remark-gfm';

const ChartBlock = lazy(() => import('@/components/Chat/ChartBlock'));

// Keep GFM but drop strikethrough, so "3~5일" style tildes render as plain text.
function remarkNoStrikethrough(this: { data: () => object }) {
  const data = this.data() as { micromarkExtensions?: unknown[] };
  (data.micromarkExtensions ||= []).push({ disable: { null: ['strikethrough'] } });
}

// KaTeX and its fonts load with the first answer that has math in it, not with the side panel.
let mathPlugins: {
  remark: NonNullable<Options['remarkPlugins']>;
  rehype: NonNullable<Options['rehypePlugins']>;
} | null = null;
const loadMath = async () => {
  const [remarkMath, rehypeKatex] = await Promise.all([
    import('remark-math'),
    import('rehype-katex'),
    import('katex/dist/katex.min.css'),
  ]);
  mathPlugins = {
    remark: [remarkMath.default],
    rehype: [[rehypeKatex.default, { throwOnError: false, strict: false }]],
  };
};

// The source of a ```chart block, or null for any other <pre>.
const codeText = (node: ExtraProps['node']) => {
  const code = node?.children[0];
  if (code?.type !== 'element' || code.tagName !== 'code') return null;
  const classes = code.properties.className;
  if (!Array.isArray(classes) || !classes.includes('language-chart')) return null;
  return code.children.map((child) => (child.type === 'text' ? child.value : '')).join('');
};

const StreamingContext = createContext(false);
// The video an answer's #t=<seconds> links play, as a videoKey (lib/videoTranscript.ts), and its
// storyboard for the scenes at #s=<seconds> (a section's start).
const VideoContext = createContext<{ key: string; storyboard?: string } | null>(null);
// A page or PDF an answer's #p=<line> links point into, with its numbered lines (lib/pageLines.ts).
// `title` tells attached pages apart; a PDF from the computer has no address.
export type PageSource = { url: string; title?: string; lines: Map<number, string> };
const PageContext = createContext<PageSource[]>([]);
// Whether the answer's web links cite what it found on the web (a detailed analysis with web search).
const CitationContext = createContext(false);

// Defined once, so a re-render keeps a drawn chart (and its table toggle) instead of mounting a
// new one; whether the answer is still coming arrives through StreamingContext.
const components: Components = {
  a: function Link({ node, href, children, ...props }) {
    const video = useContext(VideoContext);
    const pages = useContext(PageContext);
    const citations = useContext(CitationContext);
    const { t } = useTranslation();
    const switchThread = useSetAtom(switchThreadAtom);
    // An earlier chat that Search past chats and history found (lib/chatLookup.ts): opens it here.
    const chat = href?.match(CHAT_LINK_PATTERN)?.[1];
    if (chat) {
      return (
        <button
          type="button"
          title={t('chat.openPastChat')}
          onClick={async () => {
            // The model may write a chat link it made up; only a chat that is still here opens.
            if (await db.threads.get(chat)) switchThread(chat);
          }}
          className="sz:cursor-pointer sz:underline sz:underline-offset-2"
        >
          {children}
        </button>
      );
    }
    const [, kind, value] = href?.match(/^#([tsp])=(\d+)$/) ?? [];
    if (kind === 'p' && pages.length) {
      const page = pages.find(({ lines }) => lines.has(Number(value)));
      if (!page) return null;
      const line = page.lines.get(Number(value))!;
      const pdfPage = pdfPageOf(line);
      const title = [page.title, pdfPage ? null : line.trim().slice(0, 200)]
        .filter(Boolean)
        .join('\n');
      const label = pdfPage ? t('chat.pdfPage', { page: pdfPage }) : t('chat.inPage');
      if (!page.url) {
        return (
          <span
            title={title}
            className="sz-cite sz:cursor-default sz:hover:text-muted sz:hover:border-line"
          >
            {label}
          </span>
        );
      }
      return (
        <button
          type="button"
          title={title}
          onClick={() =>
            void (pdfPage ? seekPdfPage(page.url, pdfPage) : seekPageLine(page.url, line)).catch(
              () => {}
            )
          }
          className="sz-cite"
        >
          {label}
        </button>
      );
    }
    if (citations && /^https?:\/\//.test(href ?? '')) {
      const site = node?.children.map((child) => (child.type === 'text' ? child.value : '')).join('');
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          title={site ? `${site} · ${href}` : href}
          className="sz-cite"
        >
          {t('chat.webSource')}
        </a>
      );
    }
    const web = /^https?:\/\//.test(href ?? '');
    // A citation the answer wrote after a sentence (lib/webSources.ts tidyCitations): drawn like the
    // sources listed under the answer.
    if (web && props.title === CITATION_TITLE) {
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          title={href}
          className="sz:inline-flex sz:items-center sz:gap-[4px] sz:max-w-full sz:align-middle sz:text-[13px] sz:leading-[19px] sz:text-muted sz:hover:text-ink"
        >
          <span className="sz:flex sz:shrink-0">
            <Icon name="link" size={14} />
          </span>
          <span className="sz:truncate">{children}</span>
        </a>
      );
    }
    if ((kind !== 't' && kind !== 's') || !video) {
      // A web link opens in a new tab: in the side panel it would otherwise replace the panel.
      return (
        <a
          href={href}
          {...props}
          {...(web
            ? { target: '_blank', rel: 'noopener noreferrer', className: 'sz:underline sz:underline-offset-2' }
            : {})}
        >
          {children}
        </a>
      );
    }
    const seconds = Number(value);
    const title = t('chat.playFromTime', { time: formatVideoTime(seconds) });
    const play = () => void seekVideo(video.key, seconds).catch(() => {});
    return (
      <>
        <button type="button" title={title} onClick={play} className="sz-cite">
          {children}
        </button>
        {kind === 's' && video.storyboard ? (
          <SceneThumbnail
            storyboard={video.storyboard}
            seconds={seconds}
            title={title}
            onClick={play}
          />
        ) : null}
      </>
    );
  },
  // A picture an answer names on the web is not loaded by itself: asking for it tells its server
  // whatever its address carries, and an answer is written with the user's pages, earlier chats and
  // Shizue records before the model. It shows as a link the user may open.
  img: function Picture({ node, src, alt, ...props }) {
    if (typeof src === 'string' && /^https?:\/\//i.test(src)) {
      return (
        <a
          href={src}
          target="_blank"
          rel="noopener noreferrer"
          className="sz:underline sz:underline-offset-2"
        >
          {alt || src}
        </a>
      );
    }
    return <img src={src} alt={alt} {...props} />;
  },
  pre: function Pre({ node, children, ...props }) {
    const streaming = useContext(StreamingContext);
    const ref = useRef<HTMLPreElement>(null);
    // A code block, with a button that copies it once the answer is finished.
    const code = (
      <div className="sz-code sz:group">
        <pre ref={ref} {...props}>
          {children}
        </pre>
        {streaming ? null : (
          <CopyButton text={() => ref.current?.textContent ?? ''} className="sz-late" />
        )}
      </div>
    );
    const source = codeText(node);
    if (source === null) return code;
    const spec = parseChartSpec(source);
    if (spec) {
      return (
        <Suspense fallback={<Waiting />}>
          <ChartBlock spec={spec} />
        </Suspense>
      );
    }
    return streaming ? <Waiting /> : code;
  },
};

// An answer's Markdown, with TeX math and ```chart blocks drawn. While the answer is still
// coming, an unfinished chart block shows as a loader instead of half-written JSON. In an answer
// about a YouTube or Netflix `video`, [12:34] times play it from there, and a section's time shows
// its scene when the video has a `storyboard`. In an answer about `pages` the chat read, [¶12]
// numbers select that line in the page or open the PDF at that page. With `citations`, its web links
// are source chips.
const MarkdownMessage = ({
  content,
  streaming = false,
  video = null,
  storyboard,
  pages = [],
  citations = false,
}: {
  content: string;
  streaming?: boolean;
  video?: string | null;
  storyboard?: string;
  pages?: PageSource[];
  citations?: boolean;
}) => {
  const math = hasMath(content);
  const [, setMathLoaded] = useState(Boolean(mathPlugins));

  useEffect(() => {
    if (math && !mathPlugins) void loadMath().then(() => setMathLoaded(true));
  }, [math]);

  const withMath = math && mathPlugins;
  // Source chips are small enough to stay; plain citations of a page show only the first time.
  const cited = citations ? content : tidyCitations(content);
  const linked = pages.length ? linkPageLines(cited) : cited;
  const text = video ? linkVideoTimes(linked) : linked;
  return (
    <StreamingContext.Provider value={streaming}>
      <VideoContext.Provider value={video ? { key: video, storyboard } : null}>
        <PageContext.Provider value={pages}>
          <CitationContext.Provider value={citations}>
            <Markdown
              // remarkCjkFriendly lets **‘불가’**입니다 close its bold next to Korean text.
              remarkPlugins={[
                remarkGfm,
                remarkCjkFriendly,
                remarkNoStrikethrough,
                ...(withMath ? mathPlugins!.remark : []),
              ]}
              rehypePlugins={withMath ? mathPlugins!.rehype : []}
              components={components}
            >
              {withMath ? prepareMath(text) : text}
            </Markdown>
          </CitationContext.Provider>
        </PageContext.Provider>
      </VideoContext.Provider>
    </StreamingContext.Provider>
  );
};

export default MarkdownMessage;

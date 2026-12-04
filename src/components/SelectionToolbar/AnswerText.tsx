import { Fragment, ReactNode } from 'react';

// A card's answer with the little markdown the prompts ask for: paragraphs, "- " lists, **bold**,
// and an X-ray's passage numbers ([¶3]), which find their passage on the page, spaced as the side
// panel's answers are (.sz-message in global.css, in px since rem follows the page). The side
// panel's markdown renderer would bring a large bundle into every page.

const inline = (text: string, onCite?: (n: number) => void): ReactNode[] =>
  text.split(/(\*\*[^*]+\*\*|\[¶\d+\])/g).map((part, i) => {
    const bold = part.match(/^\*\*([^*]+)\*\*$/);
    if (bold) return <strong key={i}>{bold[1]}</strong>;
    const cite = part.match(/^\[¶(\d+)\]$/);
    if (cite) {
      return (
        <button
          key={i}
          type="button"
          onClick={() => onCite?.(Number(cite[1]))}
          className={[
            'sz:ml-[3px] sz:px-[5px] sz:rounded-[6px] sz:border-0 sz:bg-(color:--sz-card-cite) sz:text-(color:--sz-card-accent)',
            'sz:font-answer sz:text-[12px] sz:leading-[17px] sz:align-[1px] sz:cursor-pointer',
          ].join(' ')}
        >
          ¶{cite[1]}
        </button>
      );
    }
    return <Fragment key={i}>{part}</Fragment>;
  });

const AnswerText = ({ text, onCite }: { text: string; onCite?: (n: number) => void }) => {
  const blocks: ReactNode[] = [];
  let items: string[] = [];
  const flushList = () => {
    if (!items.length) return;
    blocks.push(
      <ul key={blocks.length} className="sz:my-[4px] sz:pl-[18px] sz:list-disc">
        {items.map((item, i) => (
          <li key={i}>{inline(item, onCite)}</li>
        ))}
      </ul>
    );
    items = [];
  };
  for (const line of text.split('\n')) {
    const item = line.match(/^\s*(?:[-*•]|\d+\.)\s+(.*)$/);
    if (item) {
      items.push(item[1]);
      continue;
    }
    flushList();
    if (!line.trim()) continue;
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    blocks.push(
      <p key={blocks.length} className="sz:my-[4px]">
        {heading ? <strong>{inline(heading[1], onCite)}</strong> : inline(line, onCite)}
      </p>
    );
  }
  flushList();
  return <div className="sz:break-words sz:whitespace-pre-wrap">{blocks}</div>;
};

export default AnswerText;

import { useEffect, useState } from 'react';

// Something is on its way: a mint square that beats.
const Beat = () => <span className="sz-beat" aria-hidden />;

// A screen or a list still being read.
export const Waiting = ({ className = '' }: { className?: string }) => (
  <div aria-busy="true" className={`sz:flex sz:justify-center sz:py-[24px] ${className}`}>
    <Beat />
  </div>
);

// Work that ends sooner than this (e.g. probing a local server) shows nothing; a square that comes
// and goes within a few frames reads as flicker.
const DELAY_MS = 300;

// A button's words, which stay in place while what it was pressed for is under way, unseen behind
// the square, so the button and what is beside it keep their size.
export const BeatLabel = ({ loading, children }: { loading: boolean; children: React.ReactNode }) => {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!loading) {
      setShown(false);
      return;
    }
    const timer = setTimeout(() => setShown(true), DELAY_MS);
    return () => clearTimeout(timer);
  }, [loading]);

  return (
    <span className="sz:relative sz:inline-flex sz:items-center sz:justify-center">
      <span className={`sz:inline-flex sz:items-center ${shown ? 'sz:invisible' : ''}`}>{children}</span>
      {shown && (
        <span className="sz:absolute sz:flex">
          <Beat />
        </span>
      )}
    </span>
  );
};

export default Beat;

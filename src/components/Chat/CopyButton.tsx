import Icon from '@/components/Parts/Icon';
import { copyText } from '@/components/SelectionToolbar/parts';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

// Copies an answer or a code block, read when clicked, and shows a tick for a moment.
const CopyButton = ({ text, className = '' }: { text: () => string; className?: string }) => {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  const label = t(copied ? 'selectionToolbar.copied' : 'selectionToolbar.copy');
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={async (e) => {
        if (await copyText(text(), e.currentTarget.getRootNode())) setCopied(true);
      }}
      className={`sz-mark sz-copy ${className}`}
    >
      <Icon name={copied ? 'tick' : 'copy'} size={16} />
    </button>
  );
};

export default CopyButton;

import { DotCycle } from '@/components/Loader/DotCycle';
import { Component, ReactNode, Suspense } from 'react';
import { useTranslation } from 'react-i18next';

const ModalError = () => {
  const { t } = useTranslation();
  return <div role="alert" className="sz:px-4 sz:pt-10 sz:text-center sz:text-sm sz:text-gray-500 sz:font-ycom">{t('modal.error')}</div>;
};

// A screen that fails to render (settings, history, memo list) shows a message inside the modal,
// which ✕ still closes, instead of taking the whole side panel down to a blank page.
class ModalErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown) {
    console.error('[Shizue] modal failed to render', error);
  }

  override render() {
    return this.state.failed ? <ModalError /> : this.props.children;
  }
}

const SidePanelFullModal = ({
  onClose,
  size,
  content,
  minHeight,
}: {
  onClose: () => void;
  size: 'base' | 'large';
  content: ReactNode;
  minHeight?: string;
}) => {
  const theme = useThemeValue();

  return (
    <div
      className="sz:fixed sz:inset-0 sz:bg-black/30 sz:flex sz:pt-18 sz:items-start sz:justify-center sz:z-50 sz:max-h-full"
      onClick={onClose}
    >
      <div
        className={
          size === 'base'
            ? `sz:rounded-xl sz:px-3 sz:pt-6 sz:pb-9 sz:shadow-xl sz:min-w-78 sz:max-h-full sz:relative sz:overflow-y-auto sz:scrollbar-hidden`
            : `sz:rounded-xl sz:px-3 sz:pt-6 sz:pb-9 sz:shadow-xl sz:w-7/8 sz:max-h-full sz:relative`
        }
        style={{
          backgroundColor: theme == 'dark' ? '#24252D' : 'white',
          minHeight: minHeight ? minHeight : 'auto',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          className={`sz:absolute sz:top-2 sz:right-3 sz:cursor-pointer ${
            theme == 'dark' ? 'sz:text-white sz:hover:text-gray-300' : 'sz:text-gray-600 sz:hover:text-black'
          }`}
          onClick={onClose}
        >
          ✕
        </button>
        <ModalErrorBoundary>
          <Suspense fallback={<div aria-busy="true"><DotCycle /></div>}>
            {content}
          </Suspense>
        </ModalErrorBoundary>
      </div>
    </div>
  );
};

export default SidePanelFullModal;

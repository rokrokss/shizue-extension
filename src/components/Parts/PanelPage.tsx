import { Waiting } from '@/components/Parts/Beat';
import Mark from '@/components/Parts/Mark';
import { Component, type ReactNode, Suspense } from 'react';
import { useTranslation } from 'react-i18next';

const PageError = () => {
  const { t } = useTranslation();
  return (
    <div role="alert" className="sz-small">
      {t('modal.error')}
    </div>
  );
};

// A screen that fails to render (settings, history, memo list) says so under its head, whose back
// button still works, instead of taking the whole side panel down to a blank page.
class PageErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown) {
    console.error('[Shizue] screen failed to render', error);
  }

  override render() {
    return this.state.failed ? <PageError /> : this.props.children;
  }
}

// A screen over the panel's chat or memo: the way back, its name and what it is for, which scrolls.
const PanelPage = ({
  title,
  onBack,
  end,
  foot,
  children,
}: {
  title: ReactNode;
  onBack: () => void;
  // At the head's right end.
  end?: ReactNode;
  // Under what scrolls.
  foot?: ReactNode;
  children: ReactNode;
}) => {
  const { t } = useTranslation();
  return (
    <div className="sz-panel-page sz-paper sz:fixed sz:inset-0 sz:z-50 sz:flex sz:flex-col">
      <div className="sz-head sz-head-lined">
        {/* Its name stands beside it: under it, it would cover the title. */}
        <Mark label={t('onboarding.back')} icon="back" placement="right" onClick={onBack} />
        <div className="sz:ml-auto sz:flex sz:items-center sz:gap-[8px]">{end}</div>
      </div>
      <div className="sz:flex-1 sz:min-h-0 sz:overflow-y-auto sz:[scrollbar-width:thin]">
        <div className="sz:flex sz:flex-col sz:gap-[16px] sz:w-full sz:max-w-[640px] sz:mx-auto sz:p-[16px] sz:pb-[32px]">
          <h1 className="sz-title">{title}</h1>
          <PageErrorBoundary>
            <Suspense fallback={<Waiting />}>{children}</Suspense>
          </PageErrorBoundary>
        </div>
      </div>
      {foot}
    </div>
  );
};

export default PanelPage;

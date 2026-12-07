import Hint from '@/components/Parts/Hint';
import Icon from '@/components/Parts/Icon';
import { useTranslation } from 'react-i18next';

const Footer = () => {
  const { t } = useTranslation();

  return (
    <div className="sz-sidepanel-footer sz:flex sz:items-center sz:justify-center sz:gap-[8px] sz:w-full sz:text-[12px] sz:leading-[16px] sz:text-muted">
      <button
        type="button"
        onClick={() => window.open('https://discord.gg/ukfPmxsyEy', '_blank')}
        className="sz:cursor-pointer sz:hover:text-ink"
      >
        {t('footer.joinDiscord')}
      </button>
      <Hint title={t('footer.rate')}>
        <button
          type="button"
          aria-label={t('footer.rate')}
          onClick={() =>
            window.open(
              'https://chromewebstore.google.com/detail/mpcbgfkoholfgapcgcmfjobnfcbnfanm/reviews?utm_source=item-share-cb',
              '_blank'
            )
          }
          className="sz:cursor-pointer sz:hover:text-ink"
        >
          <Icon name="star" size={14} />
        </button>
      </Hint>
    </div>
  );
};

export default Footer;

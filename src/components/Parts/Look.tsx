import Icon from '@/components/Parts/Icon';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

// The line a list is searched in, over it.
const Look = ({
  placeholder,
  value,
  onChange,
}: {
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}) => {
  const { t } = useTranslation();
  const field = useRef<HTMLInputElement>(null);
  return (
    <label className="sz-look">
      <Icon name="search" size={18} />
      <input ref={field} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
      {value ? (
        <button
          type="button"
          aria-label={t('words.close')}
          className="sz-mark sz:-mr-[10px]"
          onClick={() => {
            onChange('');
            field.current!.focus();
          }}
        >
          <Icon name="close" size={16} />
        </button>
      ) : null}
    </label>
  );
};

export default Look;

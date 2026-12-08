import { CUSTOM_INSTRUCTIONS_MAX_CHARS } from '@/config/constants';
import { useUserMemory } from '@/hooks/userMemory';
import { Input } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

// The background adds these to the system message of every side panel chat request; an empty box
// turns them off. Typing saves after a 500 ms pause, and leaving the box or the screen saves at once.
export default function CustomInstructionsSettings() {
  const { t } = useTranslation();
  const [userMemory, setUserMemory] = useUserMemory();
  const [text, setText] = useState(userMemory.text ?? '');
  const pendingText = useRef<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const save = () => {
    clearTimeout(saveTimer.current);
    if (pendingText.current === null) return;
    void setUserMemory({ text: pendingText.current });
    pendingText.current = null;
  };

  useEffect(() => save, []);

  const handleChange = (value: string) => {
    setText(value);
    pendingText.current = value;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(save, 500);
  };

  return (
    <div className="sz:flex sz:flex-col sz:gap-[8px] sz:px-[16px] sz:py-[10px]">
      <p className="sz-small">{t('settings.customInstructionsDescription')}</p>
      <Input.TextArea
        value={text}
        onChange={(e) => handleChange(e.target.value)}
        onBlur={save}
        aria-label={t('settings.customInstructions')}
        placeholder={t('settings.customInstructionsPlaceholder')}
        maxLength={CUSTOM_INSTRUCTIONS_MAX_CHARS}
        showCount
        autoSize={{ minRows: 6, maxRows: 16 }}
        // The count stands under the box.
        className="sz:mb-[22px]"
      />
    </div>
  );
}

import { Tooltip, type TooltipProps } from 'antd';

// What a symbol is called, or why it can't be pressed, while the pointer is over it.
const Hint = (props: TooltipProps) => (
  <Tooltip
    arrow={false}
    placement="top"
    {...props}
    styles={{
      root: { maxWidth: 'min(280px, calc(100vw - 16px))' },
      body: { minHeight: 0, padding: '3px 8px', lineHeight: '18px', fontWeight: 500, wordBreak: 'keep-all', overflowWrap: 'anywhere' },
    }}
  />
);

export default Hint;

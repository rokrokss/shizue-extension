import Hint from '@/components/Parts/Hint';

// An (i) beside a setting's name or a menu row. Its description shows on hover or keyboard focus,
// so the list around it keeps only names and controls.
const Info = ({ text }: { text: string }) => (
  <Hint trigger={['hover', 'focus']} title={text}>
    <button type="button" aria-label={text} className="sz-info">
      i
    </button>
  </Hint>
);

export default Info;

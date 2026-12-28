import Info from '@/components/Parts/Info';
import { Guarded } from '@/components/Parts/PanelPage';
import Pick, { type PickProps } from '@/components/Parts/Pick';
import Switch from '@/components/Parts/Switch';
import { Arrow } from '@/components/Parts/Value';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';

// Lines of one kind in a card, under their name.
export const Group = ({ label, after, children }: { label?: ReactNode; after?: ReactNode; children: ReactNode }) => (
  <section className="sz-group">
    {label ? <h2 className="sz-label">{label}</h2> : null}
    <div className="sz-card sz-rows">{children}</div>
    {after}
  </section>
);

// A line: what it is, and its control at the end.
export const Row = ({
  label,
  info,
  under,
  htmlFor,
  first,
  children,
}: {
  label: ReactNode;
  info?: string;
  // Said under the words, as why there is no control.
  under?: string;
  // The control the words press.
  htmlFor?: string;
  // The words keep their width, and the control's own words take a second line where both don't fit.
  first?: boolean;
  children?: ReactNode;
}) => (
  <div className="sz:justify-between">
    <span
      className={`sz:flex sz:items-center sz:gap-[8px] ${first ? 'sz:shrink-0 sz:max-w-[65%]' : 'sz:flex-1 sz:min-w-0'}`}
    >
      {htmlFor ? (
        <label htmlFor={htmlFor} className={`sz:cursor-pointer ${info ? '' : 'sz:flex-1'}`}>
          {label}
        </label>
      ) : (
        <span>
          {label}
          {under ? <span className="sz:block sz-small">{under}</span> : null}
        </span>
      )}
      {info ? <Info text={info} /> : null}
    </span>
    {children}
  </div>
);

export const SwitchRow = ({
  label,
  info,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  info?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) => {
  const id = useId();
  return (
    <Row label={label} info={info} htmlFor={id}>
      <Switch id={id} checked={checked} onChange={onChange} disabled={disabled} />
    </Row>
  );
};

// A line whose value is picked from a list.
export function PickRow<T extends string>({ info, ...pick }: { info?: string } & PickProps<T>) {
  return (
    <Row label={pick.label} info={info} first>
      <Pick {...pick} />
    </Row>
  );
}

// A line that unfolds what is behind it, and folds it again.
export const FoldRow = ({
  label,
  value,
  startsOpen = false,
  children,
}: {
  label: string;
  value?: string;
  // Unfolded and scrolled to from the start.
  startsOpen?: boolean;
  children: ReactNode;
}) => {
  const [open, setOpen] = useState(startsOpen);
  const row = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (startsOpen) row.current?.scrollIntoView();
  }, []);
  return (
    <>
      <button ref={row} type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="sz:flex-1 sz:min-w-0">{label}</span>
        {value ? <span className="sz-small">{value}</span> : null}
        <Arrow />
      </button>
      {open ? (
        <div className="sz-fold">
          <Guarded>{children}</Guarded>
        </div>
      ) : null}
    </>
  );
};

// A line for something kept, with a button that takes it out of the list.
export const KeptRow = ({
  children,
  under,
  action,
  onAction,
}: {
  children: ReactNode;
  under?: ReactNode;
  action: string;
  onAction: () => void;
}) => (
  <div>
    <span className="sz:flex-1 sz:min-w-0 sz:py-[4px]">
      {children}
      {under ? <span className="sz:block sz-small">{under}</span> : null}
    </span>
    <button type="button" className="sz-quiet" onClick={onAction}>
      {action}
    </button>
  </div>
);

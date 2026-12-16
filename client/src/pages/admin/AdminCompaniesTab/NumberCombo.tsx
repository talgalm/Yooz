import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { styled } from '@mui/material/styles';
import { TextInput } from '../AdminAiAgentTab/styled';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import { ComboOption, ComboPanel } from './styled';

export interface NumberChoice {
  value: number;
  label: string;
}

const Wrap = styled('div')({ position: 'relative', flexShrink: 0 });

const Toggle = styled('button')({
  position: 'absolute',
  insetInlineEnd: 4,
  top: '50%',
  display: 'grid',
  placeItems: 'center',
  width: 28,
  height: 28,
  padding: 0,
  border: 'none',
  borderRadius: 8,
  background: 'transparent',
  color: '#6f6886',
  cursor: 'pointer',
  transform: 'translateY(-50%)',
  '& svg': { transform: 'rotate(-90deg)' },
  '&:hover': { background: '#f3f1fa', color: '#241f38' },
  '&:disabled': { cursor: 'default', background: 'transparent', opacity: 0.5 },
});

export default function NumberCombo({ value, options, min, max, label, disabled = false, width = 96, onCommit }: {
  value: number;
  options: NumberChoice[];
  min: number;
  max: number;
  label: string;
  disabled?: boolean;
  width?: number;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const [shown, setShown] = useState(value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();

  if (shown !== value) {
    setShown(value);
    setDraft(String(value));
  }

  const settle = (next: number) => {
    setDraft(String(next));
    setOpen(false);
    setActive(-1);
    if (next !== value) onCommit(next);
  };

  const commitDraft = () => {
    const typed = Math.round(Number(draft));
    if (draft.trim() === '' || !Number.isFinite(typed)) {
      setDraft(String(value));
      setOpen(false);
      return;
    }
    settle(Math.min(max, Math.max(min, typed)));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current) => Math.min(options.length - 1, Math.max(0, current + step)));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (open && active >= 0) settle(options[active].value);
      else commitDraft();
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <Wrap style={{ width }}>
      <TextInput
        ref={input}
        role="combobox"
        inputMode="numeric"
        aria-label={label}
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        style={{ width: '100%', paddingInlineEnd: 36 }}
        value={draft}
        disabled={disabled}
        onChange={(event) => setDraft(event.target.value.replace(/[^\d]/g, ''))}
        onClick={() => setOpen((current) => !current)}
        onBlur={commitDraft}
        onKeyDown={onKeyDown}
      />
      <Toggle type="button" tabIndex={-1} aria-label={label} disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={() => { setOpen((current) => !current); input.current?.focus(); }}>
        <CompanyIcon name="chevron" size={15} stroke={2.2} />
      </Toggle>
      {open && !disabled && (
        <ComboPanel id={listId} role="listbox" aria-label={label}>
          {options.map((option, index) => (
            <ComboOption
              key={option.value}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={option.value === value}
              $active={index === active}
              $selected={option.value === value}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => settle(option.value)}
            >
              {option.label}
            </ComboOption>
          ))}
        </ComboPanel>
      )}
    </Wrap>
  );
}

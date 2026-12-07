import { useState } from 'react';
import { color } from '../../utils/designTokens';
import { MIN_PASSWORD, passwordStrength, type Strength } from './accessRules';
import type { texts } from './WorkerJoinPage.i18n';
import { EyeIcon, TickIcon } from './WorkerJoinPage.icons';
import { EyeButton, Field, Meter } from './WorkerJoinPage.styled';

type Texts = typeof texts.he;

const BAR_COLOR: Record<Strength, string> = { 0: color.line, 1: color.coral500, 2: color.ink3, 3: color.mint500, 4: color.mint500 };
const LABEL_COLOR: Record<Strength, string> = { 0: color.ink3, 1: color.coral600, 2: color.ink2, 3: color.mint600, 4: color.mint600 };

interface PasswordInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  t: Texts;
  invalid: boolean;
  isNew: boolean;
}

export default function PasswordInput({ id, value, onChange, t, invalid, isNew }: PasswordInputProps) {
  const [shown, setShown] = useState(false);
  const strength = passwordStrength(value);
  const longEnough = value.length >= MIN_PASSWORD;
  return (
    <>
      <Field invalid={invalid}>
        <input
          id={id}
          name="password"
          type={shown ? 'text' : 'password'}
          className={!shown && value ? 'masked' : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={isNew ? 'new-password' : 'current-password'}
          maxLength={128}
          aria-invalid={invalid}
          aria-describedby={isNew ? `${id}-meter` : undefined}
        />
        <EyeButton type="button" onClick={() => setShown((v) => !v)} aria-label={shown ? t.hidePassword : t.showPassword} aria-pressed={shown}>
          <EyeIcon open={!shown} />
        </EyeButton>
      </Field>
      {isNew && (
        <Meter id={`${id}-meter`} aria-live="polite">
          <div className="bars" aria-hidden>
            {[1, 2, 3, 4].map((step) => <i key={step} style={strength >= step ? { background: BAR_COLOR[strength] } : undefined} />)}
          </div>
          <div className="row">
            <span className="label" style={{ color: LABEL_COLOR[strength] }}>{t.strength[strength]}</span>
            <span className="min" style={longEnough ? { color: color.ink2 } : undefined}>
              {longEnough && <span style={{ color: color.mint600, display: 'flex' }}><TickIcon size={16} /></span>}
              {t.minLength}
            </span>
          </div>
        </Meter>
      )}
    </>
  );
}

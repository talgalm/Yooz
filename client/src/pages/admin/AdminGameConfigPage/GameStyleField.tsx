import type { ChangeEvent } from 'react';
import { styled } from '@mui/material/styles';
import { useTranslations } from '../../../context/LanguageContext';
import { Select } from '../../../components/styled';
import { GAME_STYLES, type GameStyle } from '../../../utils/gameStyle';
import { SectionLabel } from '../styled';
import { texts } from './GameStyleField.i18n';

const Hint = styled('p')({ margin: '8px 0 20px', fontSize: 13, color: '#6b6880' });

export default function GameStyleField({ value, onChange }: { value: GameStyle; onChange: (style: GameStyle) => void }) {
  const t = useTranslations(texts);
  return (
    <div>
      <SectionLabel>{t.label}</SectionLabel>
      <Select aria-label={t.label} value={value}
        onChange={(e: ChangeEvent<HTMLSelectElement>) => onChange(e.target.value as GameStyle)}>
        {GAME_STYLES.map((style) => <option key={style} value={style}>{t[style]}</option>)}
      </Select>
      <Hint>{t.hint[value]}</Hint>
    </div>
  );
}

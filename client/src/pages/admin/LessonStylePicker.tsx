import { styled } from '@mui/material/styles';
import { useTranslations } from '../../context/LanguageContext';
import { LESSON_STYLES, type LessonStyle } from '../../utils/characterLesson';
import { Tile, TileHint, TileName, Tiles, TileText, Thumb } from './DesignTiles';
import { texts } from './LessonStylePicker.i18n';

const Room = styled('div')({ containerType: 'inline-size' });

const PairedTiles = styled(Tiles)({
  gridTemplateColumns: '1fr',
  '@container (min-width: 440px)': { gridTemplateColumns: 'repeat(2, 1fr)' },
  '@container (min-width: 880px)': { gridTemplateColumns: 'repeat(4, 1fr)' },
});

interface LessonStylePickerProps {
  value: LessonStyle;
  onChange: (style: LessonStyle) => void;
}

export default function LessonStylePicker({ value, onChange }: LessonStylePickerProps) {
  const t = useTranslations(texts);
  return (
    <Room>
      <PairedTiles role="group" aria-label={t.label}>
        {LESSON_STYLES.map((style) => (
          <Tile key={style} type="button" aria-pressed={style === value} onClick={() => onChange(style)}>
            <Thumb src={`/images/lesson-styles/${style}.webp`} alt="" />
            <TileText>
              <TileName>{t.name[style]}</TileName>
              <TileHint>{t.hint[style]}</TileHint>
            </TileText>
          </Tile>
        ))}
      </PairedTiles>
    </Room>
  );
}

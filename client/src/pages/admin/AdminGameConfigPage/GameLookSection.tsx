import { styled } from '@mui/material/styles';
import { useTranslations } from '../../../context/LanguageContext';
import { SelectionButton, SelectionGroup } from '../../../components/styled';
import { SectionLabel, SubLabel } from '../styled';
import GameColorEditor from './GameColorEditor';
import GameLookPreview from './GameLookPreview';
import { texts } from './GameLookSection.i18n';
import { gameLooksFor, lookOf, withLook, type GameLookChoice } from '../../../utils/gameLook';

const Layout = styled('div')({
  display: 'flex',
  gap: 28,
  alignItems: 'flex-start',
  '@media (max-width: 900px)': { flexDirection: 'column', alignItems: 'stretch' },
});

const Choices = styled('div')({
  flex: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 20,
});

const PreviewColumn = styled('div')({
  position: 'sticky',
  top: 16,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 8,
  '@media (max-width: 900px)': { position: 'static' },
});

const Hint = styled('p')({ margin: 0, fontSize: 13, lineHeight: 1.5, color: '#6b6880' });

const Tiles = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
  gap: 12,
  marginTop: 14,
  '@media (max-width: 600px)': { gridTemplateColumns: '1fr' },
});

const Tile = styled('button')({
  display: 'flex',
  alignItems: 'center',
  gap: 14,
  padding: 10,
  borderRadius: 14,
  border: '2px solid #e0e0e0',
  background: '#fff',
  color: '#333',
  fontFamily: 'inherit',
  textAlign: 'start',
  cursor: 'pointer',
  transition: 'border-color 0.15s, background-color 0.15s',
  '&:hover': { borderColor: '#6c5ce7' },
  '&:focus-visible': { outline: '3px solid #c9c1f7', outlineOffset: 2 },
  '&[aria-pressed="true"]': { borderColor: '#6c5ce7', background: '#f0eefa' },
});

const Thumb = styled('img')({
  width: 68,
  height: 121,
  flexShrink: 0,
  borderRadius: 9,
  objectFit: 'cover',
  background: '#e9e6f5',
});

const TileText = styled('span')({ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 });

const TileName = styled('span')({
  fontSize: 15,
  fontWeight: 700,
  lineHeight: 1.25,
  '[aria-pressed="true"] &': { color: '#5a4bd1' },
});

const TileHint = styled('span')({ fontSize: 12.5, lineHeight: 1.4, color: '#6b6880' });

const ColorSource = styled(SelectionGroup)({ marginBottom: 8, flexWrap: 'wrap' });

const ColorSourceButton = styled(SelectionButton)({ flex: '0 0 auto', minWidth: 130 });

type LookTexts = typeof texts.he;

function characterTexts(t: LookTexts): LookTexts {
  const { title, subtitle, untitled, name, hint, case47Hint } = t.character;
  return {
    ...t,
    title,
    subtitle,
    untitled,
    name: { ...t.name, classic: name },
    hint: { ...t.hint, classic: hint, case47: case47Hint },
  };
}

interface GameLookSectionProps {
  type: string;
  value: GameLookChoice;
  onChange: (choice: GameLookChoice) => void;
  name: string;
  content: Record<string, unknown>;
}

export default function GameLookSection({ type, value, onChange, name, content }: GameLookSectionProps) {
  const allTexts = useTranslations(texts);
  const isCharacter = type === 'avatar';
  const t = isCharacter ? characterTexts(allTexts) : allTexts;
  const chosen = lookOf(value);
  const isNew = chosen === 'neutral';

  return (
    <Layout>
      <Choices>
        <div>
          <SectionLabel>{t.title}</SectionLabel>
          <Hint>{t.subtitle}</Hint>
          <Tiles role="group" aria-label={t.title}>
            {gameLooksFor(type).map((look) => (
              <Tile key={look} type="button" aria-pressed={look === chosen}
                onClick={() => onChange(withLook(value, look))}>
                <Thumb src={`/images/game-looks/${type}-${look}.webp`} alt="" />
                <TileText>
                  <TileName>{t.name[look]}</TileName>
                  <TileHint>{t.hint[look]}</TileHint>
                </TileText>
              </Tile>
            ))}
          </Tiles>
        </div>

        {isNew && (
          <div>
            <SubLabel>{t.colors}</SubLabel>
            <ColorSource>
              <ColorSourceButton type="button" selected={!value.ownColors} onClick={() => onChange({ ...value, ownColors: false })}>
                {t.originalColors}
              </ColorSourceButton>
              <ColorSourceButton type="button" selected={value.ownColors} onClick={() => onChange({ ...value, ownColors: true })}>
                {t.ownColors}
              </ColorSourceButton>
            </ColorSource>
            {type === 'investigation' && <Hint>{t.floorHint}</Hint>}
          </div>
        )}
        {chosen !== 'case47' && !isCharacter && <Hint>{value.ownColors ? t.ownColorsHint : t.followsActivity}</Hint>}
        {value.ownColors && (
          <GameColorEditor value={value.design} onChange={(design) => onChange({ ...value, design })}
            gameType={type} redesigned={isNew} />
        )}
      </Choices>

      <PreviewColumn>
        <SubLabel>{t.preview}</SubLabel>
        <GameLookPreview type={type} choice={value} name={name.trim() || t.untitled} content={content}
          sampleQuestion={t.sampleQuestion} />
      </PreviewColumn>
    </Layout>
  );
}

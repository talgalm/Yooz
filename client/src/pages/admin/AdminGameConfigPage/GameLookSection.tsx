import { styled } from '@mui/material/styles';
import { useTranslations } from '../../../context/LanguageContext';
import { SelectionButton, SelectionGroup } from '../../../components/styled';
import { Tile, TileHint, TileName, Tiles, TileText, Thumb } from '../DesignTiles';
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

const ColorSource = styled(SelectionGroup)({ marginBottom: 8, flexWrap: 'wrap' });

const ColorSourceButton = styled(SelectionButton)({ flex: '0 0 auto', minWidth: 130 });

interface GameLookSectionProps {
  type: string;
  value: GameLookChoice;
  onChange: (choice: GameLookChoice) => void;
  name: string;
  content: Record<string, unknown>;
}

export default function GameLookSection({ type, value, onChange, name, content }: GameLookSectionProps) {
  const t = useTranslations(texts);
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
        {chosen !== 'case47' && <Hint>{value.ownColors ? t.ownColorsHint : t.followsActivity}</Hint>}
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

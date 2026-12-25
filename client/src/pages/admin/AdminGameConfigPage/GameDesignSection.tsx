import { useState, type ChangeEvent, type ReactNode } from 'react';
import { styled } from '@mui/material/styles';
import { useTranslations } from '../../../context/LanguageContext';
import { useAdminAuth } from '../../../context/AdminAuthContext';
import FileUploadButton from '../../../components/FileUploadButton';
import MediaBrowser from '../../../components/MediaBrowser';
import type { EmbeddedTheme } from '../../../utils/embeddedGameDesign';
import { Input, Select, SelectionButton, SelectionGroup } from '../../../components/styled';
import { SectionLabel, SubLabel, SmallOutlineButton, InlineRow } from '../styled';
import GameDesignPreview from './GameDesignPreview';
import { texts } from './GameDesignSection.i18n';
import {
  GAME_DESIGN_DEFAULTS,
  MAX_BACKGROUND_OVERLAY,
  isHexColor,
  type GameDesign,
  type GameDesignSource,
} from '../../../utils/gameDesign';

const BACKGROUND_IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp';
const BACKGROUNDS_UPLOAD_FOLDER = 'game-backgrounds';
const BACKGROUNDS_LIBRARY_FOLDER = `yooz/${BACKGROUNDS_UPLOAD_FOLDER}`;
const FIRST_BACKGROUND_COLOR = '#1f2a44';

const Layout = styled('div')({
  display: 'flex',
  gap: 24,
  alignItems: 'flex-start',
  '@media (max-width: 900px)': { flexDirection: 'column-reverse' },
});

const Controls = styled('div')({
  flex: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 20,
});

const PreviewColumn = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 8,
  position: 'sticky',
  top: 16,
});

const StandalonePreview = styled(PreviewColumn)({
  alignItems: 'flex-start',
  position: 'static',
  marginTop: 12,
});

const EmbeddedPreviewFrame = styled('div')({
  width: 195,
  height: 360,
  overflow: 'hidden',
  borderRadius: 16,
  direction: 'ltr',
});

const EmbeddedPreviewScale = styled('div')({
  width: 390,
  height: 720,
  transform: 'scale(.5)',
  transformOrigin: 'top left',
});

const Hint = styled('p')({
  margin: '0 0 4px',
  fontSize: 13,
  color: '#888',
});

const ModeRow = styled('div')({
  display: 'flex',
  gap: 8,
  alignItems: 'center',
  flexWrap: 'wrap',
  marginBottom: 12,
});

const ModeButton = styled(SelectionButton)({ flex: '0 0 auto', minWidth: 110 });

const SwatchInput = styled('input')({
  width: 44,
  height: 44,
  padding: 0,
  border: '2px solid #e0e0e0',
  borderRadius: 10,
  background: 'none',
  cursor: 'pointer',
  flexShrink: 0,
});

const HexInput = styled(Input)({
  width: 120,
  padding: '10px 12px',
  fontSize: 14,
  direction: 'ltr',
});

const ChosenImage = styled('img')({
  width: 120,
  height: 72,
  objectFit: 'cover',
  borderRadius: 8,
  border: '1px solid #e0e0e0',
  display: 'block',
});

const LibraryBox = styled('div')({
  maxHeight: 380,
  overflowY: 'auto',
  border: '1px solid #eee',
  borderRadius: 12,
  padding: 12,
  marginTop: 12,
});

const SliderRow = styled('div')({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  fontSize: 13,
  color: '#666',
  maxWidth: 420,
});

const Slider = styled('input')({ flex: 1 });


interface ColorFieldProps {
  value?: string;
  fallback: string;
  onChange: (color: string | undefined) => void;
  resetLabel?: string;
}

function ColorField({ value, fallback, onChange, resetLabel }: ColorFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = value ?? fallback;

  return (
    <InlineRow>
      <SwatchInput type="color" value={shown} onChange={(e) => onChange(e.target.value)} />
      <HexInput
        value={draft ?? shown}
        onChange={(e) => {
          const typed = e.target.value.trim();
          if (isHexColor(typed)) {
            setDraft(null);
            onChange(typed.toLowerCase());
          } else {
            setDraft(e.target.value);
          }
        }}
        onBlur={() => setDraft(null)}
      />
      {resetLabel && value && (
        <SmallOutlineButton type="button" onClick={() => onChange(undefined)}>{resetLabel}</SmallOutlineButton>
      )}
    </InlineRow>
  );
}

type BackgroundMode = 'color' | 'image';

type PerGameText = { trueFalse: string; order: string; trivia: string; puzzle: string; all: string };

function textFor(byType: PerGameText, gameType: string | undefined): string {
  if (!gameType) return byType.all;
  return gameType === 'order' || gameType === 'trivia' || gameType === 'puzzle' ? byType[gameType] : byType.trueFalse;
}

interface GameDesignSectionProps {
  value: GameDesign;
  onChange: (design: GameDesign) => void;
  previewTitle?: string;
  gameType?: string;
  embedded?: {
    theme: EmbeddedTheme;
    select: (theme: EmbeddedTheme) => void;
    preview: ReactNode;
  };
  source?: GameDesignSource;
  onSourceChange?: (source: GameDesignSource) => void;
}

export default function GameDesignSection({ value, onChange, previewTitle, gameType, source, onSourceChange, embedded }: GameDesignSectionProps) {
  const t = useTranslations(texts);
  const { admin } = useAdminAuth();
  const canBrowseLibrary = admin?.role === 'admin' || admin?.role === 'super_admin';
  const background = value.background;
  const savedMode: BackgroundMode | null =
    background?.kind === 'color' || background?.kind === 'image' ? background.kind : null;
  const [chosenMode, setChosenMode] = useState<BackgroundMode | null>(null);
  const mode = chosenMode ?? savedMode;
  const [libraryRefreshKey, setLibraryRefreshKey] = useState(0);
  const [lastColor, setLastColor] = useState(background?.kind === 'color' ? background.color : FIRST_BACKGROUND_COLOR);

  const update = (patch: Partial<GameDesign>) => onChange({ ...value, ...patch });

  const chooseColorMode = () => {
    setChosenMode('color');
    if (background?.kind !== 'color') update({ background: { kind: 'color', color: lastColor } });
  };

  const setBackgroundColor = (color: string | undefined) => {
    const next = color ?? FIRST_BACKGROUND_COLOR;
    setLastColor(next);
    update({ background: { kind: 'color', color: next } });
  };

  const pickImage = (url: string) => {
    const overlay = background?.kind === 'image' ? background.overlay : undefined;
    update({ background: overlay ? { kind: 'image', url, overlay } : { kind: 'image', url } });
  };

  const setOverlay = (overlay: number) => {
    if (background?.kind !== 'image') return;
    update({ background: overlay ? { kind: 'image', url: background.url, overlay } : { kind: 'image', url: background.url } });
  };

  const resetBackground = () => {
    setChosenMode(null);
    update({ background: undefined });
  };

  const embeddedPreview = embedded && (
    <EmbeddedPreviewFrame inert>
      <EmbeddedPreviewScale>{embedded.preview}</EmbeddedPreviewScale>
    </EmbeddedPreviewFrame>
  );

  const editor = (
    <Layout>
      <Controls>
        <div>
          <SubLabel>{t.background}</SubLabel>
          <ModeRow>
            <SelectionGroup>
              <ModeButton type="button" selected={mode === 'color'} onClick={chooseColorMode}>{t.colorMode}</ModeButton>
              <ModeButton type="button" selected={mode === 'image'} onClick={() => setChosenMode('image')}>{t.imageMode}</ModeButton>
            </SelectionGroup>
            <SmallOutlineButton type="button" onClick={resetBackground} disabled={!background && !mode}>
              {t.resetToDefault}
            </SmallOutlineButton>
          </ModeRow>

          {mode === 'color' && (
            <ColorField
              value={background?.kind === 'color' ? background.color : undefined}
              fallback={lastColor}
              onChange={setBackgroundColor}
            />
          )}

          {mode === 'image' && (
            <div>
              <InlineRow>
                {background?.kind === 'image' ? (
                  <ChosenImage src={background.url} alt={t.chosenImage} />
                ) : (
                  <Hint>{t.noImageYet}</Hint>
                )}
                <FileUploadButton
                  accept={BACKGROUND_IMAGE_ACCEPT}
                  folder={BACKGROUNDS_UPLOAD_FOLDER}
                  label={t.uploadNewImage}
                  uploadingLabel={t.uploading}
                  onUploaded={(url) => {
                    pickImage(url);
                    setLibraryRefreshKey((key) => key + 1);
                  }}
                />
              </InlineRow>

              {background?.kind === 'image' && (
                <div style={{ marginTop: 12 }}>
                  <SubLabel>{t.overlay}</SubLabel>
                  <SliderRow>
                    <span>{t.darker}</span>
                    <Slider
                      type="range"
                      min={-MAX_BACKGROUND_OVERLAY}
                      max={MAX_BACKGROUND_OVERLAY}
                      step={0.05}
                      value={background.overlay ?? 0}
                      onChange={(e) => setOverlay(Number(e.target.value))}
                    />
                    <span>{t.lighter}</span>
                  </SliderRow>
                </div>
              )}

              {canBrowseLibrary && (
                <LibraryBox>
                  <MediaBrowser
                    accept={BACKGROUND_IMAGE_ACCEPT}
                    initialFolder={BACKGROUNDS_LIBRARY_FOLDER}
                    refreshKey={libraryRefreshKey}
                    onPick={(item) => pickImage(item.url)}
                  />
                </LibraryBox>
              )}
            </div>
          )}
        </div>

        <div>
          <SubLabel>{embedded ? t.embeddedText : t.textColor}</SubLabel>
          <Hint>{embedded ? t.embeddedTextHint : textFor(t.textColorHint, gameType)}</Hint>
          <ColorField
            value={value.textColor}
            fallback={embedded ? '#16324b' : GAME_DESIGN_DEFAULTS.textColor}
            onChange={(textColor) => update({ textColor })}
            resetLabel={t.useDefault}
          />
        </div>

        <div>
          <SubLabel>{embedded ? t.embeddedCard : t.cardColor}</SubLabel>
          {!embedded && <Hint>{t.cardColorHint}</Hint>}
          <ColorField
            value={value.cardColor}
            fallback={embedded ? '#146e79' : GAME_DESIGN_DEFAULTS.cardColor}
            onChange={(cardColor) => update({ cardColor })}
            resetLabel={t.useDefault}
          />
        </div>
      </Controls>

      <PreviewColumn>
        <SubLabel>{t.preview}</SubLabel>
        {embedded ? embeddedPreview : <GameDesignPreview
          design={value}
          gameType={gameType}
          title={previewTitle?.trim() || t.previewTitle}
          card={t.previewCard}
          prompt={textFor(t.previewPrompt, gameType)}
        />}
      </PreviewColumn>
    </Layout>
  );

  if (embedded) {
    return (
      <div>
        <SectionLabel>{t.sectionTitle}</SectionLabel>
        <Select aria-label={t.sectionTitle} value={embedded.theme}
          onChange={(e: ChangeEvent<HTMLSelectElement>) => embedded.select(e.target.value as EmbeddedTheme)}>
          <option value="activity">{t.inherit}</option>
          <option value="neutral">{t.general}</option>
          <option value="case47">{t.case47}</option>
          <option value="custom">{t.customDesign}</option>
        </Select>
        {embedded.theme === 'activity' && <Hint>{t.inheritHint}</Hint>}
        {gameType === 'investigation' && embedded.theme !== 'case47' && <Hint>{t.floorHint}</Hint>}
        {embedded.theme === 'custom' ? <><Hint>{t.customDesignHint}</Hint>{editor}</> : (
          <StandalonePreview>
            <SubLabel>{t.preview}</SubLabel>
            {embeddedPreview}
          </StandalonePreview>
        )}
      </div>
    );
  }

  const isActivityWide = !onSourceChange;

  if (isActivityWide) {
    return (
      <div>
        <SectionLabel>{t.activitySectionTitle}</SectionLabel>
        <Hint>{t.activitySectionHint}</Hint>
        {editor}
      </div>
    );
  }

  return (
    <div>
      <SectionLabel>{t.sectionTitle}</SectionLabel>
      <ModeRow>
        <SelectionGroup>
          <ModeButton type="button" selected={source !== 'custom'} onClick={() => onSourceChange('activity')}>{t.followActivity}</ModeButton>
          <ModeButton type="button" selected={source === 'custom'} onClick={() => onSourceChange('custom')}>{t.customDesign}</ModeButton>
        </SelectionGroup>
      </ModeRow>
      {source === 'custom' ? (
        <>
          <Hint>{t.customDesignHint} {t.sectionHint}</Hint>
          {editor}
        </>
      ) : (
        <Hint>{t.followActivityHint}</Hint>
      )}
    </div>
  );
}

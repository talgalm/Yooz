import { useState, useEffect, useRef, FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams, useLocation } from 'react-router-dom';
import { styled } from '@mui/material/styles';
import { useTranslations } from '../../../context/LanguageContext';
import { texts } from './AdminGameConfigPage.i18n';
import { adminApiFetch } from '../../../utils/adminApi';
import EditOnly from '../../../components/EditOnly';
import FileUploadButton from '../../../components/FileUploadButton';
import ContentLanguageTabs from '../../../components/TranslationsPanel/ContentLanguageTabs';
import {
  AdminPage,
  AdminHeader,
  AdminContent,
  Form,
  Input,
  PrimaryButton,
  ErrorText,
  SelectionButton,
  SelectionGroup,
} from '../../../components/styled';
import {
  AdminCardWide,
  PageTitle,
  PageTopRow,
  DesktopFormGrid,
  FormSectionCard,
  FormSectionCardWide,
  SectionLabel,
  SectionLabelNoMargin,
  SmallOutlineButton,
  ToggleButton,
  InlineRowGap12,
} from '../styled';
import type { GameData, GameConfigHandle } from './types';
import OrderGameConfig from './OrderGameConfig';
import TriviaGameConfig from './TriviaGameConfig';
import PuzzleGameConfig from './PuzzleGameConfig';
import TrueFalseGameConfig from './TrueFalseGameConfig';
import BallGameConfig from './BallGameConfig';
import TrashSortGameConfig from './TrashSortGameConfig';
import GameDesignSection from './GameDesignSection';
import { gameDesignSourceOf, gameDesignToSave, isDesignableGameType, parseGameDesign, type GameDesign, type GameDesignSource } from '../../../utils/gameDesign';

const HintToggleRow = styled(InlineRowGap12)({
  marginBottom: 8,
});

const RandomButton = styled('button')({
  background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
  color: '#fff',
  fontSize: 13,
  fontWeight: 700,
  padding: '8px 18px',
  borderRadius: 8,
  border: '2px solid #b45309',
  cursor: 'pointer',
  fontFamily: 'inherit',
  boxShadow: '0 2px 0 #92400e',
  transition: 'all 0.1s ease',
  '&:active': { transform: 'translateY(2px)', boxShadow: 'none' },
});

export default function AdminGameConfigPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const t = useTranslations(texts);

  const validTypes = ['order', 'trivia', 'puzzle', 'trueFalse', 'ballGame'];
  const typeFromUrl = searchParams.get('type');
  const defaultType = typeFromUrl && validTypes.includes(typeFromUrl) ? typeFromUrl : 'order';

  const [name, setName] = useState('');
  const [type, setType] = useState(defaultType);
  const [description, setDescription] = useState('');
  const [customer, setCustomer] = useState('');
  const [theme, setTheme] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');

  const [instructions, setInstructions] = useState('');
  const [startButtonText, setStartButtonText] = useState('');
  const [endTitle, setEndTitle] = useState('');
  const [endButtonText, setEndButtonText] = useState('');
  const [hintEnabled, setHintEnabled] = useState(false);
  const [hintText, setHintText] = useState('');
  const [hintImageUrl, setHintImageUrl] = useState('');

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(!!id);

  const [initialSettings, setInitialSettings] = useState<Record<string, unknown> | undefined>(undefined);
  const [design, setDesign] = useState<GameDesign>({});
  const [designSource, setDesignSource] = useState<GameDesignSource>('activity');

  const [jigsawChoice, setJigsawChoice] = useState<boolean>();
  const jigsaw = type === 'puzzle' && (jigsawChoice ?? (!initialSettings || initialSettings.puzzleVariant === 'jigsaw'));
  const designable = isDesignableGameType(type) || (type === 'puzzle' && !jigsaw);

  const orderRef = useRef<GameConfigHandle>(null);
  const triviaRef = useRef<GameConfigHandle>(null);
  const puzzleRef = useRef<GameConfigHandle>(null);
  const trueFalseRef = useRef<GameConfigHandle>(null);
  const ballRef = useRef<GameConfigHandle>(null);
  const trashSortRef = useRef<GameConfigHandle>(null);
  useEffect(() => {
    if (!id) return;
    adminApiFetch<{ game: GameData }>(`/api/admin/games/${id}`)
      .then((data) => {
        const g = data.game;
        setName(g.name);
        setType(g.type);
        setDescription(g.description || '');
        setCustomer(g.customer || '');
        setTheme(g.theme || '');
        setTags(g.tags || []);
        const s = g.settings as Record<string, unknown>;
        setInstructions((s.instructions as string) || '');
        setStartButtonText((s.startButtonText as string) || '');
        setEndTitle((s.endTitle as string) || '');
        setEndButtonText((s.endButtonText as string) || '');
        if (s.hint && typeof s.hint === 'object') {
          const h = s.hint as Record<string, unknown>;
          setHintEnabled(!!h.enabled);
          setHintText((h.text as string) || '');
          setHintImageUrl((h.imageUrl as string) || '');
        }
        setDesign(parseGameDesign(s.design));
        setDesignSource(gameDesignSourceOf(s.design));
        setInitialSettings(s);
        setInitialLoading(false);
      })
      .catch(() => navigate('/admin/dashboard?tab=stations'));
  }, [id, navigate]);

  useEffect(() => {
    if (id) return;
    const lib = (location.state as { libraryItem?: { name: string; type: string; description?: string; customer?: string; tags?: string[]; settings?: Record<string, unknown> } })?.libraryItem;
    if (!lib) return;

    setName(lib.name || '');
    if (lib.type && validTypes.includes(lib.type)) {
      setType(lib.type);
    }
    setDescription(lib.description || '');
    setCustomer(lib.customer || '');
    setTags((lib.tags || []).filter(t => t !== 'imported'));

    const s = lib.settings || {};
    setInstructions((s.instructions as string) || '');
    setStartButtonText((s.startButtonText as string) || '');
    setEndTitle((s.endTitle as string) || '');
    setEndButtonText((s.endButtonText as string) || '');
    if (s.hint && typeof s.hint === 'object') {
      const h = s.hint as Record<string, unknown>;
      setHintEnabled(!!h.enabled);
      setHintText((h.text as string) || '');
      setHintImageUrl((h.imageUrl as string) || '');
    }
    setDesign(parseGameDesign(s.design));
    setDesignSource(gameDesignSourceOf(s.design));
    setInitialSettings(s);
  }, []);

  const getActiveRef = () => {
    switch (type) {
      case 'order': return orderRef;
      case 'trivia': return triviaRef;
      case 'puzzle': return puzzleRef;
      case 'trueFalse': return trueFalseRef;
      case 'ballGame': return ballRef;
      case 'trashSort': return trashSortRef;
      default: return null;
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const activeRef = getActiveRef();
    if (activeRef?.current) {
      const validationError = activeRef.current.validate();
      if (validationError) {
        setError(validationError);
        return;
      }
    }

    setLoading(true);
    try {
      const hintConfig = !jigsaw && hintEnabled && (hintText.trim() || hintImageUrl.trim())
        ? { hint: { enabled: true, text: hintText.trim(), imageUrl: hintImageUrl.trim() || undefined } }
        : {};

      const gameTypeSettings = activeRef?.current?.getSettings() ?? {};

      const settings: Record<string, unknown> = {
        instructions: instructions.trim() || undefined,
        startButtonText: startButtonText.trim() || undefined,
        endTitle: endTitle.trim() || undefined,
        endButtonText: endButtonText.trim() || undefined,
        ...hintConfig,
        ...gameTypeSettings,
        ...(designable && { design: gameDesignToSave(designSource, design) }),
      };

      const payload = {
        name: name.trim(),
        type,
        description: description.trim() || undefined,
        customer: customer.trim() || undefined,
        theme: theme.trim() || undefined,
        tags,
        settings,
      };

      if (id) {
        await adminApiFetch(`/api/admin/games/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await adminApiFetch('/api/admin/games', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      navigate('/admin/dashboard?tab=stations');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setLoading(false);
    }
  };

  const gameNames: Record<string, string> = {
    order: 'סדר נכון - טסט',
    trivia: 'טריוויה - טסט',
    puzzle: 'פאזל - טסט',
    trueFalse: 'נכון או לא - טסט',
    ballGame: 'כדור לסל - טסט',
    trashSort: 'מיון אשפה - טסט',
  };

  const handleFillRandom = () => {
    if (jigsaw) {
      setName(t.sampleName);
      setInstructions(t.sampleIntro);
      setEndTitle(t.sampleEnd);
      puzzleRef.current?.fillRandom?.();
      return;
    }
    const ts = Date.now().toString().slice(-4);
    setName(`${gameNames[type] || 'משחק טסט'} #${ts}`);
    setDescription('משחק לבדיקה');
    setCustomer('לקוח טסט');
    setTheme('נושא טסט');
    setInstructions('ענו על כל השאלות בהצלחה!');
    setHintEnabled(true);
    setHintText('זהו רמז לדוגמה');
    const activeRef = getActiveRef();
    activeRef?.current?.fillRandom?.();
  };

  if (initialLoading) return null;

  return (
    <AdminPage>
      <AdminHeader>
        <img src="/images/logo-purple.png" alt="Yooz" style={{ height: 32 }} />
        <SmallOutlineButton onClick={() => navigate('/admin/dashboard?tab=stations')}>{t.back}</SmallOutlineButton>
      </AdminHeader>
      <AdminContent>
        <ContentLanguageTabs kind="games" id={id}>
        <AdminCardWide>
          <PageTopRow>
            <PageTitle style={{ marginBottom: 0 }}>{t.title}</PageTitle>
            {!id && <RandomButton type="button" onClick={handleFillRandom}>🎲 Random</RandomButton>}
          </PageTopRow>
          <Form onSubmit={handleSubmit}>
            <DesktopFormGrid>
              <FormSectionCard>
                <Input
                  placeholder={t.gameName}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
                <div>
                  <SectionLabel>{t.gameType}</SectionLabel>
                  <SelectionGroup>
                    <SelectionButton type="button" selected={type === 'order'} onClick={() => setType('order')}>
                      Order
                    </SelectionButton>
                    <SelectionButton type="button" selected={type === 'trivia'} onClick={() => setType('trivia')}>
                      Trivia
                    </SelectionButton>
                    <SelectionButton type="button" selected={type === 'puzzle'} onClick={() => setType('puzzle')}>
                      Puzzle
                    </SelectionButton>
                    <SelectionButton type="button" selected={type === 'trueFalse'} onClick={() => setType('trueFalse')}>
                      True/False
                    </SelectionButton>
                    <SelectionButton type="button" selected={type === 'ballGame'} onClick={() => setType('ballGame')}>
                      Ball Game
                    </SelectionButton>
                  </SelectionGroup>
                </div>
                <Input
                  placeholder={t.description}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
                <Input
                  placeholder={t.customer}
                  value={customer}
                  onChange={(e) => setCustomer(e.target.value)}
                />
                <Input
                  placeholder={t.theme}
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                />
                <div>
                  <SectionLabel>{t.tags || 'Tags'}</SectionLabel>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                    {tags.map((tag, i) => (
                      <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 10px', fontSize: 12, fontWeight: 600, borderRadius: 20, background: '#f0eefa', color: '#6c5ce7' }}>
                        {tag}
                        <span style={{ cursor: 'pointer', marginInlineStart: 2 }} onClick={() => setTags(tags.filter((_, j) => j !== i))}>×</span>
                      </span>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <Input
                      placeholder={t.addTag || 'Add tag...'}
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const v = tagInput.trim();
                          if (v && !tags.includes(v)) setTags([...tags, v]);
                          setTagInput('');
                        }
                      }}
                      style={{ flex: 1 }}
                    />
                  </div>
                </div>
              </FormSectionCard>

              <FormSectionCard>
                <div>
                  <SectionLabel>{t.instructions}</SectionLabel>
                  <Input
                    placeholder={
                      type === 'trueFalse'
                        ? t.trueFalseInstructionsPlaceholder
                        : type === 'puzzle'
                          ? (jigsaw ? t.jigsawIntro : t.puzzleInstructionsPlaceholder)
                          : type === 'trivia'
                            ? t.triviaInstructionsPlaceholder
                            : type === 'ballGame'
                              ? t.ballGameInstructionsPlaceholder
                              : type === 'trashSort'
                                ? t.trashSortInstructionsPlaceholder
                                : t.instructionsPlaceholder
                    }
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                  />
                </div>

                <div>
                  <SectionLabel>{t.startButtonText}</SectionLabel>
                  <Input
                    placeholder={t.startButtonTextPlaceholder}
                    value={startButtonText}
                    onChange={(e) => setStartButtonText(e.target.value)}
                  />
                </div>

                <div>
                  <SectionLabel>{t.endTitle}</SectionLabel>
                  <Input
                    placeholder={t.endTitlePlaceholder}
                    value={endTitle}
                    onChange={(e) => setEndTitle(e.target.value)}
                  />
                </div>

                <div>
                  <SectionLabel>{t.endButtonText}</SectionLabel>
                  <Input
                    placeholder={t.endButtonTextPlaceholder}
                    value={endButtonText}
                    onChange={(e) => setEndButtonText(e.target.value)}
                  />
                </div>

                {!jigsaw && <div>
                  <HintToggleRow>
                    <SectionLabelNoMargin>{t.hintLabel}</SectionLabelNoMargin>
                    <ToggleButton
                      type="button"
                      selected={hintEnabled}
                      onClick={() => setHintEnabled((v) => !v)}
                    >
                      {hintEnabled ? 'ON' : 'OFF'}
                    </ToggleButton>
                  </HintToggleRow>
                  {hintEnabled && (
                    <>
                      <Input
                        placeholder={t.hintPlaceholder}
                        value={hintText}
                        onChange={(e) => setHintText(e.target.value)}
                      />
                      <SectionLabel style={{ marginTop: 12 }}>{t.hintImageLabel}</SectionLabel>
                      <InlineRowGap12>
                        <FileUploadButton
                          accept="image/*"
                          onUploaded={(url) => setHintImageUrl(url)}
                          label={t.upload}
                          uploadingLabel={t.uploading}
                        />
                        <Input
                          placeholder={t.hintImagePlaceholder}
                          value={hintImageUrl}
                          onChange={(e) => setHintImageUrl(e.target.value)}
                          style={{ flex: 1 }}
                        />
                      </InlineRowGap12>
                      {hintImageUrl && (
                        <div style={{ marginTop: 8 }}>
                          <img
                            src={hintImageUrl}
                            alt=""
                            style={{ maxHeight: 120, maxWidth: '100%', borderRadius: 8, display: 'block' }}
                          />
                          <SmallOutlineButton
                            type="button"
                            onClick={() => setHintImageUrl('')}
                            style={{ marginTop: 8 }}
                          >
                            {t.removeHintImage}
                          </SmallOutlineButton>
                        </div>
                      )}
                    </>
                  )}
                </div>}
              </FormSectionCard>
            </DesktopFormGrid>

            {designable && (
              <FormSectionCardWide>
                <GameDesignSection
                  value={design}
                  onChange={setDesign}
                  previewTitle={name}
                  gameType={type}
                  source={designSource}
                  onSourceChange={setDesignSource}
                />
              </FormSectionCardWide>
            )}

            <FormSectionCardWide>
              {type === 'order' && (
                <OrderGameConfig ref={orderRef} t={t} initialSettings={initialSettings} />
              )}
              {type === 'trivia' && (
                <TriviaGameConfig ref={triviaRef} t={t} initialSettings={initialSettings} />
              )}
              {type === 'puzzle' && (
                <>
                  <div>
                    <SectionLabel>{t.puzzleVersion}</SectionLabel>
                    <SelectionGroup>
                      <SelectionButton type="button" selected={jigsaw} aria-pressed={jigsaw} onClick={() => setJigsawChoice(true)}>
                        {t.jigsaw}
                      </SelectionButton>
                      <SelectionButton type="button" selected={!jigsaw} aria-pressed={!jigsaw} onClick={() => setJigsawChoice(false)}>
                        {t.legacyPuzzle}
                      </SelectionButton>
                    </SelectionGroup>
                  </div>
                  <PuzzleGameConfig ref={puzzleRef} t={t} initialSettings={initialSettings} jigsaw={jigsaw}
                    preview={{ name, instructions, startButtonText }} />
                </>
              )}
              {type === 'trueFalse' && (
                <TrueFalseGameConfig ref={trueFalseRef} t={t} initialSettings={initialSettings} />
              )}
              {type === 'ballGame' && (
                <BallGameConfig ref={ballRef} t={t} initialSettings={initialSettings} />
              )}
              {type === 'trashSort' && (
                <TrashSortGameConfig ref={trashSortRef} t={t} initialSettings={initialSettings} />
              )}
            </FormSectionCardWide>

            <FormSectionCardWide>
              {error && <ErrorText>{error}</ErrorText>}
              <EditOnly notice>
                <PrimaryButton type="submit" disabled={loading || !name.trim()}>
                  {loading ? t.saving : t.save}
                </PrimaryButton>
              </EditOnly>
            </FormSectionCardWide>
          </Form>
        </AdminCardWide>
        </ContentLanguageTabs>
      </AdminContent>
    </AdminPage>
  );
}

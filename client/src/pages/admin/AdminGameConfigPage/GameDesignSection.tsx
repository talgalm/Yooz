import { styled } from '@mui/material/styles';
import { useTranslations } from '../../../context/LanguageContext';
import { SectionLabel, SubLabel } from '../styled';
import GameColorEditor from './GameColorEditor';
import GameDesignPreview from './GameDesignPreview';
import { texts } from './GameDesignSection.i18n';
import type { GameDesign } from '../../../utils/gameDesign';

const Layout = styled('div')({
  display: 'flex',
  gap: 24,
  alignItems: 'flex-start',
  '@media (max-width: 900px)': { flexDirection: 'column-reverse' },
});

const PreviewColumn = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 8,
  position: 'sticky',
  top: 16,
});

const Hint = styled('p')({
  margin: '0 0 16px',
  fontSize: 13,
  color: '#6b6880',
});

interface GameDesignSectionProps {
  value: GameDesign;
  onChange: (design: GameDesign) => void;
}

export default function GameDesignSection({ value, onChange }: GameDesignSectionProps) {
  const t = useTranslations(texts);
  return (
    <div>
      <SectionLabel>{t.sectionTitle}</SectionLabel>
      <Hint>{t.sectionHint}</Hint>
      <Layout>
        <GameColorEditor value={value} onChange={onChange} />
        <PreviewColumn>
          <SubLabel>{t.preview}</SubLabel>
          <GameDesignPreview design={value} title={t.previewTitle} card={t.previewCard} prompt={t.previewPrompt} />
        </PreviewColumn>
      </Layout>
    </div>
  );
}

import { useState } from 'react';
import { styled } from '@mui/material/styles';
import { useTranslations } from '../../../context/LanguageContext';
import { texts } from './AdminAiAgentTab.i18n';
import { UiIcon } from './AdminAiAgentTab.icons';
import { changeStationImage, type DraftStation } from './aiAgentApi';
import { Button, ErrorBox, Row } from './styled';

const Panel = styled('div')({
  display: 'flex',
  gap: 14,
  alignItems: 'center',
  flexWrap: 'wrap',
  padding: 12,
  border: '1px solid #ecebf4',
  borderRadius: 14,
  background: '#fff',
  '& img': { width: 168, height: 126, objectFit: 'cover', borderRadius: 10, display: 'block', background: '#f1f0f7' },
  '& .empty': { width: 168, height: 126, borderRadius: 10, background: '#f6f6fb', border: '1px dashed #d9d6e6', display: 'grid', placeItems: 'center', color: '#6f6b85' },
});

interface StationImagePanelProps {
  requestId: string;
  activityIndex: number;
  stationIndex: number;
  station: DraftStation;
  readOnly: boolean;
  onImage: (imageUrl: string | undefined) => void;
}

export default function StationImagePanel({ requestId, activityIndex, stationIndex, station, readOnly, onImage }: StationImagePanelProps) {
  const t = useTranslations(texts);
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const run = async (action: 'remove' | 'regenerate') => {
    setWorking(true);
    setFailed(null);
    try {
      const { draft } = await changeStationImage(requestId, activityIndex, stationIndex, action);
      onImage(draft.imageUrl);
    } catch (err) {
      setFailed(err instanceof Error && err.message === 'cost' ? t.imageCostCap : t.imageFailed);
    }
    setWorking(false);
  };

  return (
    <Panel>
      {station.imageUrl ? <img src={station.imageUrl} alt={t.stationImageAlt.replace('{title}', station.title)} /> : <span className="empty"><UiIcon name="spark" size={22} /></span>}
      {!readOnly && (
        <Row style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 8 }}>
          <Button type="button" $small disabled={working} onClick={() => void run('regenerate')}>
            <UiIcon name="refresh" size={14} />
            {working ? t.imageWorking : station.imageUrl ? t.imageRegenerate : t.imageAdd}
          </Button>
          {station.imageUrl && <Button type="button" $small $variant="quiet" disabled={working} onClick={() => void run('remove')}>{t.imageRemove}</Button>}
        </Row>
      )}
      {failed && <ErrorBox role="alert" style={{ flexBasis: '100%' }}>{failed}</ErrorBox>}
    </Panel>
  );
}

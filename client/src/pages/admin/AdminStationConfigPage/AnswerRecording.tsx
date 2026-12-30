import { useState } from 'react';
import { styled } from '@mui/material/styles';
import { useTranslations } from '../../../context/LanguageContext';
import FileUploadButton from '../../../components/FileUploadButton';
import { InlineRow, RemoveOutlineButton } from '../styled';
import { texts } from './AnswerRecording.i18n';

const FORMATS_EVERY_PHONE_PLAYS = 'audio/mpeg,audio/wav,audio/mp4,audio/x-m4a,.mp3,.wav,.m4a';

const Row = styled(InlineRow)({
  marginTop: 10,
});

const Player = styled('audio')({
  flex: '1 1 220px',
  minWidth: 0,
  maxWidth: 340,
  height: 38,
});

const RemoveRecording = styled(RemoveOutlineButton)({
  padding: '7px 12px',
  fontSize: 13,
});

const Outdated = styled('p')({
  margin: '8px 0 0',
  fontSize: 13,
  lineHeight: 1.5,
  color: '#a15c00',
});

interface AnswerRecordingProps {
  answer: string;
  audioUrl?: string;
  onChange: (audioUrl: string | undefined) => void;
}

export default function AnswerRecording({ answer, audioUrl, onChange }: AnswerRecordingProps) {
  const t = useTranslations(texts);
  const [recordedAnswer] = useState(answer.trim());

  return (
    <>
      <Row>
        {audioUrl && <Player controls preload="metadata" src={audioUrl} aria-label={t.listen} />}
        <FileUploadButton
          accept={FORMATS_EVERY_PHONE_PLAYS}
          onUploaded={onChange}
          label={audioUrl ? t.replace : t.upload}
          uploadingLabel={t.uploading}
        />
        {audioUrl && <RemoveRecording type="button" onClick={() => onChange(undefined)}>{t.remove}</RemoveRecording>}
      </Row>
      {audioUrl && recordedAnswer !== answer.trim() && <Outdated role="status">{t.outdated}</Outdated>}
    </>
  );
}

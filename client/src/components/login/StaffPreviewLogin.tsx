import { useEffect, useRef, useState, type ReactNode } from 'react';
import { styled } from '@mui/material/styles';
import { useTranslations } from '../../context/LanguageContext';
import { texts } from './StaffPreviewLogin.i18n';

interface Props {
  activityCode: string;
  onLogin: (data: { activityCode: string; participantName: string }) => Promise<void>;
  onSuccess: () => void;
  fallback: ReactNode;
}

const Status = styled('p')({
  margin: 0,
  color: 'rgba(255,255,255,0.88)',
  fontSize: 15,
  textAlign: 'center',
});

export default function StaffPreviewLogin({ activityCode, onLogin, onSuccess, fallback }: Props) {
  const t = useTranslations(texts);
  const [failed, setFailed] = useState(false);
  const tried = useRef(false);

  useEffect(() => {
    if (tried.current) return;
    tried.current = true;
    onLogin({ activityCode, participantName: t.previewName }).then(onSuccess, () => setFailed(true));
  }, [activityCode, onLogin, onSuccess, t.previewName]);

  if (failed) return <>{fallback}</>;
  return <Status role="status">{t.entering}</Status>;
}

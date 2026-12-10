import { useParams } from 'react-router-dom';
import { useTranslations } from '../context/LanguageContext';
import { isWorkerActivity } from '../utils/workerSession';
import { texts } from './ActivityLogoutButton.i18n';
import { ExitIcon, WorkerAreaIcon } from './ActivityLogoutButton.icons';
import { DarkHeaderActionIconButton, PuzzleDarkHeaderActionIconButton } from './styled';

interface ActivityLogoutButtonProps {
  onClick: () => void;
  ariaLabel: string;
  variant?: 'default' | 'puzzle';
  iconColor?: string;
}

export default function ActivityLogoutButton({ onClick, ariaLabel, variant = 'default', iconColor }: ActivityLogoutButtonProps) {
  const t = useTranslations(texts);
  const { code } = useParams<{ code?: string }>();
  const toWorkerArea = isWorkerActivity(code);
  const label = toWorkerArea ? t.backToWorkerArea : ariaLabel;
  const Btn = variant === 'puzzle' ? PuzzleDarkHeaderActionIconButton : DarkHeaderActionIconButton;
  return (
    <Btn type="button" onClick={onClick} aria-label={label} title={label} iconColor={iconColor}>
      {toWorkerArea ? <WorkerAreaIcon /> : <ExitIcon />}
    </Btn>
  );
}

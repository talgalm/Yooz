import { createPortal } from 'react-dom';
import { styled } from '@mui/material/styles';
import { useTranslations } from '../../context/LanguageContext';
import { texts } from './ArStation.i18n';

const Cover = styled('div', { shouldForwardProp: (prop) => prop !== 'seeThrough' })<{ seeThrough: boolean }>(({ seeThrough }) => ({
  position: 'fixed',
  inset: 0,
  zIndex: 1300,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: seeThrough ? 'transparent' : '#1d0838',
}));

const LoadingPill = styled('div')({
  padding: '12px 22px',
  borderRadius: 999,
  background: 'rgba(29, 8, 56, 0.72)',
  border: '2px solid rgba(255, 255, 255, 0.85)',
  color: '#fff',
  fontSize: 17,
  fontWeight: 800,
});

export const ExitButton = styled('button')({
  width: 44,
  height: 44,
  borderRadius: '50%',
  border: '2px solid rgba(255, 255, 255, 0.85)',
  background: 'rgba(29, 8, 56, 0.72)',
  color: '#fff',
  fontSize: 22,
  fontWeight: 900,
  lineHeight: 1,
  cursor: 'pointer',
  fontFamily: 'inherit',
  boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)',
});

const CornerExit = styled(ExitButton)({
  position: 'absolute',
  top: 'calc(env(safe-area-inset-top, 0px) + 14px)',
  insetInlineStart: 14,
});

interface ArLoadingProps {
  overlayRoot: HTMLElement;
  immersive: boolean;
  onExit: () => void;
}

export default function ArLoading({ overlayRoot, immersive, onExit }: ArLoadingProps) {
  const t = useTranslations(texts);
  return createPortal(
    <Cover seeThrough={immersive}>
      <LoadingPill role="status">{t.loading}</LoadingPill>
      <CornerExit type="button" aria-label={t.exit} onClick={onExit}>✕</CornerExit>
    </Cover>,
    overlayRoot,
  );
}

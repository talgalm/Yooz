import { styled } from '@mui/material/styles';
import { useBrowserColors } from '../hooks/useBrowserColors';
import { useKnownActivityPalette } from '../utils/activityTheme';
import { loadingBrowserColors } from '../utils/browserColors';
import { LoaderWave } from './styled';

const Screen = styled('div', { shouldForwardProp: (prop) => prop !== '$plain' })<{ $plain: boolean }>(({ $plain }) => ({
  position: 'fixed',
  inset: 0,
  zIndex: 10,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: $plain
    ? '#fff'
    : 'linear-gradient(180deg, var(--palette-page-top, #8B2FC9), var(--palette-page-bottom, #8B2FC9))',
  color: $plain ? '#8d8d97' : '#fff',
}));

const Letters = styled(LoaderWave)({ color: 'inherit' });

const Note = styled('div')({
  position: 'absolute',
  bottom: 80,
  fontSize: 14,
  opacity: 0.85,
});

interface Props {
  code: string | undefined;
  label: string;
  note?: string;
}

export default function ActivityLoadingScreen({ code, label, note }: Props) {
  const palette = useKnownActivityPalette(code);
  useBrowserColors(loadingBrowserColors(palette));
  return (
    <Screen $plain={!palette}>
      <Letters aria-label={label}>
        <span>Y</span>
        <span>o</span>
        <span>o</span>
        <span>z</span>
      </Letters>
      {note && <Note>{note}</Note>}
    </Screen>
  );
}

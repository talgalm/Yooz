import { styled } from '@mui/material/styles';
import { initialOf } from './companyColors';

const Tile = styled('span', { shouldForwardProp: (prop) => !String(prop).startsWith('$') })<{ $size: number; $color: string; $logo: boolean }>(({ $size, $color, $logo }) => ({
  display: 'grid',
  placeItems: 'center',
  flexShrink: 0,
  width: $size,
  height: $size,
  padding: $logo ? Math.round($size * 0.12) : 0,
  borderRadius: Math.round($size * 0.27),
  background: $logo ? '#fff' : $color,
  boxShadow: $logo ? 'inset 0 0 0 1px #ecebf4' : 'none',
  color: '#fff',
  fontSize: Math.round($size * 0.42),
  fontWeight: 800,
  lineHeight: 1,
  overflow: 'hidden',
  '& img': { width: '100%', height: '100%', objectFit: 'contain' },
}));

export default function CompanyMark({ name, logoUrl, color, size }: { name: string; logoUrl?: string; color: string; size: number }) {
  return (
    <Tile $size={size} $color={color} $logo={Boolean(logoUrl)} aria-hidden>
      {logoUrl ? <img src={logoUrl} alt="" /> : initialOf(name)}
    </Tile>
  );
}

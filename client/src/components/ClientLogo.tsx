import { useState } from 'react';
import { styled } from '@mui/material/styles';

type ClientLogoPlacement = 'login' | 'popup' | 'finish';

const LOGO_HEIGHT: Record<ClientLogoPlacement, number> = { login: 48, popup: 64, finish: 52 };

const noForward = { shouldForwardProp: (prop: PropertyKey) => !String(prop).startsWith('$') };

const Frame = styled('div', noForward)<{ $placement: ClientLogoPlacement }>(({ $placement }) => ({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  boxSizing: 'content-box',
  height: LOGO_HEIGHT[$placement],
  maxWidth: $placement === 'popup' ? '70%' : 200,
  padding: $placement === 'popup' ? 0 : '8px 14px',
  borderRadius: 14,
  background: $placement === 'popup' ? 'transparent' : '#fff',
  boxShadow: $placement === 'popup' ? 'none' : '0 4px 14px rgba(0,0,0,0.18)',
  flexShrink: 0,
}));

const LogoImage = styled('img')({
  display: 'block',
  height: '100%',
  maxWidth: '100%',
  objectFit: 'contain',
  userSelect: 'none',
  pointerEvents: 'none',
});

export default function ClientLogo({ url, placement, style }: { url?: string; placement: ClientLogoPlacement; style?: React.CSSProperties }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (!url || failedUrl === url) return null;
  return (
    <Frame $placement={placement} style={style}>
      <LogoImage src={url} alt="" onError={() => setFailedUrl(url)} />
    </Frame>
  );
}

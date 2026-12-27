import type { CSSProperties, ReactNode } from 'react';
import { styled } from '@mui/material/styles';
import { useLang } from '../../context/LanguageContext';

const PHONE_WIDTH = 390;
const PHONE_HEIGHT = 780;
const PREVIEW_SCALE = 0.5;

const Phone = styled('div')({
  width: PHONE_WIDTH * PREVIEW_SCALE,
  height: PHONE_HEIGHT * PREVIEW_SCALE,
  boxSizing: 'content-box',
  overflow: 'hidden',
  border: '6px solid #222',
  borderRadius: 24,
  boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
  direction: 'ltr',
});

const Screen = styled('div')({
  position: 'relative',
  boxSizing: 'border-box',
  width: PHONE_WIDTH,
  height: PHONE_HEIGHT,
  display: 'flex',
  flexDirection: 'column',
  '& > *': { minWidth: '100%' },
  transform: `scale(${PREVIEW_SCALE})`,
  transformOrigin: 'top left',
});

interface PhonePreviewProps {
  inert?: boolean;
  screenStyle?: CSSProperties;
  children: ReactNode;
}

export default function PhonePreview({ inert = false, screenStyle, children }: PhonePreviewProps) {
  const { dir } = useLang();
  return (
    <Phone inert={inert}>
      <Screen dir={dir} style={screenStyle}>{children}</Screen>
    </Phone>
  );
}

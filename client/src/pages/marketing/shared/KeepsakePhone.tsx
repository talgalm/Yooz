import { useRef, useState } from 'react';
import { styled, keyframes } from '@mui/material/styles';
import { C, SHADOW, BP, REDUCED_MOTION } from './tokens';
import useStopWhenUnseen from './useStopWhenUnseen';
import { PlayGlyph } from './KeepsakePhone.icons';

const Phone = styled('figure')({
  position: 'relative',
  width: 200,
  margin: 0,
  padding: 9,
  borderRadius: 38,
  background: '#1B0E24',
  boxShadow: `0 0 0 3px ${C.purple}, ${SHADOW.float}`,
  transform: 'rotate(-3deg)',
  '[dir="ltr"] &': { transform: 'rotate(3deg)' },
  [BP.tablet]: { width: 180 },
  [BP.mobile]: { width: 'min(190px, 50vw)', padding: 7, borderRadius: 32 },
  [REDUCED_MOTION]: { transform: 'none', '[dir="ltr"] &': { transform: 'none' } },
});

const Notch = styled('span')({
  position: 'absolute',
  top: 17,
  left: '50%',
  transform: 'translateX(-50%)',
  width: 46,
  height: 15,
  borderRadius: 999,
  background: '#1B0E24',
  zIndex: 2,
});

const Screen = styled('div')({
  position: 'relative',
  borderRadius: 31,
  overflow: 'hidden',
  aspectRatio: '9 / 16',
  background: C.heading,
});

const ClipVideo = styled('video')({
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  objectFit: 'cover',
  display: 'block',
  '&:fullscreen': { objectFit: 'contain', background: '#000' },
  '&:-webkit-full-screen': { objectFit: 'contain', background: '#000' },
});

const ClipBadge = styled('figcaption')({
  position: 'absolute',
  top: -15,
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: 3,
  whiteSpace: 'nowrap',
  background: '#FFBF4D',
  color: C.heading,
  fontSize: 14,
  fontWeight: 800,
  padding: '7px 16px',
  borderRadius: 999,
  boxShadow: SHADOW.card,
  pointerEvents: 'none',
});

const pulse = keyframes`
  0%   { box-shadow: 0 0 0 0 rgba(255,191,77,0.75); }
  70%  { box-shadow: 0 0 0 18px rgba(255,191,77,0); }
  100% { box-shadow: 0 0 0 0 rgba(255,191,77,0); }
`;

const PlayButton = styled('button')({
  position: 'absolute',
  left: '50%',
  top: '50%',
  transform: 'translate(-50%, -50%)',
  zIndex: 2,
  width: 68,
  height: 68,
  padding: 0,
  border: 'none',
  borderRadius: '50%',
  cursor: 'pointer',
  background: 'rgba(255,255,255,0.94)',
  color: C.purple,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  animation: `${pulse} 2.2s ease-out infinite`,
  transition: 'transform 0.16s ease',
  '&:hover': { transform: 'translate(-50%, -50%) scale(1.08)' },
  '&:focus-visible': { outline: `3px solid ${C.amber}`, outlineOffset: 4 },
  [REDUCED_MOTION]: { animation: 'none', transition: 'none', '&:hover': { transform: 'translate(-50%, -50%)' } },
});

interface KeepsakePhoneProps {
  src: string;
  poster?: string;
  label?: string;
  alt: string;
  playLabel: string;
  videoRatio?: string;
  className?: string;
}

export default function KeepsakePhone({ src, poster, label, alt, playLabel, videoRatio, className }: KeepsakePhoneProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  useStopWhenUnseen(videoRef, { src });

  return (
    <Phone className={className}>
      {label && <ClipBadge>{label}</ClipBadge>}
      <Notch aria-hidden />
      <Screen style={videoRatio ? { aspectRatio: videoRatio } : undefined}>
        <ClipVideo
          ref={videoRef}
          src={src}
          poster={poster}
          playsInline
          preload="none"
          controls={playing}
          aria-label={alt}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
        />
        {!playing && (
          <PlayButton type="button" onClick={() => videoRef.current?.play()} aria-label={playLabel}>
            <PlayGlyph />
          </PlayButton>
        )}
      </Screen>
    </Phone>
  );
}

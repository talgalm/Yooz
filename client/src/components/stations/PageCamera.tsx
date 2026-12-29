import { useEffect, useRef, useState } from 'react';
import { styled } from '@mui/material/styles';
import { useTranslations } from '../../context/LanguageContext';
import { photoFromVideo } from '../../utils/collagePhotoCompress';
import { texts } from './PageCamera.i18n';
import { CloseIcon, FlipCameraIcon } from './PageCamera.icons';

type Facing = 'environment' | 'user';

const SMALLEST_REAL_PICTURE = 16;
const NO_PICTURE_AFTER_MS = 7_000;

interface PageCameraProps {
  title: string;
  hint?: string;
  onShot: (photo: Blob) => void;
  onClose: () => void;
  onUnavailable: () => void;
}

const Stage = styled('div')({
  position: 'fixed',
  inset: 0,
  zIndex: 260,
  display: 'flex',
  flexDirection: 'column',
  background: '#000',
  color: '#fff',
  touchAction: 'manipulation',
});

const Pose = styled('div')({
  flexShrink: 0,
  padding: 'calc(12px + env(safe-area-inset-top, 0px)) 20px 10px',
  textAlign: 'center',
  lineHeight: 1.35,
  '& b': { display: 'block', fontSize: 19, fontWeight: 800 },
  '& span': { fontSize: 16 },
});

const View = styled('div')({
  position: 'relative',
  flex: '1 1 0',
  minHeight: 0,
});

const Live = styled('video', { shouldForwardProp: (prop) => prop !== 'mirrored' })<{ mirrored: boolean }>(({ mirrored }) => ({
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  objectFit: 'contain',
  transform: mirrored ? 'scaleX(-1)' : 'none',
}));

const Opening = styled('p')({
  position: 'absolute',
  inset: 0,
  display: 'grid',
  placeItems: 'center',
  margin: 0,
  fontSize: 17,
  fontWeight: 700,
});

const Controls = styled('div')({
  flexShrink: 0,
  display: 'grid',
  gridTemplateColumns: '1fr auto 1fr',
  alignItems: 'center',
  justifyItems: 'center',
  padding: '16px 24px calc(20px + env(safe-area-inset-bottom, 0px))',
});

const RoundButton = styled('button')({
  display: 'grid',
  placeItems: 'center',
  width: 54,
  height: 54,
  padding: 0,
  border: 'none',
  borderRadius: '50%',
  background: 'rgba(255, 255, 255, 0.16)',
  color: '#fff',
  cursor: 'pointer',
  '&:focus-visible': { outline: '3px solid #fff', outlineOffset: 2 },
});

const Shutter = styled('button')({
  width: 76,
  height: 76,
  padding: 4,
  border: '5px solid #fff',
  borderRadius: '50%',
  background: 'var(--palette-accent, #ec5e9c)',
  backgroundClip: 'content-box',
  boxSizing: 'border-box',
  cursor: 'pointer',
  transition: 'transform 0.12s ease',
  '&:active': { transform: 'scale(0.92)' },
  '&:disabled': { opacity: 0.4, cursor: 'default' },
  '&:focus-visible': { outline: '3px solid #fff', outlineOffset: 4 },
  '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
});

const showsRealPicture = (video: HTMLVideoElement) => video.videoWidth > SMALLEST_REAL_PICTURE;

const release = (stream: MediaStream | null) => stream?.getTracks().forEach((track) => track.stop());

export default function PageCamera({ title, hint, onShot, onClose, onUnavailable }: PageCameraProps) {
  const t = useTranslations(texts);
  const videoRef = useRef<HTMLVideoElement>(null);
  const unavailableRef = useRef(onUnavailable);
  unavailableRef.current = onUnavailable;
  const [facing, setFacing] = useState<Facing>('environment');
  const [ready, setReady] = useState(false);
  const [shooting, setShooting] = useState(false);
  const [canFlip, setCanFlip] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let closed = false;
    let opening = false;
    let noPictureTimer = 0;

    const open = async () => {
      if (opening) return;
      opening = true;
      setReady(false);
      try {
        const opened = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1440 } },
          audio: false,
        });
        const video = videoRef.current;
        if (closed || !video) {
          release(opened);
          return;
        }
        stream = opened;
        video.srcObject = opened;
        window.clearTimeout(noPictureTimer);
        noPictureTimer = window.setTimeout(() => {
          if (!closed && document.visibilityState === 'visible' && !showsRealPicture(video)) unavailableRef.current();
        }, NO_PICTURE_AFTER_MS);
        await video.play().catch(() => undefined);
        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        if (!closed) setCanFlip(devices.filter((device) => device.kind === 'videoinput').length > 1);
      } catch {
        if (!closed) unavailableRef.current();
      } finally {
        opening = false;
      }
    };

    const reopenAfterBreak = () => {
      if (document.visibilityState !== 'visible') return;
      if (stream?.getVideoTracks().some((track) => track.readyState === 'live')) {
        void videoRef.current?.play().catch(() => undefined);
        return;
      }
      void open();
    };

    void open();
    document.addEventListener('visibilitychange', reopenAfterBreak);
    return () => {
      closed = true;
      window.clearTimeout(noPictureTimer);
      document.removeEventListener('visibilitychange', reopenAfterBreak);
      release(stream);
    };
  }, [facing]);

  const shoot = async () => {
    const video = videoRef.current;
    if (!video || shooting) return;
    setShooting(true);
    video.pause();
    try {
      onShot(await photoFromVideo(video));
    } catch {
      unavailableRef.current();
    }
  };

  return (
    <Stage role="dialog" aria-modal="true" aria-label={t.camera}>
      <Pose>
        <b>{title}</b>
        {hint && <span>{hint}</span>}
      </Pose>
      <View>
        <Live
          ref={videoRef}
          mirrored={facing === 'user'}
          autoPlay
          muted
          playsInline
          onPlaying={(e) => setReady(showsRealPicture(e.currentTarget))}
          onResize={(e) => setReady(showsRealPicture(e.currentTarget))}
        />
        {!ready && <Opening role="status">{t.opening}</Opening>}
      </View>
      <Controls>
        <RoundButton type="button" aria-label={t.close} onClick={onClose}><CloseIcon /></RoundButton>
        <Shutter type="button" aria-label={t.shoot} disabled={!ready || shooting} onClick={() => void shoot()} />
        {canFlip
          ? <RoundButton type="button" aria-label={t.flip} disabled={shooting} onClick={() => setFacing((now) => (now === 'user' ? 'environment' : 'user'))}><FlipCameraIcon /></RoundButton>
          : <span aria-hidden />}
      </Controls>
    </Stage>
  );
}

import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { styled } from '@mui/material/styles';
import { useTranslations } from '../context/LanguageContext';
import { texts } from './ImagePositionPicker.i18n';
import {
  MAX_IMAGE_ZOOM,
  formatImagePosition,
  imageCropStyle,
  moveRegion,
  parseImagePosition,
  visibleRegion,
} from './imagePosition';

const STAGE_MAX = 260;
const PREVIEW_SIZE = 120;
const KEY_STEP = 0.04;
const KEY_MOVES: Record<string, [number, number]> = {
  ArrowLeft: [-KEY_STEP, 0],
  ArrowRight: [KEY_STEP, 0],
  ArrowUp: [0, -KEY_STEP],
  ArrowDown: [0, KEY_STEP],
};

const Wrap = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
});

const Hint = styled('p')({
  margin: 0,
  fontSize: 13,
  color: '#666',
  lineHeight: 1.4,
});

const Row = styled('div')({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'flex-start',
  gap: 20,
});

const Editor = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
});

const Stage = styled('div')({
  position: 'relative',
  width: 'fit-content',
  lineHeight: 0,
  borderRadius: 8,
  overflow: 'hidden',
  border: '1px solid #e0e0e0',
  background: '#f5f5f7',
  cursor: 'grab',
  touchAction: 'none',
  userSelect: 'none',
  '&:active': { cursor: 'grabbing' },
  '&:focus-visible': { outline: '2px solid #6c5ce7', outlineOffset: 2 },
});

const StageImage = styled('img')({
  display: 'block',
  maxWidth: STAGE_MAX,
  maxHeight: STAGE_MAX,
  pointerEvents: 'none',
});

const VisibleFrame = styled('div')({
  position: 'absolute',
  boxSizing: 'border-box',
  boxShadow: '0 0 0 9999px rgba(20, 16, 40, 0.55)',
  border: '2px solid #fff',
  borderRadius: 6,
  pointerEvents: 'none',
});

const ZoomRow = styled('label')({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  fontSize: 13,
  color: '#444',
  '& input': { flex: 1, minWidth: 0, accentColor: '#6c5ce7', cursor: 'pointer' },
});

const Preview = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 6,
});

const PreviewFrame = styled('div')({
  width: PREVIEW_SIZE,
  borderRadius: 16,
  border: '1px solid #e0e0e0',
  overflow: 'hidden',
});

const PreviewImage = styled('img')({
  width: '100%',
  height: '100%',
  objectFit: 'cover',
  display: 'block',
});

const PreviewLabel = styled('span')({
  fontSize: 12,
  color: '#777',
});

interface Props {
  src: string;
  value?: string;
  onChange: (value: string) => void;
  frameAspect?: number;
}

export default function ImagePositionPicker({ src, value, onChange, frameAspect = 1 }: Props) {
  const t = useTranslations(texts);
  const [natural, setNatural] = useState<{ src: string; width: number; height: number } | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const grab = useRef<{ x: number; y: number } | null>(null);

  if (!src || failedSrc === src) return null;

  const crop = parseImagePosition(value);
  const region =
    natural?.src === src ? visibleRegion(natural.width, natural.height, frameAspect, value) : null;

  const pointIn = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
  };

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!region) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = pointIn(event);
    const inside =
      point.x >= region.left && point.x <= region.left + region.width &&
      point.y >= region.top && point.y <= region.top + region.height;
    grab.current = inside
      ? { x: point.x - region.left, y: point.y - region.top }
      : { x: region.width / 2, y: region.height / 2 };
    if (!inside) onChange(moveRegion(value, region, point.x - region.width / 2, point.y - region.height / 2));
  };

  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (!region || !grab.current) return;
    const point = pointIn(event);
    onChange(moveRegion(value, region, point.x - grab.current.x, point.y - grab.current.y));
  };

  const endDrag = () => { grab.current = null; };

  const nudge = (event: KeyboardEvent<HTMLDivElement>) => {
    const move = KEY_MOVES[event.key];
    if (!move || !region) return;
    event.preventDefault();
    onChange(moveRegion(value, region, region.left + move[0], region.top + move[1]));
  };

  return (
    <Wrap>
      <Hint>{t.hint}</Hint>
      <Row>
        <Editor>
          <Stage
            role="group"
            tabIndex={0}
            aria-label={t.frame}
            onPointerDown={startDrag}
            onPointerMove={drag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onKeyDown={nudge}
          >
            <StageImage
              src={src}
              alt=""
              draggable={false}
              onLoad={(e) =>
                setNatural({ src, width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })
              }
              onError={() => setFailedSrc(src)}
            />
            {region && (
              <VisibleFrame
                style={{
                  left: `${region.left * 100}%`,
                  top: `${region.top * 100}%`,
                  width: `${region.width * 100}%`,
                  height: `${region.height * 100}%`,
                }}
              />
            )}
          </Stage>
          <ZoomRow>
            {t.zoom}
            <input
              type="range"
              min={1}
              max={MAX_IMAGE_ZOOM}
              step={0.05}
              value={crop.zoom}
              onChange={(e) => onChange(formatImagePosition({ ...crop, zoom: Number(e.target.value) }))}
            />
          </ZoomRow>
        </Editor>
        <Preview>
          <PreviewFrame style={{ height: PREVIEW_SIZE / frameAspect }}>
            <PreviewImage src={src} alt="" style={imageCropStyle(value)} />
          </PreviewFrame>
          <PreviewLabel>{t.preview}</PreviewLabel>
        </Preview>
      </Row>
    </Wrap>
  );
}

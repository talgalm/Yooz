import type { CSSProperties } from 'react';
import { styled } from '@mui/material/styles';
import GameBackdrop from '../../../components/games/GameBackdrop';
import { GAME_DESIGN_DEFAULTS, defaultPreviewBackdrop, resolveGameDesign, type GameDesign } from '../../../utils/gameDesign';
import { playSceneOf, RAYS_PLAY_SCENE } from '../../../utils/sceneRays';
import { useRayBackdrop } from '../../../hooks/useRayBackdrop';

const D = GAME_DESIGN_DEFAULTS;

const PhoneFrame = styled('div')({
  position: 'relative',
  width: 200,
  height: 340,
  borderRadius: 22,
  overflow: 'hidden',
  border: '6px solid #222',
  boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
  flexShrink: 0,
  fontFamily: "'Rubik', sans-serif",
});

const PhoneContent = styled('div')({
  position: 'relative',
  zIndex: 1,
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '20px 12px 18px',
  boxSizing: 'border-box',
  textAlign: 'center',
});

const PreviewTitle = styled('div')({
  fontFamily: "'Rubik', sans-serif",
  fontSize: 24,
  lineHeight: 1.15,
  color: `var(--game-text, ${D.textColor})`,
  WebkitTextStroke: `2px var(--game-title-stroke, ${D.titleStroke})`,
  paintOrder: 'stroke fill',
  wordBreak: 'break-word',
});

const PreviewBadge = styled('div')({
  minWidth: 28,
  height: 28,
  borderRadius: 14,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  margin: '0 auto 8px',
  color: '#fff',
  fontWeight: 700,
  fontSize: 14,
  background: `var(--game-accent-fill, ${D.accentFill})`,
  border: `2px solid var(--game-accent-border, ${D.accentBorder})`,
});

const PreviewCard = styled('div')({
  width: '100%',
  boxSizing: 'border-box',
  padding: '14px 12px',
  borderRadius: 16,
  background: D.cardBackground,
  color: `var(--game-card-ink, ${D.cardColor})`,
  border: `2px solid var(--game-card-ink, ${D.cardColor})`,
  boxShadow: 'var(--game-card-shadow, 0 10px 32px rgba(74, 20, 120, 0.38), 0 4px 12px rgba(45, 10, 80, 0.22))',
  fontSize: 14,
  fontWeight: 700,
  lineHeight: 1.3,
});

const PreviewPrompt = styled('div')({
  marginTop: 10,
  fontSize: 14,
  fontWeight: 700,
  color: `var(--game-text, ${D.textColor})`,
  textShadow: '0 2px 8px var(--game-text-shadow, rgba(0,0,0,0.35))',
});

const PreviewMiddle = styled('div')({ width: '100%' });

interface GameDesignPreviewProps {
  design: GameDesign;
  gameType?: string;
  title: string;
  card: string;
  prompt: string;
}

export default function GameDesignPreview({ design, gameType, title, card, prompt }: GameDesignPreviewProps) {
  const { backdrop: flatBackdrop, cssVars } = resolveGameDesign(design);
  const scene = playSceneOf(gameType);
  const rayColor = design.background?.kind === 'color' && scene ? design.background.color : null;
  const backdrop = useRayBackdrop(scene ?? RAYS_PLAY_SCENE, rayColor) ?? flatBackdrop;
  return (
    <PhoneFrame style={cssVars as CSSProperties}>
      <GameBackdrop contained background={backdrop ?? defaultPreviewBackdrop(gameType)} />
      <PhoneContent>
        <PreviewTitle dir="auto">{title}</PreviewTitle>
        <PreviewMiddle>
          <PreviewBadge>7</PreviewBadge>
          <PreviewCard dir="auto">{card}</PreviewCard>
          <PreviewPrompt dir="auto">{prompt}</PreviewPrompt>
        </PreviewMiddle>
        <span />
      </PhoneContent>
    </PhoneFrame>
  );
}

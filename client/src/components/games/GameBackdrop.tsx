import { styled } from '@mui/material/styles';

const BackdropLayer = styled('div', {
  shouldForwardProp: (prop) => prop !== '$contained',
})<{ $contained?: boolean }>(({ $contained }) => ({
  position: $contained ? 'absolute' : 'fixed',
  inset: 0,
  zIndex: 0,
  pointerEvents: 'none',
}));

interface GameBackdropProps {
  background: string;
  contained?: boolean;
}

export default function GameBackdrop({ background, contained }: GameBackdropProps) {
  return <BackdropLayer aria-hidden $contained={contained} style={{ background }} />;
}

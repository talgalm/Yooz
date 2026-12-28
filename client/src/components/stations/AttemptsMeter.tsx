import { styled } from '@mui/material/styles';
import { READABLE_ON_ANY_BACKDROP } from '../../utils/themeInk';

const Meter = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 6,
  maxWidth: 340,
  padding: '8px 18px',
  borderRadius: 16,
  fontSize: 16,
  fontWeight: 700,
  lineHeight: 1.35,
  textAlign: 'center',
  whiteSpace: 'pre-wrap',
  flexShrink: 0,
  ...READABLE_ON_ANY_BACKDROP,
});

const Dots = styled('div')({
  display: 'flex',
  gap: 7,
});

const Dot = styled('div')<{ used: string }>(({ used }) => ({
  width: 11,
  height: 11,
  borderRadius: '50%',
  background: used === 'true' ? '#ff6b5b' : '#fff',
  transition: 'background 0.2s',
}));

interface AttemptsMeterProps {
  total: number;
  used: number;
  label: string;
}

export default function AttemptsMeter({ total, used, label }: AttemptsMeterProps) {
  return (
    <Meter>
      {total > 0 && (
        <Dots aria-hidden="true">
          {Array.from({ length: total }, (_, i) => <Dot key={i} used={String(i < used)} />)}
        </Dots>
      )}
      <span>{label}</span>
    </Meter>
  );
}

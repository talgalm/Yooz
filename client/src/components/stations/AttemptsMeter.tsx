import { styled } from '@mui/material/styles';
import { READABLE_ON_ANY_BACKDROP } from '../../utils/themeInk';

const WRONG_ANSWER_RED = '#b3261e';

const Meter = styled('div')<{ alerting: string }>(({ alerting }) => ({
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
  ...(alerting === 'true' && { background: WRONG_ANSWER_RED }),
  transition: 'background 0.2s',
}));

const Dots = styled('div')({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'center',
  gap: 7,
});

const Dot = styled('div')<{ used: string }>(({ used }) => ({
  width: 12,
  height: 12,
  boxSizing: 'border-box',
  borderRadius: '50%',
  border: '2px solid #fff',
  background: used === 'true' ? 'transparent' : '#fff',
  opacity: used === 'true' ? 0.6 : 1,
  transition: 'background 0.2s, opacity 0.2s',
}));

interface AttemptsMeterProps {
  total: number;
  used: number;
  label: string;
  alert?: string;
}

export default function AttemptsMeter({ total, used, label, alert }: AttemptsMeterProps) {
  return (
    <Meter role="status" alerting={String(Boolean(alert))}>
      {total > 0 && (
        <Dots aria-hidden="true">
          {Array.from({ length: total }, (_, i) => <Dot key={i} used={String(i < used)} />)}
        </Dots>
      )}
      <span>{alert ?? label}</span>
    </Meter>
  );
}

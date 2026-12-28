import { styled } from '@mui/material/styles';

export const LoginInput = styled('input')({
  width: '100%',
  padding: '16px 20px',
  fontSize: 16,
  border: 'none',
  borderRadius: 12,
  outline: 'none',
  boxSizing: 'border-box',
  background: '#fff',
  textAlign: 'start',
  fontFamily: 'inherit',
  '&::placeholder': {
    color: '#aaa',
  },
});

export const LoginButton = styled('button')({
  width: '100%',
  padding: 16,
  fontSize: 18,
  fontWeight: 700,
  color: 'var(--palette-accent-ink, #fff)',
  background: 'var(--palette-accent, rgba(255,255,255,0.25))',
  border: '2px solid var(--palette-accent-edge, rgba(255,255,255,0.4))',
  borderRadius: 12,
  cursor: 'pointer',
  transition: 'background 0.2s, transform 0.1s',
  fontFamily: 'inherit',
  textAlign: 'center',
  '&:active': {
    transform: 'scale(0.98)',
  },
  '&:disabled': {
    opacity: 0.5,
    cursor: 'not-allowed',
  },
});

export const LoginErrorText = styled('p')({
  color: '#ffcdd2',
  fontSize: 14,
  margin: 0,
  textAlign: 'center',
});

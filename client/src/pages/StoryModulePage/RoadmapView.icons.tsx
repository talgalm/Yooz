import { styled } from '@mui/material/styles';

const StatusIcon = styled('svg')`
  position: absolute;
  bottom: -9px;
  width: 25px;
  height: 25px;
  padding: 3px;
  box-sizing: border-box;
  border: 1.5px solid var(--edge);
  border-radius: 50%;
  background: var(--face);
  box-shadow: 0 2px 4px #120700;
  color: #ffe4ad;
  pointer-events: none;
`;

export function CaseStatus({ completed }: { completed: boolean }) {
  return (
    <StatusIcon viewBox="0 0 24 24" aria-hidden="true">
      {completed
        ? <path d="m5 12 5 5 9-10" fill="none" stroke="currentColor" strokeWidth="3" />
        : <path fill="currentColor" fillRule="evenodd" d="M6 10V8a6 6 0 0 1 12 0v2h2v11H4V10zm3 0h6V8a3 3 0 0 0-6 0z" />}
    </StatusIcon>
  );
}

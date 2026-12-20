import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  participantPlayPath,
  rememberActivityCode,
  rememberLeftActivity,
  resolveParticipantActivityCode,
} from '../utils/participantActivity';

export function useParticipantExit() {
  const navigate = useNavigate();
  const { logout, participant } = useAuth();

  return useCallback((code?: string | null) => {
    const resolved = code?.trim() || participant?.activityCode || resolveParticipantActivityCode();
    if (resolved) rememberActivityCode(resolved);
    rememberLeftActivity(resolved);
    navigate(participantPlayPath(resolved), { replace: true });
    logout();
  }, [navigate, logout, participant?.activityCode]);
}

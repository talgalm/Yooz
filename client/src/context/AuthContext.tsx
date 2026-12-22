import { createContext, useContext, useState, ReactNode } from 'react';
import { apiFetchWithRetry } from '../utils/api';
import { flushOfflineQueue } from '../utils/offlineQueue';
import { forgetLeftActivity, newParticipantSessionId, rememberActivityCode, rememberParticipantActivity } from '../utils/participantActivity';
import { deleteCollageDatabases } from '../components/stations/collageSplitStorage';
import { forgetAllStorySessions } from '../utils/storySession';
import { decodeJwtPayload, isStaleDailyResetToken } from '../utils/jwt';
import { belongsToAnotherWorker, workerHeader } from '../utils/workerSession';
import { staffPreviewHeader } from '../utils/adminApi';

type ConnectionType = 'single' | 'group';

interface Participant {
  name: string;
  activityCode: string;
  connectionType: ConnectionType;
  email?: string;
  phoneNumber?: string;
  group?: string;
  age?: number;
}

interface LoginData {
  activityCode: string;
  participantName?: string;
  email?: string;
  phoneNumber?: string;
  group?: string;
  groupToken?: string;
  age?: number;
}

interface AuthContextType {
  token: string | null;
  participant: Participant | null;
  isAuthenticated: boolean;
  login: (data: LoginData) => Promise<void>;
  establishSession: (token: string, activityCode?: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

function decodeToken(token: string): Participant | null {
  try {
    const payload = decodeJwtPayload<{ participantName?: string; activityCode?: string; connectionType?: string; email?: string; phoneNumber?: string; group?: string; age?: number }>(token);
    if (!payload.activityCode) return null;
    return {
      name: payload.participantName || '',
      activityCode: payload.activityCode,
      connectionType: payload.connectionType === 'group' ? 'group' : 'single',
      email: payload.email,
      phoneNumber: payload.phoneNumber,
      group: payload.group,
      age: payload.age,
    };
  } catch {
    return null;
  }
}

const TOKEN_COOKIE_MAX_AGE = 7 * 24 * 3600;

function readTokenCookie(): string | null {
  const match = document.cookie.match(/(?:^|; )yooz_token=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function writeTokenCookie(token: string | null): void {
  document.cookie = token
    ? `yooz_token=${encodeURIComponent(token)}; max-age=${TOKEN_COOKIE_MAX_AGE}; path=/; SameSite=Lax`
    : 'yooz_token=; max-age=0; path=/; SameSite=Lax';
}

function readStoredToken(): string | null {
  const local = localStorage.getItem('yooz_token');
  const stored = local ?? readTokenCookie();
  if (!stored) return null;
  if (isStaleDailyResetToken(stored) || belongsToAnotherWorker(stored)) {
    localStorage.removeItem('yooz_token');
    writeTokenCookie(null);
    return null;
  }
  if (!local) localStorage.setItem('yooz_token', stored);
  return stored;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    const saved = readStoredToken();
    if (saved) {
      const decoded = decodeToken(saved);
      if (decoded) {
        rememberActivityCode(decoded.activityCode);
        return saved;
      }
      localStorage.removeItem('yooz_token');
      writeTokenCookie(null);
    }
    return null;
  });
  const [participant, setParticipant] = useState<Participant | null>(() => {
    const saved = readStoredToken();
    if (saved) return decodeToken(saved);
    return null;
  });

  const persistSession = (newToken: string, activityCode?: string) => {
    const decoded = decodeToken(newToken);
    if (!decoded) return;
    forgetAllStorySessions();
    forgetLeftActivity();
    newParticipantSessionId();
    deleteCollageDatabases();
    localStorage.setItem('yooz_token', newToken);
    writeTokenCookie(newToken);
    rememberActivityCode(activityCode || decoded.activityCode);
    setToken(newToken);
    setParticipant(decoded);
  };

  const login = async (data: LoginData) => {
    const res = await apiFetchWithRetry<{ token: string; participant: Participant }>('/api/auth/login', {
      method: 'POST',
      headers: { ...workerHeader(), ...staffPreviewHeader() },
      body: JSON.stringify(data),
    });
    const newUserId =
      res.participant?.email?.trim().toLowerCase()
      || data.email?.trim().toLowerCase()
      || data.phoneNumber?.trim()
      || data.participantName?.trim().toLowerCase()
      || '';
    const prevUserId = localStorage.getItem('yooz_last_user_id') || '';
    if (prevUserId && newUserId && prevUserId !== newUserId) {
      for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
        const key = sessionStorage.key(i);
        if (
          key?.startsWith('yooz_session_') ||
          key?.startsWith('yooz_game_progress_') ||
          key?.startsWith('puzzle_progress_') ||
          key?.startsWith('yooz_avatar_chat_') ||
          key?.startsWith('yooz_entering_text_')
        ) {
          sessionStorage.removeItem(key);
        }
      }
      for (let i = localStorage.length - 1; i >= 0; i -= 1) {
        const key = localStorage.key(i);
        if (
          key?.startsWith('yooz_start_') ||
          key?.startsWith('yooz_session_')
        ) {
          localStorage.removeItem(key);
        }
      }
    }
    if (newUserId) localStorage.setItem('yooz_last_user_id', newUserId);
    persistSession(res.token, data.activityCode);
    void flushOfflineQueue();
  };

  const establishSession = (newToken: string, activityCode?: string) => {
    persistSession(newToken, activityCode);
    void flushOfflineQueue();
  };

  const logout = () => {
    rememberParticipantActivity(participant?.activityCode);
    localStorage.removeItem('yooz_token');
    writeTokenCookie(null);
    for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
      const key = sessionStorage.key(i);
      if (
        key?.startsWith('yooz_session_') ||
        key?.startsWith('yooz_game_progress_') ||
        key?.startsWith('puzzle_progress_') ||
        key?.startsWith('yooz_avatar_chat_') ||
        key?.startsWith('yooz_entering_text_')
      ) {
        sessionStorage.removeItem(key);
      }
    }
    setToken(null);
    setParticipant(null);
  };

  return (
    <AuthContext.Provider value={{ token, participant, isAuthenticated: !!token, login, establishSession, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

import { useEffect, useRef, useState } from 'react';
import {
  type PreparedSpeech,
  type SpeechHandle,
  fetchWithNetworkRetry,
  prepareRecording,
  prepareSpeech,
  preloadVideoUrl,
  primeSpeech,
  speechText,
} from './speech';
import type { AnswerMode, ReadyAnswer } from '../../../utils/readyAnswers';

export interface ChatMessage {
  id: number;
  role: 'user' | 'character';
  text: string;
}

export interface AvatarSettings {
  characterName?: string;
  characterImageUrl?: string;
  characterImagePosition?: string;
  detectiveRiddle?: string;
  instructions?: string;
  optionalAnswers?: string[];
  forbiddenPhrases?: string[];
  voiceType?: 'man' | 'woman';
  videos?: Array<{ url: string; matchingWords: string[] }>;
  descriptionAsPopup?: boolean;
  gameStyle?: string;
  answerMode?: AnswerMode;
  readyAnswers?: ReadyAnswer[];
}

export interface AvatarChat {
  messages: ChatMessage[];
  waiting: boolean;
  activeVideoUrl: string | null;
  speakingMessageId: number | null;
  speakingText: string | null;
  ask: (question: string) => void;
  stopSpeaking: () => void;
}

function pickVideoForAnswer(
  answer: string,
  videos: Array<{ url: string; matchingWords?: string[] }>
): string | undefined {
  const valid = videos.filter((v) => v.url?.trim());
  if (valid.length === 0) return undefined;
  const haystack = answer.toLowerCase();
  const match = valid.find((v) =>
    (v.matchingWords || [])
      .map((w) => w.trim().toLowerCase())
      .filter(Boolean)
      .some((w) => haystack.includes(w))
  );
  if (match) return match.url.trim();
  return valid[Math.floor(Math.random() * valid.length)].url.trim();
}

async function askAvatar(
  message: string,
  settings: AvatarSettings,
  history: { role: 'user' | 'character'; text: string }[],
  noAnswer: string
): Promise<string> {
  try {
    const res = await fetchWithNetworkRetry('/api/avatar-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, settings, history }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { response?: string };
    return data.response?.trim() || noAnswer;
  } catch {
    return noAnswer;
  }
}

interface Reply {
  text: string;
  audioUrl?: string;
}

function readyAnswerTo(asked: string, { readyAnswers = [] }: AvatarSettings, noAnswer: string): Reply {
  const ready = readyAnswers.find(({ question, answer }) => question === asked && answer);
  return ready ? { text: ready.answer, audioUrl: ready.audioUrl } : { text: noAnswer };
}

export function useAvatarChat(settings: AvatarSettings, noAnswer: string, sessionStorageKey?: string): AvatarChat {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [waiting, setWaiting] = useState(false);
  const [activeVideoUrl, setActiveVideoUrl] = useState<string | null>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<number | null>(null);
  const [speakingText, setSpeakingText] = useState<string | null>(null);
  const nextIdRef = useRef(1);
  const speechHandleRef = useRef<SpeechHandle | null>(null);
  const speakingMessageIdRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  const stopSpeaking = () => {
    speakingMessageIdRef.current = null;
    speechHandleRef.current?.stop();
    speechHandleRef.current = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setActiveVideoUrl(null);
    setSpeakingMessageId(null);
    setSpeakingText(null);
  };

  useEffect(() => {
    if (typeof window === 'undefined' || !sessionStorageKey) return;
    try {
      const raw = window.sessionStorage.getItem(sessionStorageKey);
      if (!raw) {
        setMessages([]);
        nextIdRef.current = 1;
        return;
      }
      const parsed = JSON.parse(raw) as ChatMessage[];
      if (!Array.isArray(parsed)) return;
      const sanitized = parsed.filter(
        (item): item is ChatMessage =>
          typeof item?.id === 'number' &&
          (item?.role === 'user' || item?.role === 'character') &&
          typeof item?.text === 'string'
      );
      setMessages(sanitized);
      nextIdRef.current = sanitized.reduce((maxId, item) => Math.max(maxId, item.id), 0) + 1;
    } catch {
      setMessages([]);
      nextIdRef.current = 1;
    }
  }, [sessionStorageKey]);

  useEffect(() => {
    if (typeof window === 'undefined' || !sessionStorageKey) return;
    try {
      window.sessionStorage.setItem(sessionStorageKey, JSON.stringify(messages));
    } catch {
    }
  }, [messages, sessionStorageKey]);

  useEffect(() => {
    return () => {
      speechHandleRef.current?.stop();
      speechHandleRef.current = null;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speak = async (replyId: number, { text: replyText, audioUrl }: Reply) => {
    speechHandleRef.current?.stop();
    speechHandleRef.current = null;

    speakingMessageIdRef.current = replyId;
    setSpeakingMessageId(replyId);
    setSpeakingText(replyText);

    const videoUrl = pickVideoForAnswer(replyText, settings.videos || []);

    const spoken = speechText(replyText);
    const voiceType = settings.voiceType || 'man';

    let speech: PreparedSpeech;
    try {
      const [s] = await Promise.all([
        audioUrl ? prepareRecording(audioUrl, spoken, voiceType) : prepareSpeech(spoken, voiceType),
        videoUrl ? preloadVideoUrl(videoUrl) : Promise.resolve(),
      ]);
      speech = s;
    } catch {
      return;
    }

    if (!isMountedRef.current || speakingMessageIdRef.current !== replyId) {
      speech.stop();
      return;
    }

    if (videoUrl) setActiveVideoUrl(videoUrl);
    speechHandleRef.current = speech;
    speech.play(() => {
      if (speechHandleRef.current === speech) speechHandleRef.current = null;
      if (!isMountedRef.current) return;
      setActiveVideoUrl(null);
      setSpeakingMessageId(null);
      setSpeakingText(null);
    });
  };

  const ask = async (question: string) => {
    primeSpeech();
    const history = messages.map((m) => ({ role: m.role, text: m.text }));
    const asked: ChatMessage = { id: nextIdRef.current++, role: 'user', text: question };
    setMessages((prev) => [...prev, asked]);
    setWaiting(true);

    const reply: Reply = settings.answerMode === 'ready'
      ? readyAnswerTo(question, settings, noAnswer)
      : { text: await askAvatar(question, settings, history, noAnswer) };
    if (!isMountedRef.current) return;
    const replyId = nextIdRef.current++;
    setMessages((prev) => [...prev, { id: replyId, role: 'character', text: reply.text }]);
    setWaiting(false);
    await speak(replyId, reply);
  };

  return {
    messages,
    waiting,
    activeVideoUrl,
    speakingMessageId,
    speakingText,
    ask: (question) => { void ask(question); },
    stopSpeaking,
  };
}

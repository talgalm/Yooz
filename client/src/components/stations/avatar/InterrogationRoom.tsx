import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslations } from '../../../context/LanguageContext';
import { useStageTopInset } from '../../../context/stageTopInsetContext';
import { imageCropStyle } from '../../imagePosition';
import { CloseIcon, InfoIcon, PersonSilhouette, SendIcon, StopReadingIcon } from './InterrogationRoom.icons';
import { texts } from './InterrogationRoom.i18n';
import QuestionMenu from './QuestionMenu';
import type { AvatarChat, AvatarSettings, ChatMessage } from './useAvatarChat';
import { questionsToPick } from '../../../utils/readyAnswers';
import {
  Answer,
  AskBar,
  AskButton,
  AskInput,
  BriefFoot,
  BriefText,
  Glass,
  NamePlate,
  PaperButton,
  RecordingBadge,
  Room,
  RoomBrief,
  RoomTitle,
  RoundButton,
  Scene,
  Sheet,
  SheetBody,
  SheetHead,
  StartHint,
  SteelFrame,
  Talk,
  TalkHead,
  TalkLine,
  Veil,
  VoiceBars,
  WaitingDots,
  WholeTalkButton,
  WindowActions,
  WindowArea,
} from './interrogationRoomStyled';

const HEADER_GAP = 10;
const BARE_TOP = 24;

function RoomSheet({ title, topInset, onClose, children, footer }: {
  title: string;
  topInset: number;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const t = useTranslations(texts);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { closeRef.current?.focus({ preventScroll: true }); }, []);
  return (
    <Veil style={{ paddingTop: topInset }} onClick={onClose} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <Sheet role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <SheetHead>
          <span>{title}</span>
          <RoundButton ref={closeRef} type="button" aria-label={t.close} onClick={onClose}><CloseIcon /></RoundButton>
        </SheetHead>
        {children}
        {footer && <BriefFoot>{footer}</BriefFoot>}
      </Sheet>
    </Veil>
  );
}

interface InterrogationRoomProps {
  title: string;
  description?: string;
  settings: AvatarSettings;
  chat: AvatarChat;
  onContinue: () => void;
  continueLabel: string;
}

export default function InterrogationRoom({ title, description, settings, chat, onContinue, continueLabel }: InterrogationRoomProps) {
  const t = useTranslations(texts);
  const inset = useStageTopInset();
  const top = inset ? inset + HEADER_GAP : BARE_TOP;
  const briefInSheet = !!settings.descriptionAsPopup && !!description;
  const [question, setQuestion] = useState('');
  const [briefOpen, setBriefOpen] = useState(briefInSheet);
  const [talkOpen, setTalkOpen] = useState(false);
  const wholeTalkRef = useRef<HTMLDivElement>(null);

  const { messages, waiting } = chat;
  const name = settings.characterName?.trim() ?? '';
  const questions = messages.filter((m) => m.role === 'user');
  const lastQuestion: ChatMessage | undefined = questions[questions.length - 1];
  const lastMessage: ChatMessage | undefined = messages[messages.length - 1];
  const lastAnswer = lastMessage?.role === 'character' ? lastMessage : undefined;
  const speaking = chat.speakingMessageId !== null;
  const picksQuestions = settings.answerMode === 'ready';

  useEffect(() => {
    if (talkOpen) wholeTalkRef.current?.scrollTo({ top: wholeTalkRef.current.scrollHeight });
  }, [talkOpen, messages.length]);

  const pick = (ready: string) => {
    chat.stopSpeaking();
    chat.ask(ready);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const text = question.trim();
    if (!text || waiting) return;
    chat.stopSpeaking();
    setQuestion('');
    chat.ask(text);
  };

  return (
    <Room>
      <Scene style={{ paddingTop: top }}>
        <RoomTitle>{title}</RoomTitle>
        {description && !briefInSheet && <RoomBrief>{description}</RoomBrief>}

        <WindowArea>
          <SteelFrame>
            <Glass>
              {chat.activeVideoUrl ? (
                <video key={chat.activeVideoUrl} src={chat.activeVideoUrl} autoPlay loop muted playsInline />
              ) : settings.characterImageUrl ? (
                <img src={settings.characterImageUrl} alt={name} style={imageCropStyle(settings.characterImagePosition)} />
              ) : (
                <PersonSilhouette />
              )}
            </Glass>
            <RecordingBadge><i />{t.recording}</RecordingBadge>
            <WindowActions>
              {briefInSheet && (
                <RoundButton type="button" aria-label={t.showBrief} title={t.showBrief} onClick={() => setBriefOpen(true)}>
                  <InfoIcon />
                </RoundButton>
              )}
              {speaking && (
                <RoundButton type="button" aria-label={t.stopReading} title={t.stopReading} onClick={chat.stopSpeaking}>
                  <StopReadingIcon />
                </RoundButton>
              )}
            </WindowActions>
            {(name || speaking) && (
              <NamePlate>
                {speaking && <VoiceBars aria-hidden><b /><b /><b /><b /></VoiceBars>}
                {name && <span>{name}</span>}
              </NamePlate>
            )}
          </SteelFrame>
        </WindowArea>

        <Talk aria-live="polite">
          {lastQuestion ? (
            <>
              <TalkHead>
                <span>{t.youAsked(lastQuestion.text)}</span>
                <WholeTalkButton type="button" onClick={() => setTalkOpen(true)}>{t.wholeTalk(questions.length)}</WholeTalkButton>
              </TalkHead>
              {lastAnswer && <Answer key={lastAnswer.id}>{lastAnswer.text}</Answer>}
              {waiting && <WaitingDots role="status" aria-label={t.waiting}><i /><i /><i /></WaitingDots>}
            </>
          ) : (
            <StartHint>{picksQuestions ? t.pick : t.start}</StartHint>
          )}
        </Talk>

        {picksQuestions ? (
          <QuestionMenu look="room" questions={questionsToPick({ ...settings })} asked={questions.map((m) => m.text)} onAsk={pick} />
        ) : (
          <AskBar onSubmit={submit}>
            <AskInput
              value={question}
              placeholder={name ? t.askCharacter(name) : t.askAnyone}
              aria-label={name ? t.askCharacter(name) : t.askAnyone}
              enterKeyHint="send"
              onChange={(e) => setQuestion(e.target.value)}
            />
            <AskButton type="submit" aria-label={t.send} disabled={!question.trim() || waiting}><SendIcon /></AskButton>
          </AskBar>
        )}
        <PaperButton type="button" onClick={onContinue} disabled={!lastQuestion}>{continueLabel}</PaperButton>
      </Scene>

      {talkOpen && (
        <RoomSheet title={t.wholeTalkTitle} topInset={top} onClose={() => setTalkOpen(false)}>
          <SheetBody ref={wholeTalkRef}>
            {messages.map((m) => (
              <TalkLine key={m.id} $character={m.role === 'character'}>
                <strong>{m.role === 'user' ? t.you : name || t.character}</strong>
                {m.text}
              </TalkLine>
            ))}
          </SheetBody>
        </RoomSheet>
      )}

      {briefInSheet && briefOpen && (
        <RoomSheet
          title={title}
          topInset={top}
          onClose={() => setBriefOpen(false)}
          footer={<PaperButton type="button" onClick={() => setBriefOpen(false)}>{t.closeBrief}</PaperButton>}
        >
          <SheetBody><BriefText>{description}</BriefText></SheetBody>
        </RoomSheet>
      )}
    </Room>
  );
}

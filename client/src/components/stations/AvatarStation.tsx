import { useState, useRef, useEffect } from 'react';
import StationDescriptionPopup from './StationDescriptionPopup';
import type { StationItemData } from '../../pages/StoryModulePage/types';
import { imageCropStyle } from '../imagePosition';
import { useTranslations } from '../../context/LanguageContext';
import { texts } from './AvatarStation.i18n';
import { useAvatarChat, type AvatarChat, type AvatarSettings } from './avatar/useAvatarChat';
import { isCellLook } from './avatar/cellLook';
import InterrogationRoom from './avatar/InterrogationRoom';
import QuestionMenu from './avatar/QuestionMenu';
import { questionsToPick } from '../../utils/readyAnswers';
import {
  Container,
  InputWrap,
  PopupBackdrop,
  PopupPanel,
  PopupTitleBar,
  PopupCloseButton,
  ScrollArea,
  MessageBubble,
  CharacterMessageRow,
  SpeakButton,
  StationTitle,
  StationHeader,
  StationDescriptionText,
  CharacterWindow,
  CharacterImage,
  CharacterImageFrame,
  CharacterVideo,
  SpeakingBubble,
  SpeakingCaption,
  CharacterNameBadge,
  InfoButton,
  HistoryButton,
  HistoryCountBadge,
  ChatBar,
  ChatIconButton,
  ChatInput,
  FixedContinue,
} from './avatar/styled';
import { themedTitleInk } from '../../utils/themeInk';

interface AvatarStationProps {
  station: StationItemData;
  onContinue: () => void;
  continueLabel: string;
  textColor?: string;
  sessionStorageKey?: string;
}

export default function AvatarStation(props: AvatarStationProps) {
  const { station, onContinue, continueLabel, sessionStorageKey } = props;
  const t = useTranslations(texts);
  const settings = (station.settings || {}) as AvatarSettings;
  const chat = useAvatarChat(settings, t.noAnswer, sessionStorageKey);

  if (isCellLook(station.settings)) {
    return (
      <InterrogationRoom
        title={station.name}
        description={station.description}
        settings={settings}
        chat={chat}
        onContinue={onContinue}
        continueLabel={continueLabel}
      />
    );
  }
  return <CharacterChat {...props} settings={settings} chat={chat} />;
}

interface CharacterChatProps extends AvatarStationProps {
  settings: AvatarSettings;
  chat: AvatarChat;
}

function CharacterChat({ station, onContinue, continueLabel, textColor, settings, chat }: CharacterChatProps) {
  const t = useTranslations(texts);
  const { messages, activeVideoUrl, speakingMessageId, speakingText, stopSpeaking } = chat;
  const picksQuestions = settings.answerMode === 'ready';
  const lastMessage = messages[messages.length - 1];
  const lastAnswer = picksQuestions && lastMessage?.role === 'character' ? lastMessage.text : null;
  const spoken = speakingText ?? lastAnswer;
  const Speech = picksQuestions ? SpeakingCaption : SpeakingBubble;
  const descriptionAsPopup = !!settings.descriptionAsPopup && !!station.description;
  const [message, setMessage] = useState('');
  const [popupOpen, setPopupOpen] = useState(false);
  const [descriptionPopupOpen, setDescriptionPopupOpen] = useState(descriptionAsPopup);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages.length === 0 || !popupOpen) return;
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages.length, popupOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = message.trim();
    if (!text) return;
    setMessage('');
    setPopupOpen(false);
    chat.ask(text);
  };

  const placeholder = t.askPlaceholder(settings.characterName || '');
  const asked = messages.filter((m) => m.role === 'user').map((m) => m.text);

  const chatInput = (
    <ChatBar onSubmit={handleSubmit}>
      <ChatInput
        placeholder={placeholder}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
      />
      <ChatIconButton type="submit" aria-label="send" disabled={!message.trim()}>
        <span>{t.send}</span>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="22" y1="2" x2="11" y2="13" />
          <polygon points="22 2 15 22 11 13 2 9 22 2" />
        </svg>
      </ChatIconButton>
    </ChatBar>
  );

  const showPopup = popupOpen && messages.length > 0;

  return (
    <Container>
      <StationHeader>
        <StationTitle style={themedTitleInk(textColor)}>{station.name}</StationTitle>
        {station.description && !descriptionAsPopup && (
          <StationDescriptionText style={themedTitleInk(textColor)}>{station.description}</StationDescriptionText>
        )}
      </StationHeader>

      <CharacterWindow>
        {activeVideoUrl ? (
          <CharacterVideo
            key={activeVideoUrl}
            src={activeVideoUrl}
            autoPlay
            loop
            muted
            playsInline
          />
        ) : settings.characterImageUrl ? (
          <CharacterImageFrame>
            <CharacterImage
              src={settings.characterImageUrl}
              alt={settings.characterName || ''}
              style={imageCropStyle(settings.characterImagePosition)}
            />
          </CharacterImageFrame>
        ) : null}
        {settings.characterName && <CharacterNameBadge>{settings.characterName}</CharacterNameBadge>}
        {descriptionAsPopup && (
          <InfoButton type="button" aria-label="show description" onClick={() => setDescriptionPopupOpen(true)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
          </InfoButton>
        )}
        {messages.length > 0 && (
          <HistoryButton type="button" aria-label="open chat history" onClick={() => setPopupOpen(true)}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <HistoryCountBadge>{messages.length}</HistoryCountBadge>
          </HistoryButton>
        )}
        {spoken && <Speech>{spoken}</Speech>}
      </CharacterWindow>

      <InputWrap>
        {picksQuestions
          ? <QuestionMenu look="classic" questions={questionsToPick(station.settings)} asked={asked} onAsk={chat.ask} />
          : chatInput}
      </InputWrap>

      {showPopup && (
        <>
          <PopupBackdrop onClick={() => setPopupOpen(false)} />
          <PopupPanel>
            <PopupTitleBar>
              <span>{settings.characterName || t.conversation}</span>
              <PopupCloseButton type="button" aria-label="close" onClick={() => setPopupOpen(false)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </PopupCloseButton>
            </PopupTitleBar>
            <ScrollArea ref={scrollRef}>
              {messages.map((m) =>
                m.role === 'character' ? (
                  <CharacterMessageRow key={m.id}>
                    <MessageBubble role={m.role}>{m.text}</MessageBubble>
                    {speakingMessageId === m.id && (
                      <SpeakButton type="button" aria-label="mute" onClick={stopSpeaking}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                          <line x1="23" y1="9" x2="17" y2="15" />
                          <line x1="17" y1="9" x2="23" y2="15" />
                        </svg>
                      </SpeakButton>
                    )}
                  </CharacterMessageRow>
                ) : (
                  <MessageBubble key={m.id} role={m.role}>{m.text}</MessageBubble>
                ),
              )}
            </ScrollArea>
            {!picksQuestions && chatInput}
          </PopupPanel>
        </>
      )}

      <FixedContinue onClick={onContinue} disabled={asked.length === 0}>{continueLabel}</FixedContinue>

      {descriptionAsPopup && descriptionPopupOpen && station.description && (
        <StationDescriptionPopup
          title={station.name}
          description={station.description}
          onDismiss={() => setDescriptionPopupOpen(false)}
        />
      )}
    </Container>
  );
}

import { useEffect, useRef, useState } from 'react';
import type { WorkerProcess, WorkerStage } from './learningAreaApi';
import type { texts } from './WorkerHome.i18n';
import { CheckIcon, ChevronIcon, ClockIcon } from './WorkerHome.icons';
import { dayLabel, hoursUntil, initials, timeLabel } from './workerFormat';
import { AccountMenu, AccountWrap, Avatar, AvatarButton, Body, ErrorLine, Facts, GhostLink, Hero, HeroTop, Hi, Kicker, OrgLine, PieceButton, PieceLink, Pill, PlainHeader, StateCard, Step, Title, Track, Wait } from './WorkerHome.styled';

type Texts = typeof texts.he;

export type OpenProcess = WorkerProcess & { stage: Exclude<WorkerStage, 'passed'> };

export interface LanguageSwitch {
  code: string;
  label: string;
  onSwitch: () => void;
}

export function isOpenProcess(process: WorkerProcess | null): process is OpenProcess {
  return process !== null && process.stage !== 'passed';
}
type StepState = 'done' | 'now' | 'next';

interface HeroProps {
  name: string;
  organization: string | null;
  current: OpenProcess;
  basePath: string;
  locale: string;
  now: Date;
  t: Texts;
  starting: boolean;
  startError: string | null;
  onStart: () => void;
  onSignOut?: () => void;
  languageSwitch?: LanguageSwitch;
}

interface StepView {
  state: StepState;
  label: string;
  note: string;
}

function steps(p: WorkerProcess, t: Texts, locale: string): StepView[] {
  const lessonNote = p.lesson?.read ? t.lessonRead : t.lessonSent;
  const opens = p.retest.opensAt ? dayLabel(p.retest.opensAt, locale, 'short') : '';
  const testLabel = p.kind === 'refresh' ? t.stepRefresh : t.stepTest;
  const lessonLabel = (p.round ?? 1) > 1 ? t.stepNewLesson : t.stepLesson;
  const lesson: Record<string, StepView> = {
    preparing: { state: 'now', label: lessonLabel, note: t.onTheWay },
    lesson: p.lesson?.read ? { state: 'done', label: lessonLabel, note: t.lessonRead } : { state: 'now', label: lessonLabel, note: t.now },
  };
  if (p.stage === 'retest' && p.lesson && !p.lesson.read) {
    return [
      { state: 'done', label: testLabel, note: `${p.firstScore}%` },
      { state: 'now', label: lessonLabel, note: t.now },
      { state: 'next', label: t.stepRetest, note: t.afterReading },
    ];
  }
  const retest: Record<string, StepView> = {
    retest: { state: 'now', label: t.stepRetest, note: t.now },
    checking: { state: 'now', label: t.stepRetest, note: t.beingChecked },
  };
  return [
    { state: 'done', label: testLabel, note: `${p.firstScore}%` },
    lesson[p.stage] ?? { state: 'done', label: lessonLabel, note: lessonNote },
    retest[p.stage] ?? { state: 'next', label: t.stepRetest, note: opens },
  ];
}

function StepTrack({ items }: { items: StepView[] }) {
  return (
    <Track>
      {items.map((step, index) => (
        <Step key={step.label} state={step.state}>
          <i>{step.state === 'done' ? <CheckIcon size={18} weight={3} /> : index + 1}</i>
          <b>{step.label}</b>
          <small className="num">{step.note}</small>
        </Step>
      ))}
    </Track>
  );
}

function Deadline({ dueAt, locale, now, t }: { dueAt: string; locale: string; now: Date; t: Texts }) {
  return (
    <Facts className="num">
      <span className="when"><ClockIcon size={17} />{t.until(dayLabel(dueAt, locale, 'long'), timeLabel(dueAt, locale))}</span>
      <Pill>{t.left(hoursUntil(dueAt, now))}</Pill>
    </Facts>
  );
}

export function Greeting({ name, organization, t, onSignOut, languageSwitch }: { name: string; organization: string | null; t: Texts; onSignOut?: () => void; languageSwitch?: LanguageSwitch }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return (
    <HeroTop>
      <div>
        <Hi>{t.hi(name)}</Hi>
        {organization && <OrgLine>{organization}</OrgLine>}
      </div>
      {onSignOut ? (
        <AccountWrap ref={wrapRef}>
          <AvatarButton ref={buttonRef} type="button" aria-label={t.accountMenu} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            <span className="initials">{initials(name)}</span>
            <ChevronIcon flip={false} />
          </AvatarButton>
          {open && (
            <AccountMenu role="menu">
              {languageSwitch && (
                <button type="button" role="menuitem" lang={languageSwitch.code} onClick={() => { setOpen(false); languageSwitch.onSwitch(); }}>{languageSwitch.label}</button>
              )}
              <button type="button" role="menuitem" onClick={onSignOut}>{t.signOut}</button>
            </AccountMenu>
          )}
        </AccountWrap>
      ) : (
        <Avatar aria-hidden>{initials(name)}</Avatar>
      )}
    </HeroTop>
  );
}

export default function HomeHero({ name, organization, current, basePath, locale, now, t, starting, startError, onStart, onSignOut, languageSwitch }: HeroProps) {
  const greeting = <Greeting name={name} organization={organization} t={t} onSignOut={onSignOut} languageSwitch={languageSwitch} />;

  if (current.stage === 'not_passed') {
    return (
      <>
        <PlainHeader>{greeting}</PlainHeader>
        <StateCard tone="alert">
          <span className="k" dir="auto">{current.testName}</span>
          <h2>{t.notPassedTitle}</h2>
          <p>{t.notPassedBody}</p>
          {current.contactEmail && <GhostLink href={`mailto:${current.contactEmail}`}>{t.contactManager}</GhostLink>}
        </StateCard>
      </>
    );
  }

  const { retest } = current;
  const kicker = (current.round ?? 1) > 1 ? `${current.testName} · ${t.roundKicker(current.round ?? 1)}` : current.testName;

  if (current.quizOnly) {
    return (
      <Hero tone="accent">
        {greeting}
        <Kicker dir="auto">{current.testName}</Kicker>
        <Title>{current.stage === 'preparing' ? t.refreshPreparing : current.stage === 'checking' ? t.checkingTitle : t.refreshTitle}</Title>
        {current.stage === 'preparing' && <Wait><ClockIcon size={18} />{t.nothingNow}</Wait>}
        {current.stage === 'retest' && (
          <>
            <Body className="num">{t.refreshBody(retest.questionCount)}</Body>
            <PieceButton tone="accent" type="button" disabled={starting} onClick={onStart}>
              {starting ? t.starting : t.startRefresh}
              {!starting && <small className="num">{t.questions(retest.questionCount)}</small>}
            </PieceButton>
            {startError && <ErrorLine role="alert">{startError}</ErrorLine>}
            {retest.dueAt && <Deadline dueAt={retest.dueAt} locale={locale} now={now} t={t} />}
          </>
        )}
        {current.stage === 'checking' && <Wait><ClockIcon size={18} />{t.checkingWait}</Wait>}
      </Hero>
    );
  }

  const title = {
    preparing: t.preparingTitle,
    lesson: current.lesson?.read ? t.oneStep : t.twoSteps,
    retest: current.lesson && !current.lesson.read ? t.lessonFirst : t.oneStep,
    checking: t.checkingTitle,
  }[current.stage];

  return (
    <Hero tone="accent">
      {greeting}
      <Kicker dir="auto">{kicker}</Kicker>
      <Title>{title}</Title>
      <StepTrack items={steps(current, t, locale)} />
      {current.stage === 'preparing' && (
        <>
          <Body>{t.preparingBody(current.channel)}</Body>
          <Wait><ClockIcon size={18} />{t.nothingNow}</Wait>
        </>
      )}
      {current.stage === 'lesson' && current.lesson && (
        <>
          <PieceLink tone="accent" to={`${basePath}/lesson/${current.id}`}>
            {current.lesson.read ? t.readAgain : t.readLesson}
            {!current.lesson.read && <small className="num">{t.minutes(current.lesson.minutes)}</small>}
          </PieceLink>
          {retest.opensAt && (
            <Facts className="num">
              <span className="when"><ClockIcon size={17} />{t.stepRetest}: {t.opensOn(dayLabel(retest.opensAt, locale, 'long'), timeLabel(retest.opensAt, locale))}</span>
              <Pill>{t.questions(retest.questionCount)}</Pill>
            </Facts>
          )}
        </>
      )}
      {current.stage === 'retest' && current.lesson && !current.lesson.read && (
        <>
          <PieceLink tone="accent" to={`${basePath}/lesson/${current.id}`}>
            {t.readLesson}
            <small className="num">{t.minutes(current.lesson.minutes)}</small>
          </PieceLink>
          {retest.dueAt && <Deadline dueAt={retest.dueAt} locale={locale} now={now} t={t} />}
        </>
      )}
      {current.stage === 'retest' && (!current.lesson || current.lesson.read) && (
        <>
          <PieceButton tone="accent" type="button" disabled={starting} onClick={onStart}>
            {starting ? t.starting : t.startRetest}
            {!starting && <small className="num">{t.questions(retest.questionCount)}</small>}
          </PieceButton>
          {startError && <ErrorLine role="alert">{startError}</ErrorLine>}
          {retest.dueAt && <Deadline dueAt={retest.dueAt} locale={locale} now={now} t={t} />}
        </>
      )}
      {current.stage === 'checking' && <Wait><ClockIcon size={18} />{t.checkingWait}</Wait>}
    </Hero>
  );
}

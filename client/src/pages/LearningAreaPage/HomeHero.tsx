import { useState } from 'react';
import type { WorkerProcess, WorkerWeekly } from './learningAreaApi';
import type { texts } from './WorkerHome.i18n';
import { CheckIcon, ClockIcon } from './WorkerHome.icons';
import { dayLabel, hoursUntil, initials, timeLabel } from './workerFormat';
import { AccountMenu, Avatar, AvatarButton, Body, ErrorLine, Facts, GhostLink, Hero, HeroTop, Hi, Kicker, OrgLine, PieceButton, PieceLink, Pill, PlainHeader, StateCard, Step, Title, Track, Wait } from './WorkerHome.styled';

type Texts = typeof texts.he;
type StepState = 'done' | 'now' | 'next';

interface HeroProps {
  name: string;
  organization: string | null;
  current: WorkerProcess | null;
  waiting: WorkerWeekly | null;
  weeklyOpen: boolean;
  fresh: boolean;
  basePath: string;
  locale: string;
  now: Date;
  t: Texts;
  starting: boolean;
  startError: string | null;
  onStart: () => void;
  onStartWeekly: (id: string) => void;
  onSignOut?: () => void;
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

function Greeting({ name, organization, t, onSignOut }: { name: string; organization: string | null; t: Texts; onSignOut?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <HeroTop>
      <div>
        <Hi>{t.hi(name)}</Hi>
        {organization && <OrgLine>{organization}</OrgLine>}
      </div>
      {onSignOut ? (
        <>
          <AvatarButton type="button" aria-label={t.accountMenu} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{initials(name)}</AvatarButton>
          {open && (
            <AccountMenu role="menu">
              <button type="button" role="menuitem" onClick={onSignOut}>{t.signOut}</button>
            </AccountMenu>
          )}
        </>
      ) : (
        <Avatar aria-hidden>{initials(name)}</Avatar>
      )}
    </HeroTop>
  );
}

export default function HomeHero({ name, organization, current, waiting, weeklyOpen, fresh, basePath, locale, now, t, starting, startError, onStart, onStartWeekly, onSignOut }: HeroProps) {
  const greeting = <Greeting name={name} organization={organization} t={t} onSignOut={onSignOut} />;

  if (!current && waiting) {
    return (
      <Hero tone="accent">
        {greeting}
        <Kicker dir="auto">{waiting.name}</Kicker>
        <Title>{t.weeklyTitle}</Title>
        <Body>{t.weeklyBody(dayLabel(waiting.publishedAt, locale, 'long'))}</Body>
        <PieceButton tone="accent" type="button" disabled={starting} onClick={() => onStartWeekly(waiting.id)} style={{ marginTop: 20 }}>
          {starting ? t.starting : t.startWeekly}
        </PieceButton>
        {startError && <ErrorLine role="alert">{startError}</ErrorLine>}
      </Hero>
    );
  }

  if (!current) {
    return (
      <Hero tone="accent">
        {greeting}
        <Kicker>{t.calmKicker}</Kicker>
        <Title>{fresh ? t.readyTitle : t.calmTitle}</Title>
        <Body>{fresh ? t.readyBody : t.calmBody}</Body>
        <Wait><CheckIcon size={18} weight={2.5} />{t.noOpenTasks}</Wait>
      </Hero>
    );
  }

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

  if (current.stage === 'passed') {
    return (
      <Hero tone="mint">
        {greeting}
        <Kicker dir="auto">{current.testName}</Kicker>
        <Title className="num">{t.passedTitle(current.score ?? 0)}</Title>
        <Body>{weeklyOpen ? t.passedSaved : t.passedBody}</Body>
        <PieceLink tone="mint" to={`${basePath}/result/${current.id}`} style={{ marginTop: 20 }}>{t.fullResult}</PieceLink>
      </Hero>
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

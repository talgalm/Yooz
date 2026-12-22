import { useEffect, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLang, useTranslations } from '../../context/LanguageContext';
import { storeLangInScope } from '../../utils/currentLang';
import { HttpError } from '../../utils/fetchErrors';
import { languageOf } from '../../utils/languages';
import { participantStoryPath } from '../../utils/participantActivity';
import { forgetWorkerSession, markWorkerActivity } from '../../utils/workerSession';
import { accentVariables, themeFromActivity } from '../../utils/themeFromActivity';
import LangDrawer from '../../components/LangDrawer';
import { GlobeIcon } from '../../components/LangDrawer/LangDrawer.icons';
import HomeHero, { Greeting, isOpenProcess } from './HomeHero';
import { DoneSection, TopicsSection, WeeklySection } from './HomeSections';
import { type AreaSource, type WorkerHome, type WorkerLanguage } from './learningAreaApi';
import WeeklyMapCard from './WeeklyMapCard';
import { texts } from './WorkerHome.i18n';
import { LanguageButton, PlainHeader, Placeholder, Reveal, Screen } from './WorkerHome.styled';

export type HomeFailure = 'not_found' | 'expired' | 'unauthorized' | 'failed';

const CHECKING_POLL_MS = 5000;

function failureOf(err: unknown): HomeFailure {
  if (err instanceof HttpError && err.status === 404) return 'not_found';
  if (err instanceof HttpError && err.status === 410) return 'expired';
  if (err instanceof HttpError && err.status === 401) return 'unauthorized';
  return 'failed';
}

const isUnauthorized = (err: unknown) => err instanceof HttpError && err.status === 401;

export default function WorkerHomeScreen({ source, onFailure, signedIn }: { source: AreaSource; onFailure: (failure: HomeFailure) => void; signedIn?: boolean }) {
  const t = useTranslations(texts);
  const { lang, setLang } = useLang();
  const navigate = useNavigate();
  const { establishSession, logout } = useAuth();
  const [home, setHome] = useState<WorkerHome | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [weeklyStarting, setWeeklyStarting] = useState<string | null>(null);
  const [weeklyError, setWeeklyError] = useState<string | null>(null);
  const language = languageOf(lang);
  const checking = home?.current?.stage === 'checking';

  useEffect(() => {
    source.home()
      .then((data) => {
        setHome(data);
        setLang(data.language);
      })
      .catch((err) => onFailure(failureOf(err)));
  }, [source, setLang, onFailure]);

  useEffect(() => {
    if (!checking) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      source.home()
        .then(setHome)
        .catch((err) => {
          if (isUnauthorized(err)) onFailure('unauthorized');
        });
    }, CHECKING_POLL_MS);
    return () => window.clearInterval(timer);
  }, [checking, source, onFailure]);

  const enterGame = (session: { token: string; participant: { activityCode: string } }) => {
    storeLangInScope('participant', lang);
    establishSession(session.token, session.participant.activityCode);
    markWorkerActivity(session.participant.activityCode, source.basePath);
    navigate(participantStoryPath(session.participant.activityCode));
  };

  const start = async () => {
    if (!home?.current) return;
    setStarting(true);
    setStartError(null);
    try {
      enterGame(await source.startRetest(home.current.id));
    } catch (err) {
      if (isUnauthorized(err)) {
        onFailure('unauthorized');
        return;
      }
      const code = err instanceof HttpError ? err.message : '';
      setStartError(code === 'done' ? t.startDone : code === 'expired' ? t.startExpired : code === 'lesson_first' ? t.startLessonFirst : t.startFailed);
      setStarting(false);
      source.home().then(setHome).catch(() => undefined);
    }
  };

  const startWeekly = async (id: string) => {
    setWeeklyStarting(id);
    setWeeklyError(null);
    try {
      enterGame(await source.startWeekly(id));
    } catch (err) {
      if (isUnauthorized(err)) {
        onFailure('unauthorized');
        return;
      }
      const code = err instanceof HttpError ? err.message : '';
      setWeeklyError(code === 'already_done' ? t.weeklyAlreadyDone : code === 'closed' ? t.weeklyClosed : t.weeklyFailed);
      setWeeklyStarting(null);
      source.home().then(setHome).catch(() => undefined);
    }
  };

  const switchLanguage = async (next: WorkerLanguage, previous: WorkerLanguage) => {
    if (!source.setLanguage) return;
    setLang(next);
    setHome((current) => current && { ...current, language: next });
    try {
      await source.setLanguage(next);
    } catch (err) {
      if (isUnauthorized(err)) {
        onFailure('unauthorized');
        return;
      }
      setLang(previous);
      setHome((current) => current && { ...current, language: previous });
      return;
    }
    source.home().then(setHome).catch(() => undefined);
  };

  if (!home) return <Screen><Placeholder /></Screen>;

  const accent = themeFromActivity(home.current?.theme);
  const accentVars = accentVariables(accent) as CSSProperties;
  const { current } = home;
  const openProcess = isOpenProcess(current) ? current : null;
  const weekly = home.weekly ?? [];
  const open = weekly.filter((item) => !item.done && !item.missed);
  const featured = open.find((item) => item.progress) ?? open[0] ?? weekly[0] ?? null;
  const showMap = !openProcess || (featured !== null && !featured.missed);
  const moreOpen = open.filter((item) => item !== featured);
  const doneWeekly = weekly.filter((item) => (item.done || item.missed) && !(showMap && item === featured));
  const passedTests = [...(current && !openProcess ? [{ id: current.id, testName: current.testName, score: current.score ?? 0 }] : []), ...home.history];
  const signOut = signedIn
    ? () => {
      logout();
      forgetWorkerSession();
      navigate('/my/login', { replace: true });
    }
    : undefined;
  const offered = home.languages ?? [];
  const languageControl = source.setLanguage && offered.some((code) => code !== home.language) ? (
    <LangDrawer
      only={offered}
      onChoose={(code) => {
        const next = offered.find((each) => each === code);
        return next ? switchLanguage(next, home.language) : Promise.resolve();
      }}
      renderTrigger={(openSheet) => (
        <LanguageButton type="button" onClick={openSheet} aria-label={t.language} aria-haspopup="menu">
          <GlobeIcon size={20} />
          <span lang={language.code}>{language.short}</span>
        </LanguageButton>
      )}
    />
  ) : undefined;
  const rtl = language.dir === 'rtl';

  return (
    <Screen style={accentVars} dir={language.dir}>
      <Reveal>
        {openProcess ? (
          <HomeHero
            name={home.name}
            organization={home.organization}
            current={openProcess}
            basePath={source.basePath}
            locale={language.locale}
            now={new Date()}
            t={t}
            starting={starting}
            startError={startError}
            onStart={start}
            onSignOut={signOut}
            languageControl={languageControl}
          />
        ) : (
          <PlainHeader><Greeting name={home.name} organization={home.organization} t={t} onSignOut={signOut} languageControl={languageControl} /></PlainHeader>
        )}
        {openProcess && openProcess.topics.length > 0 && <TopicsSection current={openProcess} t={t} />}
        {showMap && (
          <WeeklyMapCard
            weekly={featured}
            companyMap={home.companyMap}
            next={home.nextWeekly ?? null}
            locale={language.locale}
            t={t}
            starting={featured !== null && weeklyStarting === featured.id}
            error={weeklyError}
            onStart={(id) => void startWeekly(id)}
          />
        )}
        {moreOpen.length > 0 && (
          <WeeklySection items={moreOpen} title={t.weeklyMoreOpen} locale={language.locale} rtl={rtl} t={t} starting={weeklyStarting} error={null} onStart={(id) => void startWeekly(id)} />
        )}
        {(passedTests.length > 0 || doneWeekly.length > 0) && <DoneSection tests={passedTests} weekly={doneWeekly} basePath={source.basePath} locale={language.locale} t={t} />}
      </Reveal>
    </Screen>
  );
}

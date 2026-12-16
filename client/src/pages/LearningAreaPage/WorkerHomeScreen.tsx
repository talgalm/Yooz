import { useEffect, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLang, useTranslations } from '../../context/LanguageContext';
import { HttpError } from '../../utils/fetchErrors';
import { languageOf } from '../../utils/languages';
import { participantStoryPath } from '../../utils/participantActivity';
import { forgetWorkerToken, markWorkerActivity } from '../../utils/workerSession';
import { accentVariables, themeFromActivity } from '../../utils/themeFromActivity';
import HomeHero, { Greeting, isOpenProcess } from './HomeHero';
import { DoneSection, TopicsSection, WeeklySection } from './HomeSections';
import type { AreaSource, WorkerHome } from './learningAreaApi';
import WeeklyMapCard from './WeeklyMapCard';
import { texts } from './WorkerHome.i18n';
import { PlainHeader, Placeholder, Reveal, Screen } from './WorkerHome.styled';

export type HomeFailure = 'not_found' | 'expired' | 'unauthorized' | 'failed';

function failureOf(err: unknown): HomeFailure {
  if (err instanceof HttpError && err.status === 404) return 'not_found';
  if (err instanceof HttpError && err.status === 410) return 'expired';
  if (err instanceof HttpError && err.status === 401) return 'unauthorized';
  return 'failed';
}

export default function WorkerHomeScreen({ source, onFailure, signedIn }: { source: AreaSource; onFailure: (failure: HomeFailure) => void; signedIn?: boolean }) {
  const t = useTranslations(texts);
  const { lang, setLang } = useLang();
  const navigate = useNavigate();
  const { establishSession } = useAuth();
  const [home, setHome] = useState<WorkerHome | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [weeklyStarting, setWeeklyStarting] = useState<string | null>(null);
  const [weeklyError, setWeeklyError] = useState<string | null>(null);
  const language = languageOf(lang);

  useEffect(() => {
    source.home()
      .then((data) => {
        setHome(data);
        setLang(data.language);
      })
      .catch((err) => onFailure(failureOf(err)));
  }, [source, setLang, onFailure]);

  const start = async () => {
    if (!home?.current) return;
    setStarting(true);
    setStartError(null);
    try {
      const session = await source.startRetest(home.current.id);
      establishSession(session.token, session.participant.activityCode);
      markWorkerActivity(session.participant.activityCode);
      navigate(participantStoryPath(session.participant.activityCode));
    } catch (err) {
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
      const session = await source.startWeekly(id);
      establishSession(session.token, session.participant.activityCode);
      markWorkerActivity(session.participant.activityCode);
      navigate(participantStoryPath(session.participant.activityCode));
    } catch (err) {
      setWeeklyError(err instanceof HttpError && err.message === 'already_done' ? t.weeklyAlreadyDone : t.weeklyFailed);
      setWeeklyStarting(null);
      source.home().then(setHome).catch(() => undefined);
    }
  };

  if (!home) return <Screen><Placeholder /></Screen>;

  const accent = themeFromActivity(home.current?.theme);
  const accentVars = accentVariables(accent) as CSSProperties;
  const { current } = home;
  const openProcess = isOpenProcess(current) ? current : null;
  const weekly = home.weekly ?? [];
  const open = weekly.filter((item) => !item.done);
  const featured = open.find((item) => item.progress) ?? open[0] ?? weekly[0] ?? null;
  const moreOpen = open.filter((item) => item !== featured);
  const doneWeekly = weekly.filter((item) => item.done && item !== featured);
  const passedTests = [...(current && !openProcess ? [{ id: current.id, testName: current.testName, score: current.score ?? 0 }] : []), ...home.history];
  const signOut = signedIn ? () => { forgetWorkerToken(); navigate('/my/login', { replace: true }); } : undefined;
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
          />
        ) : (
          <PlainHeader><Greeting name={home.name} organization={home.organization} t={t} onSignOut={signOut} /></PlainHeader>
        )}
        {openProcess && openProcess.topics.length > 0 && <TopicsSection current={openProcess} t={t} />}
        {(!openProcess || featured) && (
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

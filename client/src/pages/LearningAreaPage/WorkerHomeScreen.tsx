import { useEffect, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLang, useTranslations } from '../../context/LanguageContext';
import { HttpError } from '../../utils/fetchErrors';
import { languageOf } from '../../utils/languages';
import { participantStoryPath } from '../../utils/participantActivity';
import { forgetWorkerToken } from '../../utils/workerSession';
import { accentVariables, themeFromActivity } from '../../utils/themeFromActivity';
import HomeHero from './HomeHero';
import { HistorySection, HowSection, TopicsSection, WeeklySection } from './HomeSections';
import type { AreaSource, WorkerHome } from './learningAreaApi';
import { texts } from './WorkerHome.i18n';
import { Placeholder, Reveal, Screen } from './WorkerHome.styled';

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
      navigate(participantStoryPath(session.participant.activityCode));
    } catch {
      setWeeklyError(t.weeklyFailed);
      setWeeklyStarting(null);
      source.home().then(setHome).catch(() => undefined);
    }
  };

  if (!home) return <Screen><Placeholder /></Screen>;

  const accent = themeFromActivity(home.current?.theme);
  const accentVars = accentVariables(accent) as CSSProperties;
  const { current } = home;
  const weekly = home.weekly ?? [];
  const waiting = current ? null : weekly.find((item) => !item.done) ?? null;
  const listed = waiting ? weekly.filter((item) => item.id !== waiting.id) : weekly;

  return (
    <Screen style={accentVars} dir={language.dir}>
      <Reveal>
        <HomeHero
          name={home.name}
          organization={home.organization}
          current={current}
          waiting={waiting}
          weeklyOpen={weekly.some((item) => !item.done)}
          fresh={home.history.length === 0}
          basePath={source.basePath}
          locale={language.locale}
          now={new Date()}
          t={t}
          starting={waiting ? weeklyStarting !== null : starting}
          startError={waiting ? weeklyError : startError}
          onStart={start}
          onStartWeekly={(id) => void startWeekly(id)}
          onSignOut={signedIn ? () => { forgetWorkerToken(); navigate('/my/login', { replace: true }); } : undefined}
        />
        {current && current.stage !== 'passed' && current.topics.length > 0 && <TopicsSection current={current} t={t} />}
        {listed.length > 0 && (
          <WeeklySection
            items={listed}
            title={waiting ? t.weeklyEarlier : t.weeklySection}
            locale={language.locale}
            rtl={language.dir === 'rtl'}
            t={t}
            starting={weeklyStarting}
            error={waiting ? null : weeklyError}
            onStart={(id) => void startWeekly(id)}
          />
        )}
        {!current && home.history.length === 0 && weekly.length === 0 && <HowSection t={t} />}
        {home.history.length > 0 && <HistorySection items={home.history} basePath={source.basePath} locale={language.locale} rtl={language.dir === 'rtl'} t={t} />}
      </Reveal>
    </Screen>
  );
}

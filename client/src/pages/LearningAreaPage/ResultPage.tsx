import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Navigate, useLocation, useParams } from 'react-router-dom';
import { useLang, useTranslations } from '../../context/LanguageContext';
import { HttpError } from '../../utils/fetchErrors';
import { languageOf } from '../../utils/languages';
import { workerLoginPath } from '../../utils/workerSession';
import { accentVariables, themeFromActivity } from '../../utils/themeFromActivity';
import { accountSource, tokenSource, type WorkerResult } from './learningAreaApi';
import { DoneLink } from './LessonScreen.styled';
import { texts } from './ResultScreen.i18n';
import { Cert, End, Medal, Screen, Win } from './ResultScreen.styled';
import { Logo, Message, Page } from './styled';
import { AwardIcon, CheckIcon } from './WorkerHome.icons';
import { List, Section, TopicRow } from './WorkerHome.styled';
import { dayMonth } from './workerFormat';

type Failure = 'not_found' | 'unauthorized' | 'expired' | 'failed';

const COUNT_MS = 600;

function failureOf(err: unknown): Failure {
  if (err instanceof HttpError && err.status === 404) return 'not_found';
  if (err instanceof HttpError && err.status === 401) return 'unauthorized';
  if (err instanceof HttpError && err.status === 410) return 'expired';
  return 'failed';
}

function useCountUp(target: number | null): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (target === null) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(target);
      return;
    }
    let frame = 0;
    const started = performance.now();
    const step = (now: number) => {
      const done = Math.min(1, (now - started) / COUNT_MS);
      setValue(Math.round(target * (1 - (1 - done) ** 3)));
      if (done < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return value;
}

export default function ResultPage() {
  const { token, processId = '' } = useParams<{ token: string; processId: string }>();
  const source = useMemo(() => (token ? tokenSource(token) : accountSource), [token]);
  const t = useTranslations(texts);
  const { lang, setLang } = useLang();
  const [result, setResult] = useState<WorkerResult | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const shown = useCountUp(result ? result.score : null);
  const language = languageOf(lang);
  const { pathname } = useLocation();

  useEffect(() => {
    source.result(processId)
      .then((data) => {
        setResult(data);
        setLang(data.language);
      })
      .catch((err) => setFailure(failureOf(err)));
  }, [source, processId, setLang]);

  if (failure === 'unauthorized') return <Navigate to={workerLoginPath(pathname)} replace />;
  if (failure === 'expired' && token) return <Navigate to={`/learn/${token}`} replace />;

  if (!result) {
    return (
      <Page>
        <Logo src="/images/logo-purple.png" alt="YOOZ" />
        {failure && <Message>{failure === 'not_found' ? t.notFound : t.loadFailed}</Message>}
      </Page>
    );
  }

  const retest = result.kind === 'retest';

  return (
    <Screen style={accentVariables(themeFromActivity(result.theme)) as CSSProperties} dir={language.dir}>
      <Win>
        <Medal><CheckIcon size={44} weight={2.75} /></Medal>
        <h1>{t.passed}</h1>
        <p className="test"><bdi>{result.testName}</bdi>{result.kind === 'refresh' ? t.refreshSuffix : retest && ((result.round ?? 1) > 1 ? t.roundSuffix(result.round ?? 1) : t.retestSuffix)}</p>
        <div className="score">
          <b className="num" aria-label={`${result.score}%`}>{shown}%</b>
          <span className="num">{t.scoreLine(result.correct, result.total, result.passMark)}</span>
        </div>
      </Win>
      {result.topics.length > 0 && (
        <Section>
          <h2>{retest ? t.improved : t.byTopic}</h2>
          <List>
            {result.topics.map((topic) => (
              <TopicRow key={topic.topic} weak={topic.after.weak} zero={topic.after.correct === 0}>
                <span className="name"><span dir="auto">{topic.topic}</span></span>
                <span className="score num">
                  {topic.before ? t.change(topic.before.correct, topic.before.total, topic.after.correct, topic.after.total) : t.single(topic.after.correct, topic.after.total)}
                </span>
                <span className="bar"><i style={{ width: `${topic.after.total ? (topic.after.correct / topic.after.total) * 100 : 0}%` }} /></span>
              </TopicRow>
            ))}
          </List>
        </Section>
      )}
      <Section>
        <Cert>
          <span className="seal"><AwardIcon /></span>
          <div>
            <b>{t.saved}</b>
            <small className="num"><bdi>{result.testName}</bdi>{` · ${t.savedLine(dayMonth(result.date, language.locale))}`}</small>
          </div>
        </Cert>
      </Section>
      <End>
        <DoneLink to={source.basePath}>{t.back}</DoneLink>
      </End>
    </Screen>
  );
}

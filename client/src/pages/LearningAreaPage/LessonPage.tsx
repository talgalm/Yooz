import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useLang, useTranslations } from '../../context/LanguageContext';
import { HttpError } from '../../utils/fetchErrors';
import { languageOf } from '../../utils/languages';
import { workerLoginPath } from '../../utils/workerSession';
import { accentVariables, themeFromActivity } from '../../utils/themeFromActivity';
import { accountSource, tokenSource, type PersonalLesson } from './learningAreaApi';
import { texts } from './LessonScreen.i18n';
import { Article, Bar, DoneButton, Dock, Figures, IconLink, More, Points, Progress, Screen, Source, TopBar } from './LessonScreen.styled';
import { youtubeEmbedOf } from '../../utils/learning';
import { Logo, Message, Page } from './styled';
import { ChevronIcon, DocIcon } from './WorkerHome.icons';
import { dayLabel, timeLabel } from './workerFormat';

type Failure = 'not_found' | 'unauthorized' | 'expired' | 'failed';

function failureOf(err: unknown): Failure {
  if (err instanceof HttpError && err.status === 404) return 'not_found';
  if (err instanceof HttpError && err.status === 401) return 'unauthorized';
  if (err instanceof HttpError && err.status === 410) return 'expired';
  return 'failed';
}

function useReadingProgress(ready: boolean): { progress: number; reachedEnd: boolean } {
  const [progress, setProgress] = useState(0);
  const [reachedEnd, setReachedEnd] = useState(false);
  useEffect(() => {
    const update = () => {
      const room = document.documentElement.scrollHeight - window.innerHeight;
      const next = room <= 0 ? 1 : Math.min(1, Math.max(0, window.scrollY / room));
      setProgress(next);
      if (ready && next >= 0.98) setReachedEnd(true);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [ready]);
  return { progress, reachedEnd };
}

export default function LessonPage() {
  const { token, processId = '' } = useParams<{ token: string; processId: string }>();
  const source = useMemo(() => (token ? tokenSource(token) : accountSource), [token]);
  const t = useTranslations(texts);
  const { lang, setLang } = useLang();
  const [lesson, setLesson] = useState<PersonalLesson | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { progress, reachedEnd: scrolledToEnd } = useReadingProgress(lesson !== null);
  const language = languageOf(lang);
  const rtl = language.dir === 'rtl';

  useEffect(() => {
    source.lesson(processId)
      .then((data) => {
        setLesson(data);
        setLang(data.language);
      })
      .catch((err) => setFailure(failureOf(err)));
  }, [source, processId, setLang]);

  if (failure === 'unauthorized') return <Navigate to={workerLoginPath(pathname)} replace />;
  if (failure === 'expired' && token) return <Navigate to={`/learn/${token}`} replace />;

  if (!lesson) {
    return (
      <Page>
        <Logo src="/images/logo-purple.png" alt="YOOZ" />
        {failure && <Message>{failure === 'not_found' ? t.notFound : t.loadFailed}</Message>}
      </Page>
    );
  }

  const total = lesson.weakTopics.reduce((sum, topic) => sum + topic.total, 0);
  const missed = lesson.weakTopics.reduce((sum, topic) => sum + topic.total - topic.correct, 0);
  const fromDocument = lesson.sources.some((s) => s.fromDocument);
  const paragraphs = lesson.text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const { opensAt, dueAt } = lesson.retest;
  const reachedEnd = lesson.read || scrolledToEnd;
  const finish = async () => {
    if (lesson.read) {
      navigate(source.basePath);
      return;
    }
    setSaving(true);
    setSaveFailed(false);
    try {
      await source.markRead(processId);
      navigate(source.basePath);
    } catch (err) {
      if (failureOf(err) === 'unauthorized') {
        setFailure('unauthorized');
        return;
      }
      setSaveFailed(true);
      setSaving(false);
    }
  };
  const retestWaiting = lesson.stage === 'retest' && !lesson.read;
  const note = retestWaiting
    ? t.opensNow
    : lesson.stage === 'lesson' && opensAt
    ? t.opensOn(dayLabel(opensAt, language.locale, 'long'))
    : lesson.stage === 'retest' && dueAt
      ? t.openUntil(dayLabel(dueAt, language.locale, 'long'), timeLabel(dueAt, language.locale))
      : null;

  return (
    <Screen style={accentVariables(themeFromActivity(lesson.theme)) as CSSProperties} dir={language.dir}>
      <TopBar>
        <Bar>
          <IconLink to={source.basePath} aria-label={t.back}><ChevronIcon flip={rtl} /></IconLink>
          <span className="what num">{(lesson.round ?? 1) > 1 ? t.whatRound(lesson.minutes, lesson.round ?? 1) : t.what(lesson.minutes)}</span>
        </Bar>
        <Progress><i style={{ transform: `scaleX(${progress})`, transformOrigin: rtl ? 'right' : 'left' }} /></Progress>
      </TopBar>
      <Article>
        {lesson.weakTopics.length > 0 && <p className="kicker" dir="auto">{lesson.weakTopics.map((topic) => topic.topic).join(', ')}</p>}
        <h1 dir="auto">{lesson.title}</h1>
        {total > 0 && <p className="why num">{t.why(total, missed)}{fromDocument && ` ${t.fromProcedure}`}</p>}
        {lesson.keyPoints.length > 0 && (
          <Points>
            {lesson.keyPoints.map((point, index) => (
              <li key={point}>
                <span className="n num">{index + 1}</span>
                <b dir="auto">{point}</b>
              </li>
            ))}
          </Points>
        )}
        {(lesson.media ?? []).length > 0 && (
          <Figures>
            {(lesson.media ?? []).map((item) => {
              const embed = item.kind === 'video' ? youtubeEmbedOf(item.url) : null;
              return (
                <figure key={item.url}>
                  {item.kind === 'image' && <img src={item.url} alt={item.caption ?? ''} loading="lazy" />}
                  {item.kind === 'video' && embed && <div className="frame"><iframe src={embed} title={item.caption || t.video} allow="encrypted-media; picture-in-picture" allowFullScreen loading="lazy" /></div>}
                  {item.kind === 'video' && !embed && <video src={item.url} controls playsInline preload="metadata" />}
                  {item.caption && <figcaption dir="auto">{item.caption}</figcaption>}
                </figure>
              );
            })}
          </Figures>
        )}
        {paragraphs.length > 0 && (
          <More>
            <h2>{t.more}</h2>
            {paragraphs.map((p) => <p key={p} dir="auto">{p}</p>)}
          </More>
        )}
        {lesson.sources.map((s) => (
          <Source key={s.title}>
            <DocIcon />
            <span>{t.sourceLabel} <bdi>{s.fromDocument && lesson.organization ? `${s.title}, ${lesson.organization}` : s.title}</bdi></span>
          </Source>
        ))}
      </Article>
      <Dock>
        <DoneButton type="button" disabled={!reachedEnd || saving} onClick={() => void finish()}>{saving ? t.saving : t.done}</DoneButton>
        {saveFailed ? <p role="alert">{t.markFailed}</p> : !reachedEnd ? <p>{t.scrollToEnd}</p> : note && <p className="num">{note}</p>}
      </Dock>
    </Screen>
  );
}

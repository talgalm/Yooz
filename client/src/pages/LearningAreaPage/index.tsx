import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLang, useTranslations } from '../../context/LanguageContext';
import { HttpError } from '../../utils/fetchErrors';
import { languageOf } from '../../utils/languages';
import { participantStoryPath } from '../../utils/participantActivity';
import { fetchPersonalArea, startRetest, type PersonalArea, type PersonalAreaItem } from './learningAreaApi';
import { texts } from './LearningAreaPage.i18n';
import { Badge, Card, CardTitle, ErrorLine, Heading, Lead, LinkButton, Logo, Message, Meta, Page, Primary, Row, SectionTitle, Topic, Topics } from './styled';

type Texts = typeof texts.he;
type LoadState = 'loading' | 'ready' | 'not_found' | 'expired' | 'failed';

function stateFor(err: unknown): LoadState {
  if (err instanceof HttpError && err.status === 404) return 'not_found';
  if (err instanceof HttpError && err.status === 410) return 'expired';
  return 'failed';
}

export default function LearningAreaPage() {
  const { token = '' } = useParams<{ token: string }>();
  const t = useTranslations(texts);
  const { lang, setLang } = useLang();
  const navigate = useNavigate();
  const { establishSession } = useAuth();
  const [area, setArea] = useState<PersonalArea | null>(null);
  const [state, setState] = useState<LoadState>('loading');
  const [starting, setStarting] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const locale = languageOf(lang).locale;

  useEffect(() => {
    fetchPersonalArea(token)
      .then((data) => {
        setArea(data);
        setState('ready');
        setLang(data.language);
      })
      .catch((err) => setState(stateFor(err)));
  }, [token, setLang]);

  const start = async (item: PersonalAreaItem) => {
    setStarting(item.id);
    setStartError(null);
    try {
      const session = await startRetest(token, item.id);
      establishSession(session.token, session.participant.activityCode);
      navigate(participantStoryPath(session.participant.activityCode));
    } catch (err) {
      const code = err instanceof HttpError ? err.message : '';
      setStartError(code === 'done' ? t.startDone : code === 'expired' ? t.startExpired : t.startFailed);
      setStarting(null);
      fetchPersonalArea(token).then(setArea).catch(() => undefined);
    }
  };

  if (state !== 'ready' || !area) {
    const message = state === 'not_found' ? t.notFound : state === 'expired' ? t.expiredLink : state === 'failed' ? t.loadFailed : '';
    return (
      <Page>
        <Logo src="/images/logo-purple.png" alt="YOOZ" />
        {message && <Message>{message}</Message>}
      </Page>
    );
  }

  const waiting = area.items.filter((i) => i.retest.available);
  const results = area.items.filter((i) => i.retest.done || i.retest.expired);
  const formatDate = (value?: string) => (value ? new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value)) : '');

  return (
    <Page>
      <Logo src="/images/logo-purple.png" alt="YOOZ" />
      <div>
        <Heading>{t.hello(area.name)}</Heading>
        <Lead>{t.subtitle}</Lead>
      </div>

      {waiting.length > 0 && <SectionTitle>{t.waitingTitle}</SectionTitle>}
      {waiting.map((item) => (
        <Card key={item.id} highlight>
          <CardTitle>{item.testName}</CardTitle>
          {item.topics.length > 0 && <Meta>{t.waitingTopics(item.topics.join(', '))}</Meta>}
          <Meta>{t.dueBy(formatDate(item.retest.dueAt))}</Meta>
          <Primary type="button" disabled={starting !== null} onClick={() => start(item)}>
            {starting === item.id ? t.starting : t.start}
          </Primary>
        </Card>
      ))}
      {startError && <ErrorLine role="alert">{startError}</ErrorLine>}

      <SectionTitle>{t.lessonsTitle}</SectionTitle>
      {area.items.length === 0 && <Card><Meta>{t.empty}</Meta></Card>}
      {area.items.map((item) => <LessonCard key={item.id} item={item} token={token} t={t} />)}

      {results.length > 0 && <SectionTitle>{t.resultsTitle}</SectionTitle>}
      {results.map((item) => (
        <Card key={item.id}>
          <Row>
            <CardTitle>{item.testName}</CardTitle>
            {item.retest.expired ? (
              <Badge tone="grey">{t.expired}</Badge>
            ) : (
              <Badge tone={item.retest.passed ? 'green' : 'red'}>{item.retest.passed ? t.passed(item.retest.score ?? 0) : t.notPassed(item.retest.score ?? 0)}</Badge>
            )}
          </Row>
        </Card>
      ))}
    </Page>
  );
}

function LessonCard({ item, token, t }: { item: PersonalAreaItem; token: string; t: Texts }) {
  return (
    <Card>
      <Meta>{t.lessonFor(item.testName)}</Meta>
      <Row>
        <CardTitle>{item.lessonTitle}</CardTitle>
        <LinkButton to={`/learn/${token}/lesson/${item.id}`}>{t.read}</LinkButton>
      </Row>
      {item.topics.length > 0 && (
        <Topics>{item.topics.map((topic) => <Topic key={topic}>{topic}</Topic>)}</Topics>
      )}
      {item.status === 'lesson_sent' && <Meta>{t.upcoming}</Meta>}
    </Card>
  );
}

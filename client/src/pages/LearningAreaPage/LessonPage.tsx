import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useLang, useTranslations } from '../../context/LanguageContext';
import { HttpError } from '../../utils/fetchErrors';
import { fetchPersonalLesson, type PersonalLesson } from './learningAreaApi';
import { texts } from './LearningAreaPage.i18n';
import { BackLink, Card, Heading, Logo, Message, Meta, Page, Points, Prose, SectionTitle, Topic, Topics } from './styled';

export default function LessonPage() {
  const { token = '', processId = '' } = useParams<{ token: string; processId: string }>();
  const t = useTranslations(texts);
  const { setLang } = useLang();
  const [lesson, setLesson] = useState<PersonalLesson | null>(null);
  const [failure, setFailure] = useState<'not_found' | 'failed' | null>(null);

  useEffect(() => {
    fetchPersonalLesson(token, processId)
      .then((data) => {
        setLesson(data);
        setLang(data.language);
      })
      .catch((err) => setFailure(err instanceof HttpError && err.status === 404 ? 'not_found' : 'failed'));
  }, [token, processId, setLang]);

  if (!lesson) {
    return (
      <Page>
        <Logo src="/images/logo-purple.png" alt="YOOZ" />
        {failure && <Message>{failure === 'not_found' ? t.notFound : t.loadFailed}</Message>}
      </Page>
    );
  }

  const paragraphs = lesson.lesson.text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

  return (
    <Page>
      <BackLink to={`/learn/${token}`}>{t.back}</BackLink>
      <div>
        <Meta>{t.lessonFor(lesson.testName)}</Meta>
        <Heading>{lesson.lesson.title}</Heading>
      </div>
      {lesson.topics.length > 0 && <Topics>{lesson.topics.map((topic) => <Topic key={topic}>{topic}</Topic>)}</Topics>}
      <Card>
        <Prose>{paragraphs.map((p) => <p key={p}>{p}</p>)}</Prose>
      </Card>
      {lesson.lesson.keyPoints.length > 0 && (
        <>
          <SectionTitle>{t.keyPoints}</SectionTitle>
          <Card>
            <Points>{lesson.lesson.keyPoints.map((point) => <li key={point}>{point}</li>)}</Points>
          </Card>
        </>
      )}
      {lesson.lesson.sources.length > 0 && <Meta>{t.basedOn(lesson.lesson.sources.map((s) => s.title).join(', '))}</Meta>}
    </Page>
  );
}

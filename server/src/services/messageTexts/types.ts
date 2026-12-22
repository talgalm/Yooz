export type LessonOpening = 'first' | 'again' | 'refresh';

export interface ShortSms {
  named: (organization: string, url: string) => string;
  plain: (url: string) => string;
}

export interface TestSms {
  dated: (reminder: boolean, due: string, link: string) => string;
  plain: (reminder: boolean, link: string) => string;
}

export interface MessageTexts {
  dateLocale: string;
  excelNames: string[];
  list: (items: string[]) => string;
  hello: (name: string) => string;
  hey: (name: string) => string;
  helloAll: string;
  ignoreIfNotAsked: string;
  inMinutes: (minutes: number) => string;
  inHours: (hours: number) => string;
  inDays: (days: number) => string;
  rightAfterReading: string;
  takeUntil: (due: string) => string;
  names: { retest: string; refresh: string; round: string; general: string };
  quiz: { true: string; false: string; whereGoes: (label: string) => string };
  lesson: {
    subject: (testName: string, again: boolean) => string;
    opening: (kind: LessonOpening, topics: string) => string;
    quizComing: (when: string) => string;
    sms: (name: string, testName: string, link: string) => string;
    button: string;
  };
  refresh: {
    subject: (testName: string, reminder: boolean) => string;
    notYet: (topics: string) => string;
    intro: (testName: string, questionCount: number, topics: string) => string;
    sms: TestSms;
    button: string;
  };
  retest: {
    subject: (reminder: boolean) => string;
    opening: (topics: string, reminder: boolean) => string;
    lessonFirst: string;
    sms: TestSms;
    button: string;
  };
  instructions: {
    missionTitle: string;
    questions: (questionCount: number, topics: string | null) => string;
    onlyOnce: string;
    guidelinesTitle: string;
    secondsEach: (seconds: number) => string;
    passMark: (passMark: number) => string;
    button: string;
  };
  passwordReset: { subject: string; lines: string[]; sms: (link: string) => string; button: string };
  personalLink: { subject: string; why: string; sms: (name: string, link: string) => string; button: string };
  contactReport: {
    subject: (name: string) => string;
    intro: (name: string, contact: string) => string;
    test: (testName: string, fromRefresh: boolean) => string;
    scores: (first: number, retest: number | null, passMark: number) => string;
    done: (lessonOpened: boolean, retestDone: boolean, due: string | null) => string;
    rounds: (rounds: number) => string;
    weakTopics: (topics: string) => string;
    button: string;
  };
  claim: {
    subject: (code: string) => string;
    yourCode: (code: string) => string;
    enterIt: (organization: string, minutes: number) => string;
    sms: (code: string, minutes: number) => string;
  };
  weekly: {
    fewMinutes: string;
    button: string;
    newActivity: { subject: (activity: string) => string; published: (organization: string, activity: string) => string; sms: ShortSms };
    reminder: {
      subject: (activity: string, when: string) => string;
      stillWaiting: (activity: string, organization: string) => string;
      until: (when: string) => string;
      sms: ShortSms;
    };
    failed: {
      subject: (place: string) => string;
      notBuilt: (place: string, when: string) => string;
      reason: (reason: string) => string;
      reasons: Record<string, string>;
      unknownReason: string;
      tried: (attempts: number) => string;
      button: string;
    };
    missed: {
      subject: (count: number, place: string) => string;
      closed: (activity: string, place: string, when: string) => string;
      didIt: (done: number, total: number, count: number) => string;
      more: (count: number) => string;
      button: string;
    };
  };
}

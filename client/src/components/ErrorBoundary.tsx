import { Component, CSSProperties, ErrorInfo, ReactNode } from 'react';
import { styled } from '@mui/material/styles';
import { PrimaryButton, TEXT, TEXT_LIGHT, Title, PageContainer, CenteredContent } from './styled';
import { translate } from '../context/LanguageContext';
import { languageOf } from '../utils/languages';
import { activityCodeFromPathname } from '../utils/participantActivity';
import { themedVariables } from '../utils/activityPalette';
import { paletteOfActivity } from '../utils/activityTheme';
import { reloadIfOutdated } from '../utils/freshCode';
import { texts } from './ErrorBoundary.i18n';

const ErrorPage = styled(PageContainer)({
  background: 'linear-gradient(180deg, var(--palette-page-top, #fff), var(--palette-page-bottom, #fff))',
});

const ErrorTitle = styled(Title)({
  fontSize: 24,
  marginBottom: 12,
  color: `var(--palette-frame-title, ${TEXT})`,
});

const ErrorMessage = styled('p')({
  color: `var(--palette-frame-title, ${TEXT_LIGHT})`,
  fontSize: 16,
  margin: '0 0 24px',
});

const RetryButton = styled(PrimaryButton)({
  maxWidth: 200,
});

const MAX_DETAIL_LENGTH = 160;

const ErrorDetail = styled('p')({
  maxWidth: 320,
  margin: '28px 0 0',
  color: `var(--palette-frame-title, ${TEXT_LIGHT})`,
  opacity: 0.55,
  fontSize: 11,
  lineHeight: 1.4,
  direction: 'ltr',
  textAlign: 'center',
  overflowWrap: 'anywhere',
});

const reloadPage = () => window.location.reload();

function ErrorScreen({ error }: { error?: Error }) {
  const t = translate(texts, languageOf(document.documentElement.lang).code);
  const colours = themedVariables(paletteOfActivity(activityCodeFromPathname(window.location.pathname)));
  return (
    <ErrorPage style={colours as CSSProperties}>
      <CenteredContent>
        <ErrorTitle>{t.title}</ErrorTitle>
        <ErrorMessage>{t.message}</ErrorMessage>
        <RetryButton onClick={reloadPage}>{t.retry}</RetryButton>
        {error && <ErrorDetail>{String(error).slice(0, MAX_DETAIL_LENGTH)}</ErrorDetail>}
      </CenteredContent>
    </ErrorPage>
  );
}

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export default class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info.componentStack);
    void reloadIfOutdated();
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;

      return <ErrorScreen error={this.state.error} />;
    }

    return this.props.children;
  }
}

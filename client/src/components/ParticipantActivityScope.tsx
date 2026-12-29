import { ReactNode, useEffect, useLayoutEffect } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { activityCodeFromPathname, rememberActivityCode } from '../utils/participantActivity';
import { activityLanguages } from '../utils/activityLanguages';
import { themedVariables } from '../utils/activityPalette';
import { useKnownActivityPalette } from '../utils/activityTheme';
import { useScreenFit } from '../hooks/useScreenFit';
import { useLang } from '../context/LanguageContext';
import OpenInBrowserPrompt from './OpenInBrowserPrompt';

export default function ParticipantActivityScope({ children }: { children: ReactNode }) {
  const { code: paramCode } = useParams<{ code?: string }>();
  const { pathname } = useLocation();
  const { restrictToLanguages } = useLang();

  const code = paramCode?.trim() || activityCodeFromPathname(pathname) || undefined;

  const palette = useKnownActivityPalette(code);
  useScreenFit();

  useLayoutEffect(() => {
    const root = document.documentElement;
    const colours = Object.entries(themedVariables(palette));
    colours.forEach(([name, value]) => root.style.setProperty(name, value));
    return () => colours.forEach(([name]) => root.style.removeProperty(name));
  }, [palette]);

  useEffect(() => {
    if (code) rememberActivityCode(code);
  }, [code]);

  useEffect(() => {
    restrictToLanguages(activityLanguages(code));
    return () => restrictToLanguages(null);
  }, [code, pathname, restrictToLanguages]);

  return <>{children}<OpenInBrowserPrompt /></>;
}

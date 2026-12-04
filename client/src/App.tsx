import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ensureOfflineQueueListeners } from './utils/offlineQueue';
import { AdminAuthProvider, useAdminAuth } from './context/AdminAuthContext';
import { ManagerAuthProvider, useManagerAuth } from './context/ManagerAuthContext';
import { ManageAuthProvider, useManageAuth } from './context/ManageAuthContext';
import { LanguageProvider } from './context/LanguageContext';
import PlayPage from './pages/PlayPage';
import HomePage from './pages/HomePage';
import StoryModulePage from './pages/StoryModulePage';
import MissionPage from './pages/MissionPage';
import AdminLoginPage from './pages/admin/AdminLoginPage';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import AdminCreateActivityPage from './pages/admin/AdminCreateActivityPage';
import AdminViewActivityPage from './pages/admin/AdminViewActivityPage';
import AiAgentRequestRedirect from './pages/admin/AdminAiAgentTab/RequestRedirect';
import LearningAreaPage from './pages/LearningAreaPage';
import LearningLessonPage from './pages/LearningAreaPage/LessonPage';
import LearningLinkRequestPage from './pages/LearningAreaPage/LinkRequestPage';
import AccountHomePage from './pages/LearningAreaPage/AccountHomePage';
import LearningResultPage from './pages/LearningAreaPage/ResultPage';
import WorkerJoinPage from './pages/WorkerJoinPage';
import WorkerLoginPage from './pages/WorkerJoinPage/LoginPage';
import WorkerForgotPage from './pages/WorkerJoinPage/ForgotPage';
import WorkerResetPage from './pages/WorkerJoinPage/ResetPage';
import AdminGameConfigPage from './pages/admin/AdminGameConfigPage';
import AdminMissionConfigPage from './pages/admin/AdminMissionConfigPage';
import AdminStationConfigPage from './pages/admin/AdminStationConfigPage';
import AdminPortalConfigPage from './pages/admin/AdminPortalConfigPage';
import PortalPage from './pages/portal/PortalPage';
import ManagerLoginPage from './pages/manager/ManagerLoginPage';
import ControlPage from './pages/ControlPage';
import ManagerDashboardPage from './pages/manager/ManagerDashboardPage';
import OrderSurveyPresentPage from './pages/manager/OrderSurveyPresentPage';
import ManageLayout from './pages/manage/ManageLayout';
import ManagePlaceholderPage from './pages/manage/ManagePlaceholderPage';
import ManageClientsPage from './pages/manage/ManageClientsPage';
import ManageClientPage from './pages/manage/ManageClientPage';
import ManageProjectsPage from './pages/manage/ManageProjectsPage';
import ManageProjectPage from './pages/manage/ManageProjectPage';
import ManageMyWorkPage from './pages/manage/ManageMyWorkPage';
import ManageHoursPage from './pages/manage/ManageHoursPage';
import ManageTasksPage from './pages/manage/ManageTasksPage';
import ManageDashboardPage from './pages/manage/ManageDashboardPage';
import ManageCalendarPage from './pages/manage/ManageCalendarPage';
import ManageFinancePage from './pages/manage/ManageFinancePage';
import ManageReportsPage from './pages/manage/ManageReportsPage';
import ManageEmployeesPage from './pages/manage/ManageEmployeesPage';
import ManageSettingsPage from './pages/manage/ManageSettingsPage';
import { ManageTimerProvider } from './pages/manage/TimerContext';
import PrivacyPage from './pages/PrivacyPage';
import ArDemoPage from './pages/ArDemoPage';
import MarketingLayout from './pages/marketing/shared/MarketingLayout';
import { LOCALIZED_MARKETING_ROUTES } from './pages/marketing/shared/routes';
import { MARKETING_PAGES } from './pages/marketing/shared/marketingPages';
import SharedStatsPage from './pages/shared/SharedStatsPage';
import ErrorBoundary from './components/ErrorBoundary';
import { HelpChatProvider, HelpChatFab } from './components/HelpChat';
import AdminHelpChat from './components/AdminHelpChat';
import { MobileContainer } from './components/MobileContainer';
import ParticipantActivityScope from './components/ParticipantActivityScope';
import LangScopeSync from './components/LangScopeSync';
import './App.css';
import { participantPlayPath, resolveParticipantActivityCode } from './utils/participantActivity';
import { langPrefixOf, localizedPath } from './utils/currentLang';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const { code: urlCode } = useParams<{ code?: string }>();
  const { pathname } = useLocation();
  if (isAuthenticated) return <>{children}</>;
  const activityCode = resolveParticipantActivityCode({ urlCode, pathname });
  return <Navigate to={participantPlayPath(activityCode)} replace />;
}

function FallbackRedirect() {
  const { pathname } = useLocation();
  const sitePrefix = langPrefixOf(pathname);
  if (sitePrefix) return <Navigate to={localizedPath('/', sitePrefix)} replace />;
  if (
    pathname.startsWith('/admin')
    || pathname.startsWith('/manager')
    || pathname.startsWith('/manage')
    || pathname.startsWith('/portal')
    || pathname.startsWith('/stats')
    || pathname.startsWith('/business')
    || pathname.startsWith('/academy')
    || pathname.startsWith('/tourism')
    || pathname.startsWith('/about')
    || pathname === '/privacy'
  ) {
    return <Navigate to="/" replace />;
  }
  const activityCode = resolveParticipantActivityCode({ pathname });
  return <Navigate to={participantPlayPath(activityCode)} replace />;
}

function AdminProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAdminAuthenticated } = useAdminAuth();
  return isAdminAuthenticated ? (
    <>
      {children}
      <AdminHelpChat />
    </>
  ) : (
    <Navigate to="/admin/login" replace />
  );
}

function AdminPublicRoute({ children }: { children: React.ReactNode }) {
  const { isAdminAuthenticated } = useAdminAuth();
  return isAdminAuthenticated ? <Navigate to="/admin/dashboard" replace /> : <>{children}</>;
}

function ManagerProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isManagerAuthenticated } = useManagerAuth();
  return isManagerAuthenticated ? <>{children}</> : <Navigate to="/manager" replace />;
}

function ManageProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAdminAuthenticated, admin } = useAdminAuth();
  const { user, loginFromAdmin } = useManageAuth();
  const [notAnEmployee, setNotAnEmployee] = useState(false);
  const signedIn = !!user && user.email === admin?.email;

  useEffect(() => {
    if (isAdminAuthenticated && !signedIn) loginFromAdmin().catch(() => setNotAnEmployee(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdminAuthenticated, signedIn]);

  if (!isAdminAuthenticated) return <Navigate to="/admin/login" replace />;
  if (notAnEmployee) return <Navigate to="/admin/dashboard" replace />;
  return signedIn ? <>{children}</> : null;
}

function ManagerPublicRoute({ children }: { children: React.ReactNode }) {
  const { isManagerAuthenticated } = useManagerAuth();
  return isManagerAuthenticated ? <Navigate to="/manager/dashboard" replace /> : <>{children}</>;
}

export default function App() {
  ensureOfflineQueueListeners();
  return (
    <ErrorBoundary>
    <LanguageProvider>
      <AuthProvider>
        <AdminAuthProvider>
          <ManagerAuthProvider>
            <ManageAuthProvider>
            <BrowserRouter>
              <LangScopeSync />
              <Routes>
                <Route path="/admin/login" element={<AdminPublicRoute><AdminLoginPage /></AdminPublicRoute>} />
                <Route path="/admin/dashboard" element={<AdminProtectedRoute><AdminDashboardPage /></AdminProtectedRoute>} />
                <Route path="/admin/activities/new" element={<AdminProtectedRoute><AdminCreateActivityPage /></AdminProtectedRoute>} />
                <Route path="/admin/activities/:id/edit" element={<AdminProtectedRoute><AdminCreateActivityPage /></AdminProtectedRoute>} />
                <Route path="/admin/activities/:id" element={<AdminProtectedRoute><AdminViewActivityPage /></AdminProtectedRoute>} />
                <Route path="/admin/ai-agent/:id" element={<AdminProtectedRoute><AiAgentRequestRedirect /></AdminProtectedRoute>} />
                <Route path="/admin/games/new" element={<AdminProtectedRoute><AdminGameConfigPage /></AdminProtectedRoute>} />
                <Route path="/admin/games/:id" element={<AdminProtectedRoute><AdminGameConfigPage /></AdminProtectedRoute>} />
                <Route path="/admin/missions/new" element={<AdminProtectedRoute><AdminMissionConfigPage /></AdminProtectedRoute>} />
                <Route path="/admin/missions/:id" element={<AdminProtectedRoute><AdminMissionConfigPage /></AdminProtectedRoute>} />
                <Route path="/admin/stations/new" element={<AdminProtectedRoute><AdminStationConfigPage /></AdminProtectedRoute>} />
                <Route path="/admin/stations/:id" element={<AdminProtectedRoute><AdminStationConfigPage /></AdminProtectedRoute>} />
                <Route path="/admin/portals/new" element={<AdminProtectedRoute><AdminPortalConfigPage /></AdminProtectedRoute>} />
                <Route path="/admin/portals/:id" element={<AdminProtectedRoute><AdminPortalConfigPage /></AdminProtectedRoute>} />

                <Route path="/control/:id" element={<ControlPage />} />
                <Route path="/manager" element={<ManagerPublicRoute><ManagerLoginPage /></ManagerPublicRoute>} />
                <Route path="/manager/dashboard" element={<ManagerProtectedRoute><ManagerDashboardPage /></ManagerProtectedRoute>} />
                <Route path="/manager/present" element={<ManagerProtectedRoute><OrderSurveyPresentPage /></ManagerProtectedRoute>} />

                <Route
                  path="/manage"
                  element={(
                    <ManageProtectedRoute>
                      <ManageTimerProvider><ManageLayout /></ManageTimerProvider>
                    </ManageProtectedRoute>
                  )}
                >
                  <Route index element={<Navigate to="/manage/my-work" replace />} />
                  <Route path="my-work" element={<ManageMyWorkPage />} />
                  <Route path="hours" element={<ManageHoursPage />} />
                  <Route path="dashboard" element={<ManageDashboardPage />} />
                  <Route path="tasks" element={<ManageTasksPage />} />
                  <Route path="calendar" element={<ManageCalendarPage />} />
                  <Route path="finance" element={<ManageFinancePage />} />
                  <Route path="reports" element={<ManageReportsPage />} />
                  <Route path="employees" element={<ManageEmployeesPage />} />
                  <Route path="settings" element={<ManageSettingsPage />} />
                  <Route path="clients" element={<ManageClientsPage />} />
                  <Route path="clients/:id" element={<ManageClientPage />} />
                  <Route path="projects" element={<ManageProjectsPage />} />
                  <Route path="projects/:id" element={<ManageProjectPage />} />
                  <Route path=":section" element={<ManagePlaceholderPage />} />
                </Route>

                <Route path="/play/:code/join/:inviteToken" element={<ParticipantActivityScope><MobileContainer><HelpChatProvider variant="fab"><PlayPage /><HelpChatFab /></HelpChatProvider></MobileContainer></ParticipantActivityScope>} />
                <Route path="/play/:code" element={<ParticipantActivityScope><MobileContainer><HelpChatProvider variant="fab"><PlayPage /><HelpChatFab /></HelpChatProvider></MobileContainer></ParticipantActivityScope>} />
                <Route path="/home" element={<ParticipantActivityScope><MobileContainer><HelpChatProvider variant="header"><ProtectedRoute><HomePage /></ProtectedRoute></HelpChatProvider></MobileContainer></ParticipantActivityScope>} />
                <Route path="/story/:code" element={<ParticipantActivityScope><MobileContainer><HelpChatProvider variant="header" hideLogin><ProtectedRoute><StoryModulePage /></ProtectedRoute></HelpChatProvider></MobileContainer></ParticipantActivityScope>} />
                <Route path="/mission/:code" element={<ParticipantActivityScope><MobileContainer><HelpChatProvider variant="fab" hideLogin><ProtectedRoute><MissionPage /></ProtectedRoute><HelpChatFab /></HelpChatProvider></MobileContainer></ParticipantActivityScope>} />

                <Route path="/learn" element={<MobileContainer><LearningLinkRequestPage /></MobileContainer>} />
                <Route path="/learn/:token" element={<MobileContainer><LearningAreaPage /></MobileContainer>} />
                <Route path="/learn/:token/lesson/:processId" element={<MobileContainer><LearningLessonPage /></MobileContainer>} />
                <Route path="/join/:inviteToken" element={<MobileContainer><WorkerJoinPage /></MobileContainer>} />
                <Route path="/my/login" element={<MobileContainer><WorkerLoginPage /></MobileContainer>} />
                <Route path="/my/forgot" element={<MobileContainer><WorkerForgotPage /></MobileContainer>} />
                <Route path="/my/reset/:resetToken" element={<MobileContainer><WorkerResetPage /></MobileContainer>} />
                <Route path="/my" element={<MobileContainer><AccountHomePage /></MobileContainer>} />
                <Route path="/my/lesson/:processId" element={<MobileContainer><LearningLessonPage /></MobileContainer>} />
                <Route path="/learn/:token/result/:processId" element={<MobileContainer><LearningResultPage /></MobileContainer>} />
                <Route path="/my/result/:processId" element={<MobileContainer><LearningResultPage /></MobileContainer>} />

                <Route path="/portal/:code" element={<PortalPage />} />

                <Route path="/privacy" element={<PrivacyPage />} />

                <Route path="/ar-demo" element={<ArDemoPage />} />

                <Route path="/stats/:token" element={<SharedStatsPage />} />

                <Route element={<MarketingLayout />}>
                  {LOCALIZED_MARKETING_ROUTES.map(({ key, localPath }) => {
                    const Page = MARKETING_PAGES[key];
                    return <Route key={localPath} path={localPath} element={<Page />} />;
                  })}
                </Route>
                <Route path="*" element={<FallbackRedirect />} />
              </Routes>
            </BrowserRouter>
            </ManageAuthProvider>
          </ManagerAuthProvider>
        </AdminAuthProvider>
      </AuthProvider>
    </LanguageProvider>
    </ErrorBoundary>
  );
}

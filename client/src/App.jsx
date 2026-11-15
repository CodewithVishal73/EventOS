import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { SocketProvider } from './context/SocketContext';

import Layout from './components/Layout';
import OrganizerLayout from './components/OrganizerLayout';
import OfflineBanner from './components/OfflineBanner';
import UrgentBanner from './components/UrgentBanner';
import ReloadPrompt from './components/ReloadPrompt';
import ErrorBoundary from './components/ErrorBoundary';
import { features } from './config/features';

// Attendee Core Eager Pages
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import VerifyEmailPage from './pages/VerifyEmailPage';
import OrganizerLoginPage from './pages/organizer/OrganizerLoginPage';
import OrganizerSignupPage from './pages/organizer/OrganizerSignupPage';
import DashboardPage from './organizer/pages/DashboardPage';
import EventWorkspacePage from './organizer/pages/workspace/EventWorkspacePage';
import EventsPage from './pages/EventsPage';
import EventDetailPage from './pages/EventDetailPage';
import SchedulePage from './pages/SchedulePage';
import EventInfoPage from './pages/EventInfoPage';

// Attendee Lazy-loaded Pages (Code Splitting)
const MyTicketPage = lazy(() => import('./pages/MyTicketPage'));
const QRScannerPage = lazy(() => import('./pages/QRScannerPage'));
const ReportIncidentPage = lazy(() => import('./pages/ReportIncidentPage'));
const IncidentDetailPage = lazy(() => import('./pages/IncidentDetailPage'));
const EventPackPage = lazy(() => import('./pages/EventPackPage'));
const VolunteerPortalPage = lazy(() => import('./pages/VolunteerPortalPage'));
const MyReportsPage = lazy(() => import('./pages/MyReportsPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

// Lazy-load heavy map component
const EventMapPage = lazy(() => import('./pages/EventMapPage'));
const MyDayPage = lazy(() => import('./pages/attendee/MyDayPage'));
const NotificationsPage = lazy(() => import('./pages/attendee/NotificationsPage'));
const NotificationPreferencesPage = lazy(() => import('./pages/attendee/NotificationPreferencesPage'));
const PrintQrSheetPage = lazy(() => import('./pages/organizer/PrintQrSheetPage'));

// Organizer Pages
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const AcceptInvitePage = lazy(() => import('./pages/organizer/AcceptInvitePage'));
const AdminCollegesPage = lazy(() => import('./pages/organizer/AdminCollegesPage'));
const MasterAdminSettingsPage = lazy(() => import('./pages/organizer/MasterAdminSettingsPage'));
const EventWizardPage = lazy(() => import('./organizer/pages/wizard/EventWizardPage'));
const LegacyOrganizerOps = lazy(() => import('./pages/OrganizerDashboard'));

// Design Reference Harness (Gate B fidelity testing)
const RefIndex = lazy(() => import('./__design/RefIndex'));
const RefFixture = lazy(() => import('./__design/RefFixture'));

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100dvh' }}>
        <div className="spinner spinner-lg" />
      </div>
    );
  }
  if (!user) {
    const returnParam = location.pathname && location.pathname !== '/' ? `?returnTo=${encodeURIComponent(location.pathname + location.search)}` : '';
    return <Navigate to={`/login${returnParam}`} replace />;
  }
  return children;
}

function PageFallback() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '50vh', padding: '2rem' }}>
      <div className="spinner spinner-lg" />
    </div>
  );
}

function AppRoutes() {
  return (
    <>
      <UrgentBanner />
      {features.offline && <OfflineBanner />}
      {features.offline && <ReloadPrompt />}
      <ErrorBoundary>
        <Suspense fallback={<PageFallback />}>
          <Routes>
        {/* Attendee Auth */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        {/* Organizer Auth */}
        <Route path="/organizer/login" element={<OrganizerLoginPage />} />
        <Route path="/organizer/signup" element={<OrganizerSignupPage />} />
        <Route path="/organizer/forgot-password" element={<ForgotPasswordPage isOrganizer />} />
        <Route path="/organizer/reset-password" element={<ResetPasswordPage />} />
        <Route path="/organizer/accept-invite" element={<AcceptInvitePage />} />

        {/* Organizer Portal (guarded by OrganizerLayout) */}
        <Route path="/organizer" element={<OrganizerLayout />}>
          <Route index element={<Navigate to="/organizer/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route
            path="events/new"
            element={
              <Suspense fallback={<div style={{ padding: '2rem', display: 'flex', justifyContent: 'center' }}><div className="spinner spinner-lg" /></div>}>
                <EventWizardPage />
              </Suspense>
            }
          />
          <Route path="events/:id" element={<EventWorkspacePage />} />
          <Route path="events/:id/map/qr-sheet" element={<PrintQrSheetPage />} />
          <Route path="events/:id/:tab" element={<EventWorkspacePage />} />
          <Route
            path="ops"
            element={
              <Suspense fallback={<div style={{ padding: '2rem', display: 'flex', justifyContent: 'center' }}><div className="spinner spinner-lg" /></div>}>
                <LegacyOrganizerOps />
              </Suspense>
            }
          />
          <Route path="admin" element={<Navigate to="/organizer/admin/settings" replace />} />
          <Route path="admin/colleges" element={<AdminCollegesPage />} />
          <Route path="admin/settings" element={<MasterAdminSettingsPage />} />
          <Route path="admin/smtp" element={<MasterAdminSettingsPage />} />
        </Route>

        {/* Master Admin Portal (guarded by OrganizerLayout) */}
        <Route path="/admin" element={<OrganizerLayout />}>
          <Route index element={<Navigate to="/admin/settings" replace />} />
          <Route path="settings" element={<MasterAdminSettingsPage />} />
          <Route path="smtp" element={<MasterAdminSettingsPage />} />
          <Route path="colleges" element={<AdminCollegesPage />} />
        </Route>

        {/* Public & Attendee Routes */}
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="/events" element={<EventsPage />} />
          <Route path="/events/:id" element={<EventDetailPage />} />
          <Route path="/events/:id/schedule" element={<SchedulePage />} />
          <Route path="/events/:id/my-day" element={<MyDayPage />} />
          <Route
            path="/events/:id/map"
            element={
              <Suspense fallback={<div style={{ padding: '2rem', display: 'flex', justifyContent: 'center' }}><div className="spinner spinner-lg" /></div>}>
                <EventMapPage />
              </Suspense>
            }
          />
          <Route path="/events/:id/info" element={<EventInfoPage />} />
          <Route
            path="/events/:id/report"
            element={
              <ProtectedRoute>
                <ReportIncidentPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/events/:id/pack"
            element={
              <ProtectedRoute>
                <EventPackPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-tickets"
            element={
              <ProtectedRoute>
                <MyTicketPage />
              </ProtectedRoute>
            }
          />
          <Route path="/my-ticket" element={<Navigate to="/my-tickets" replace />} />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/notifications"
            element={
              <ProtectedRoute>
                <NotificationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/notifications/preferences"
            element={
              <ProtectedRoute>
                <NotificationPreferencesPage />
              </ProtectedRoute>
            }
          />
          <Route path="/scan" element={<QRScannerPage />} />
          <Route
            path="/report-incident"
            element={
              <ProtectedRoute>
                <ReportIncidentPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-reports"
            element={
              <ProtectedRoute>
                <MyReportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/volunteer"
            element={
              <ProtectedRoute>
                <VolunteerPortalPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/volunteer/:eventId"
            element={
              <ProtectedRoute>
                <VolunteerPortalPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/assignments"
            element={
              <ProtectedRoute>
                <VolunteerPortalPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/incidents/:id"
            element={
              <ProtectedRoute>
                <IncidentDetailPage />
              </ProtectedRoute>
            }
          />
        </Route>

        {/* Development & Design Reference Fixtures */}
        <Route path="/__design" element={<RefIndex />} />
        <Route path="/__design/refs/:name" element={<RefFixture />} />

        {/* Legacy route redirects */}
        <Route path="/dashboard" element={<Navigate to="/organizer/dashboard" replace />} />
        <Route path="/events/create" element={<Navigate to="/organizer/events/new" replace />} />

        {/* 404 Fallback */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      </Suspense>
      </ErrorBoundary>
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <ToastProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </ToastProvider>
      </SocketProvider>
    </AuthProvider>
  );
}

import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import AppLayout from './components/layout/AppLayout';
import GuidePage from './features/guide/GuidePage';
import GuideTopicPage from './features/guide/GuideTopicPage';
import HistoryPage from './features/history/HistoryPage';
import HomePage from './features/home/HomePage';
import LensEditorPage from './features/lenses/LensEditorPage';
import OnboardingPage from './features/onboarding/OnboardingPage';
import SettingsPage from './features/settings/SettingsPage';
import SuppliesPage from './features/supplies/SuppliesPage';
import { useApplyTheme, useSettings } from './hooks/useSettings';
import { repairSessions } from './db/actions';
import NativeBridge from './platform/NativeBridge';
import { syncReminders } from './platform/reminders';

export default function App() {
  const settings = useSettings();
  useApplyTheme(settings?.theme);

  // Once per launch: merge any overlapping wear sessions left by the old
  // widget double-tap bug, so today's total and History are right.
  useEffect(() => {
    repairSessions().catch((err) => console.warn('Could not repair sessions', err));
  }, []);

  // Rebuild reminders on launch and when wear/replacement settings change.
  useEffect(() => {
    if (settings?.onboarded) syncReminders();
  }, [settings?.onboarded, settings?.maxWearHours]);

  if (!settings) return null; // database still opening

  return (
    <BrowserRouter>
      <NativeBridge />
      {settings.onboarded ? <AppRoutes /> : <OnboardingPage />}
    </BrowserRouter>
  );
}

function AppRoutes() {
  return (
    <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<HomePage />} />
          <Route path="guide" element={<GuidePage />} />
          <Route path="guide/:topicId" element={<GuideTopicPage />} />
          <Route path="supplies" element={<SuppliesPage />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="settings/lens/:lensId" element={<LensEditorPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
    </Routes>
  );
}

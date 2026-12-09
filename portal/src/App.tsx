import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { I18nProvider } from './i18n';
import { AccountPage } from './pages/AccountPage';
import { AdminPage } from './pages/AdminPage';
import { DesktopAuthPage } from './pages/DesktopAuthPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PricingPage } from './pages/PricingPage';
import { TrialPage } from './pages/TrialPage';
import type { UiLocale } from './siteConfig';

interface AppRoutesProps {
  initialLocale?: UiLocale;
}

export function AppRoutes({ initialLocale }: AppRoutesProps = {}) {
  return (
    <I18nProvider initialLocale={initialLocale}>
      <Routes>
        <Route path="/" element={<Navigate to="/account" replace />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/trial" element={<TrialPage />} />
        <Route path="/account" element={<AccountPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/auth/desktop" element={<DesktopAuthPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </I18nProvider>
  );
}

export function App() {
  return (
    <BrowserRouter basename="/app">
      <AppRoutes />
    </BrowserRouter>
  );
}

export default App;

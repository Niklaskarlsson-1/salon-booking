import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout.tsx';
import { RequireRole } from './components/RequireRole.tsx';
import { Loading } from './components/ui.tsx';
import { BookingPage } from './pages/BookingPage.tsx';
import { ConfirmationPage } from './pages/ConfirmationPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { MyBookingsPage } from './pages/MyBookingsPage.tsx';
import { NotFoundPage } from './pages/NotFoundPage.tsx';

// Formulären och personalens sidor hämtas först när någon öppnar dem.
const LoginPage = lazy(() => import('./pages/AuthPages.tsx').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/AuthPages.tsx').then((m) => ({ default: m.RegisterPage })));
const SchedulePage = lazy(() => import('./pages/SchedulePage.tsx').then((m) => ({ default: m.SchedulePage })));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout.tsx').then((m) => ({ default: m.AdminLayout })));
const OverviewPage = lazy(() => import('./pages/admin/OverviewPage.tsx').then((m) => ({ default: m.OverviewPage })));
const ServicesAdminPage = lazy(() => import('./pages/admin/ServicesAdminPage.tsx').then((m) => ({ default: m.ServicesAdminPage })));
const StaffAdminPage = lazy(() => import('./pages/admin/StaffAdminPage.tsx').then((m) => ({ default: m.StaffAdminPage })));

export function App() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="boka" element={<BookingPage />} />
          <Route path="logga-in" element={<LoginPage />} />
          <Route path="skapa-konto" element={<RegisterPage />} />
          <Route element={<RequireRole />}>
            <Route path="bokning/:id" element={<ConfirmationPage />} />
            <Route path="mina-bokningar" element={<MyBookingsPage />} />
          </Route>
          <Route element={<RequireRole roles={['STAFF', 'ADMIN']} />}>
            <Route path="schema" element={<SchedulePage />} />
          </Route>
          <Route element={<RequireRole roles={['ADMIN']} />}>
            <Route path="admin" element={<AdminLayout />}>
              <Route index element={<OverviewPage />} />
              <Route path="schema" element={<SchedulePage />} />
              <Route path="tjanster" element={<ServicesAdminPage />} />
              <Route path="personal" element={<StaffAdminPage />} />
            </Route>
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

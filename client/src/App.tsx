import { Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout.tsx';
import { RequireRole } from './components/RequireRole.tsx';
import { AdminLayout } from './pages/admin/AdminLayout.tsx';
import { OverviewPage } from './pages/admin/OverviewPage.tsx';
import { ServicesAdminPage } from './pages/admin/ServicesAdminPage.tsx';
import { StaffAdminPage } from './pages/admin/StaffAdminPage.tsx';
import { BookingPage } from './pages/BookingPage.tsx';
import { ConfirmationPage } from './pages/ConfirmationPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { LoginPage, RegisterPage } from './pages/AuthPages.tsx';
import { MyBookingsPage } from './pages/MyBookingsPage.tsx';
import { NotFoundPage } from './pages/NotFoundPage.tsx';
import { SchedulePage } from './pages/SchedulePage.tsx';

export function App() {
  return (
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
  );
}

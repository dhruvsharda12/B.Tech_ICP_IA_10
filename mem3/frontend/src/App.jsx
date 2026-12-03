import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ToastProvider } from './contexts/ToastContext.jsx';
import { DemoProvider } from './contexts/DemoContext.jsx';
import { SidebarLayout } from './components/layout/SidebarLayout.jsx';
import { TeamManagementPage } from './pages/TeamManagementPage.jsx';
import { TeamRecruitmentPage } from './pages/TeamRecruitmentPage.jsx';
import { InvitationsPage } from './pages/InvitationsPage.jsx';
import { JoinRequestsPage } from './pages/JoinRequestsPage.jsx';
import { OrganiserDashboardPage } from './pages/OrganiserDashboardPage.jsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <DemoProvider>
          <SidebarLayout>
            <Routes>
              <Route path="/" element={<Navigate to="/teams" replace />} />
              <Route path="/teams" element={<TeamManagementPage />} />
              <Route path="/recruitment" element={<TeamRecruitmentPage />} />
              <Route path="/invitations" element={<InvitationsPage />} />
              <Route path="/join-requests" element={<JoinRequestsPage />} />
              <Route path="/organiser/dashboard" element={<OrganiserDashboardPage />} />
              <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
            </Routes>
          </SidebarLayout>
        </DemoProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

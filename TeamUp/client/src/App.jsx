import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedLayout from './layouts/ProtectedLayout.jsx';
import ChatPage from './pages/Chat/ChatPage.jsx';
import NotificationsPage from './pages/Notifications/NotificationsPage.jsx';
import LandingPage from './pages/Landing/LandingPage.jsx';
import RegisterPage from './pages/Register/RegisterPage.jsx';
import OnboardingPage from './pages/Onboarding/OnboardingPage.jsx';
import { EventsPage, EventDetailPage } from './pages/Events/EventsPage.jsx';
import SwipePage from './pages/Swipe/SwipePage.jsx';
import { TeamsPage, TeamPage, InvitationsPage, OrganiserPage, AdminPage, PublicProfilePage } from './pages/Workspace/WorkspacePages.jsx';
import LoginPage from './pages/Login/LoginPage.jsx';

export default function App({ signInPath = '/login', inviteToTeam }) {
  return <Routes>
    <Route path="/" element={<LandingPage />} />
    <Route path="/u/:username" element={<PublicProfilePage />} />
    <Route path="/register" element={<RegisterPage />} />
    <Route path="/login" element={<LoginPage />} />
    <Route path="/explore" element={<Navigate to="/events" replace />} />
    <Route element={<ProtectedLayout signInPath={signInPath} />}>
      <Route path="/onboarding" element={<OnboardingPage />} />
      <Route path="/events" element={<EventsPage />} />
      <Route path="/events/:id" element={<EventDetailPage />} />
      <Route path="/events/:id/swipe" element={<SwipePage />} />
      <Route path="/matches" element={<ChatPage inviteToTeam={inviteToTeam} />} />
      <Route path="/chat/:matchId?" element={<ChatPage inviteToTeam={inviteToTeam} />} />
      <Route path="/teams" element={<TeamsPage />} />
      <Route path="/teams/:id" element={<TeamPage />} />
      <Route path="/invitations" element={<InvitationsPage />} />
      <Route path="/org/events/:id" element={<OrganiserPage />} />
      <Route path="/admin" element={<AdminPage />} />
      <Route path="/notifications" element={<NotificationsPage />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}

import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedLayout from './layouts/ProtectedLayout.jsx';
import ChatPage from './pages/Chat/ChatPage.jsx';
import NotificationsPage from './pages/Notifications/NotificationsPage.jsx';
import LandingPage from './pages/Landing/LandingPage.jsx';
import RegisterPage from './pages/Register/RegisterPage.jsx';
import OnboardingPage from './pages/Onboarding/OnboardingPage.jsx';
import { EventsPage, EventDetailPage } from './pages/Events/EventsPage.jsx';
import SwipePage from './pages/Swipe/SwipePage.jsx';
import LoginPage from './pages/Login/LoginPage.jsx';

export default function App({ signInPath = '/login', inviteToTeam }) {
  return <Routes>
    <Route path="/" element={<LandingPage />} />
    <Route path="/register" element={<RegisterPage />} />
    <Route path="/login" element={<LoginPage />} />
    <Route element={<ProtectedLayout signInPath={signInPath} />}>
      <Route path="/onboarding" element={<OnboardingPage />} />
      <Route path="/events" element={<EventsPage />} />
      <Route path="/events/:id" element={<EventDetailPage />} />
      <Route path="/events/:id/swipe" element={<SwipePage />} />
      <Route path="/matches" element={<ChatPage inviteToTeam={inviteToTeam} />} />
      <Route path="/chat/:matchId?" element={<ChatPage inviteToTeam={inviteToTeam} />} />
      <Route path="/notifications" element={<NotificationsPage />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}

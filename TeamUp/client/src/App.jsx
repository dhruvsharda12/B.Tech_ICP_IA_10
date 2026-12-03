import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedLayout from './layouts/ProtectedLayout.jsx';
import ChatPage from './pages/Chat/ChatPage.jsx';
import NotificationsPage from './pages/Notifications/NotificationsPage.jsx';
import LoginPage from './pages/Login/LoginPage.jsx';

export default function App({ signInPath = '/login', inviteToTeam }) {
  return <Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route element={<ProtectedLayout signInPath={signInPath} />}>
      <Route path="/chat/:matchId?" element={<ChatPage inviteToTeam={inviteToTeam} />} />
      <Route path="/notifications" element={<NotificationsPage />} />
    </Route>
    <Route path="*" element={<Navigate to="/chat" replace />} />
  </Routes>;
}

import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import SessionBootstrap from "./app/SessionBootstrap.jsx";
import ProtectedRoute from "./app/ProtectedRoute.jsx";
import HomePage from "./pages/HomePage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";
import EventsPage from "./pages/EventsPage.jsx";
import EventDetailsPage from "./pages/EventDetailsPage.jsx";
import ProfileFormPage from "./pages/ProfileFormPage.jsx";
import PublicProfilePage from "./pages/PublicProfilePage.jsx";
import MyProfilePage from "./pages/MyProfilePage.jsx";
import OrganiserEventForm from "./pages/OrganiserEventForm.jsx";

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30000 } } });

function AppRoutes() {
  return <><SessionBootstrap /><Routes>
    <Route path="/" element={<HomePage />} />
    <Route path="/login" element={<LoginPage />} />
    <Route path="/register" element={<RegisterPage />} />
    <Route path="/u/:username" element={<PublicProfilePage />} />
    <Route path="/events" element={<EventsPage />} />
    <Route path="/events/:id" element={<EventDetailsPage />} />
    <Route element={<ProtectedRoute />}>
      <Route path="/onboarding" element={<ProfileFormPage />} />
      <Route path="/profile" element={<MyProfilePage />} />
      <Route path="/profile/edit" element={<ProfileFormPage />} />
    </Route>
    <Route element={<ProtectedRoute roles={["ORGANISER"]} />}>
      <Route path="/org/events/new" element={<OrganiserEventForm />} />
      <Route path="/org/events/:id/edit" element={<OrganiserEventForm />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></>;
}

export default function App() {
  return <QueryClientProvider client={queryClient}><BrowserRouter><AppRoutes /></BrowserRouter></QueryClientProvider>;
}

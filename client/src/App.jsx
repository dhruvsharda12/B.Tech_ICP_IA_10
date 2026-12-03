import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { api } from "./lib/api.js";
import { useAuthStore } from "./store/authStore.js";
import SessionBootstrap from "./app/SessionBootstrap.jsx";
import ProtectedRoute from "./app/ProtectedRoute.jsx";
import HomePage from "./pages/HomePage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";
import EventsPage from "./pages/EventsPage.jsx";
import PlaceholderPage from "./pages/PlaceholderPage.jsx";

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30000 } } });

function AppRoutes() {
  return <><SessionBootstrap /><Routes>
    <Route path="/" element={<HomePage />} />
    <Route path="/login" element={<LoginPage />} />
    <Route path="/register" element={<RegisterPage />} />
    <Route element={<ProtectedRoute />}>
      <Route path="/events" element={<EventsPage />} />
      <Route path="/events/:id" element={<PlaceholderPage title="Hackathon details" />} />
      <Route path="/onboarding" element={<PlaceholderPage title="Complete your profile" />} />
      <Route path="/profile" element={<PlaceholderPage title="Your profile" />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></>;
}

export default function App() {
  return <QueryClientProvider client={queryClient}><BrowserRouter><AppRoutes /></BrowserRouter></QueryClientProvider>;
}

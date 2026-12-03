import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App.jsx';
import { useSession } from './store/session.js';
import { hydrateStoredSession } from './features/auth/queries.js';
import './style.css';

function SessionCache() {
  const [cache] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: (attempt, error) => (error.status ?? 500) >= 500 && attempt < 1 } },
  }));
  return <QueryClientProvider client={cache}><App /></QueryClientProvider>;
}

function Root() {
  const userId = useSession((session) => session.user?.id);
  return <BrowserRouter><SessionCache key={userId ?? 'guest'} /></BrowserRouter>;
}

hydrateStoredSession();
createRoot(document.getElementById('root')).render(<Root />);

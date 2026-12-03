import React, { useCallback, useEffect, useState } from 'react';
import { Flame, MessageSquareHeart, Sparkles } from 'lucide-react';
import SwipeDeckPage from './modules/matching/SwipeDeckPage.jsx';
import MatchesList from './modules/matching/components/MatchesList.jsx';
import MatchingErrorBoundary from './modules/matching/components/MatchingErrorBoundary.jsx';
import { fetchMatches } from './modules/matching/matchingApi.js';
import { INITIAL_DEMO_MATCHES } from './modules/matching/mockMatchingData.js';

export default function App() {
  const [activeTab, setActiveTab] = useState('discover'); // 'discover' | 'matches'
  const [mode, setMode] = useState('demo'); // 'demo' | 'live'
  const [eventId, setEventId] = useState('demo-event-1');
  const [userId, setUserId] = useState('');
  const [matches, setMatches] = useState(INITIAL_DEMO_MATCHES);
  const [matchesLoading, setMatchesLoading] = useState(false);
  const [chatBanner, setChatBanner] = useState(null);

  const loadMatches = useCallback(async () => {
    if (mode === 'demo') return;
    setMatchesLoading(true);
    try {
      const data = await fetchMatches({ eventId }, { userId });
      setMatches(data.matches || []);
    } catch {
      // Keep current list on transient load error
    } finally {
      setMatchesLoading(false);
    }
  }, [mode, eventId, userId]);

  useEffect(() => {
    if (activeTab === 'matches' && mode === 'live') {
      loadMatches();
    }
  }, [activeTab, mode, loadMatches]);

  const totalUnread = matches.reduce((sum, m) => sum + Number(m.unreadCount || 0), 0);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white">TeamUp Matching</h1>
              <p className="text-[11px] text-slate-400">Member 2 — Smart Teammate Discovery</p>
            </div>
          </div>

          <nav className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('discover')}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === 'discover'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Flame className="h-4 w-4" />
              <span>Discover</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('matches')}
              className={`relative flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === 'matches'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <MessageSquareHeart className="h-4 w-4" />
              <span>Matches ({matches.length})</span>
              {totalUnread > 0 && (
                <span className="rounded-full bg-rose-500 px-1.5 py-0.2 text-[10px] font-bold text-white">
                  {totalUnread}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMode((m) => (m === 'demo' ? 'live' : 'demo'))}
              className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-[11px] font-semibold text-cyan-300 hover:border-cyan-500"
              title="Toggle between interactive Demo data and Live Express API"
            >
              {mode === 'demo' ? 'Mode: Demo' : 'Mode: Live API'}
            </button>
          </nav>
        </div>

        {mode === 'live' && (
          <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-2 border-t border-slate-800/60 px-4 py-2 text-xs">
            <input
              type="text"
              value={eventId}
              onChange={(e) => setEventId(e.target.value)}
              placeholder="Event ObjectId"
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-white"
            />
            <input
              type="text"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              placeholder="Current User ObjectId (x-user-id)"
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-white"
            />
          </div>
        )}
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6">
        {chatBanner && (
          <div className="mb-4 flex items-center justify-between rounded-2xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-3 text-xs text-cyan-200">
            <span>
              Opening Member 4 chat conversation{' '}
              <strong className="font-mono">{chatBanner.chatConversationId}</strong> with{' '}
              <strong>{chatBanner.partner?.name || chatBanner.team?.name}</strong>
            </span>
            <button
              type="button"
              onClick={() => setChatBanner(null)}
              className="font-semibold text-cyan-300 hover:text-white"
            >
              Close
            </button>
          </div>
        )}

        {activeTab === 'discover' ? (
          <MatchingErrorBoundary>
            <SwipeDeckPage
              eventId={eventId}
              auth={{ userId }}
              mode={mode}
              onNewMatchCreated={(newMatch) => {
                setMatches((prev) =>
                  prev.some((m) => m._id === newMatch._id) ? prev : [newMatch, ...prev]
                );
              }}
              onOpenChat={(match) => {
                setChatBanner(match);
                setActiveTab('matches');
              }}
            />
          </MatchingErrorBoundary>
        ) : (
          <MatchingErrorBoundary>
            <MatchesList
              matches={matches}
              loading={matchesLoading}
              onOpenChat={(match) => setChatBanner(match)}
            />
          </MatchingErrorBoundary>
        )}
      </main>
    </div>
  );
}

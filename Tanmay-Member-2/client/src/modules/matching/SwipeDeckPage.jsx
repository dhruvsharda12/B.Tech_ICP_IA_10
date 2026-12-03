import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Heart, RefreshCw, RotateCcw, Sparkles, Star, X } from 'lucide-react';
import DeckFilters from './components/DeckFilters.jsx';
import MatchCelebrationModal from './components/MatchCelebrationModal.jsx';
import SwipeCard from './components/SwipeCard.jsx';
import WhyThisPersonSheet from './components/WhyThisPersonSheet.jsx';
import { fetchEventDeck, submitSwipe, undoLastPass } from './matchingApi.js';
import { DEMO_CURRENT_USER, DEMO_DECK_CARDS } from './mockMatchingData.js';

const DEFAULT_FILTERS = {
  targetType: 'ALL',
  roles: [],
  availability: [],
  skills: [],
};

export default function SwipeDeckPage({
  eventId = 'demo-event-1',
  auth = {},
  mode = 'demo', // 'live' | 'demo'
  currentUserName = DEMO_CURRENT_USER.name,
  onNewMatchCreated,
  onOpenChat,
}) {
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [quota, setQuota] = useState({
    swipes: { used: 0, limit: 100, remaining: 100 },
    undos: { used: 0, limit: 1, remaining: 1 },
  });
  const [lastPassedCard, setLastPassedCard] = useState(null);
  const [submittingId, setSubmittingId] = useState(null);
  const [programmaticAction, setProgrammaticAction] = useState(null);
  const [whyCard, setWhyCard] = useState(null);
  const [matchModal, setMatchModal] = useState(null);
  const [errorBanner, setErrorBanner] = useState(null);
  const [nextCursor, setNextCursor] = useState(null);

  const submittingRef = useRef(false);

  const applyDemoFilters = useCallback((sourceCards, activeFilters) => {
    return sourceCards.filter((c) => {
      if (activeFilters.targetType && activeFilters.targetType !== 'ALL') {
        if (c.targetType !== activeFilters.targetType) return false;
      }
      if (activeFilters.roles?.length > 0) {
        const cardRoles = (
          c.targetType === 'TEAM' ? c.team?.openRoles : c.profile?.roles
        )?.map((r) => r.toUpperCase()) || [];
        if (!activeFilters.roles.some((r) => cardRoles.includes(r.toUpperCase()))) return false;
      }
      if (activeFilters.availability?.length > 0) {
        const cardAvail = (
          c.targetType === 'TEAM' ? c.team?.availability : c.profile?.availability
        )?.map((a) => String(a).toUpperCase()) || [];
        if (!activeFilters.availability.some((a) => cardAvail.includes(a.toUpperCase()))) {
          return false;
        }
      }
      if (activeFilters.skills?.length > 0) {
        const cardSkills = (c.profile?.skills || []).map((s) =>
          (typeof s === 'string' ? s : s.name).toLowerCase()
        );
        if (
          !activeFilters.skills.some((sk) =>
            cardSkills.some((cs) => cs.includes(sk.toLowerCase()))
          )
        ) {
          return false;
        }
      }
      return true;
    });
  }, []);

  const loadDeck = useCallback(
    async (cursor = null, append = false) => {
      setLoading(true);
      setErrorBanner(null);
      try {
        if (mode === 'demo') {
          await new Promise((r) => setTimeout(r, 180));
          const filtered = applyDemoFilters(DEMO_DECK_CARDS, filters);
          setCards(filtered);
          setNextCursor(null);
          return;
        }

        const data = await fetchEventDeck(eventId, { ...filters, cursor, limit: 20 }, auth);
        setCards((prev) => (append ? [...prev, ...(data.items || [])] : data.items || []));
        setNextCursor(data.nextCursor || null);
        if (data.quota) setQuota(data.quota);
      } catch (err) {
        setErrorBanner(err.message || 'Failed to load recommendation deck');
      } finally {
        setLoading(false);
      }
    },
    [mode, eventId, filters, auth, applyDemoFilters]
  );

  useEffect(() => {
    loadDeck(null, false);
  }, [loadDeck]);

  const topCard = cards[0] || null;

  /**
   * Keeps animations separate from confirmed server state:
   * cards are ONLY removed from state after the server confirms the swipe.
   * On error, returns `false` so SwipeCard springs back cleanly.
   */
  const handleSwipeAttempt = useCallback(
    async (card, action) => {
      if (!card || submittingRef.current) return false;

      submittingRef.current = true;
      setSubmittingId(card.targetId);
      setErrorBanner(null);

      try {
        if (mode === 'demo') {
          await new Promise((r) => setTimeout(r, 120));
          if (quota.swipes.remaining <= 0) {
            throw new Error('Daily swipe limit of 100 reached');
          }

          setQuota((q) => ({
            ...q,
            swipes: {
              ...q.swipes,
              used: q.swipes.used + 1,
              remaining: Math.max(0, q.swipes.remaining - 1),
            },
          }));

          if (action === 'PASS') {
            setLastPassedCard(card);
          }

          setCards((prev) => prev.filter((c) => c.targetId !== card.targetId));

          if ((action === 'LIKE' || action === 'SUPER_LIKE') && card.willMatchOnLike) {
            const matchPayload = {
              _id: `match-${card.targetId}`,
              eventId,
              targetType: card.targetType,
              compatibilityScore: card.compatibilityScore,
              scoreBreakdown: card.scoreBreakdown,
              reasons: card.reasons,
              chatConversationId: `chat-${card.targetId}`,
              unreadCount: 0,
              partner: card.profile || null,
              team: card.team || null,
            };
            setMatchModal(matchPayload);
            onNewMatchCreated?.(matchPayload);
          }
          return true;
        }

        const result = await submitSwipe(
          eventId,
          {
            targetType: card.targetType,
            targetId: card.targetId,
            action,
            compatibilityScore: card.compatibilityScore,
          },
          auth
        );

        if (result.quota) setQuota(result.quota);
        if (action === 'PASS') setLastPassedCard(card);

        // Confirmed by server -> now safe to remove from active deck
        setCards((prev) => {
          const remaining = prev.filter((c) => c.targetId !== card.targetId);
          if (remaining.length <= 3 && nextCursor) {
            loadDeck(nextCursor, true);
          }
          return remaining;
        });

        if (result.matched) {
          const matchPayload = result.match || {
            _id: result.matchId,
            eventId,
            targetType: card.targetType,
            compatibilityScore: card.compatibilityScore,
            reasons: card.reasons,
            partner: card.profile || null,
            team: card.team || null,
            unreadCount: 0,
          };
          setMatchModal(matchPayload);
          onNewMatchCreated?.(matchPayload);
        }

        return true;
      } catch (err) {
        setErrorBanner(err.message || 'Swipe failed — card restored to deck');
        return false;
      } finally {
        submittingRef.current = false;
        setSubmittingId(null);
        setProgrammaticAction(null);
      }
    },
    [mode, eventId, auth, quota.swipes.remaining, nextCursor, loadDeck, onNewMatchCreated]
  );

  const triggerButtonSwipe = useCallback(
    async (action) => {
      if (!topCard || submittingRef.current) return;
      setProgrammaticAction(action);
      await new Promise((r) => setTimeout(r, 170));
      await handleSwipeAttempt(topCard, action);
    },
    [topCard, handleSwipeAttempt]
  );

  const handleUndo = useCallback(async () => {
    if (!lastPassedCard || quota.undos.remaining <= 0 || submittingRef.current) return;
    setErrorBanner(null);

    try {
      if (mode === 'demo') {
        setQuota((q) => ({
          ...q,
          undos: { ...q.undos, used: q.undos.used + 1, remaining: Math.max(0, q.undos.remaining - 1) },
        }));
        setCards((prev) => [lastPassedCard, ...prev.filter((c) => c.targetId !== lastPassedCard.targetId)]);
        setLastPassedCard(null);
        return;
      }

      const res = await undoLastPass(eventId, auth);
      if (res.quota) setQuota(res.quota);
      setCards((prev) => [lastPassedCard, ...prev.filter((c) => c.targetId !== lastPassedCard.targetId)]);
      setLastPassedCard(null);
    } catch (err) {
      setErrorBanner(err.message || 'Unable to undo last PASS');
    }
  }, [lastPassedCard, quota.undos.remaining, mode, eventId, auth]);

  // Left / Right keyboard swipe controls + Z/U undo
  useEffect(() => {
    function onKeyDown(e) {
      if (whyCard || matchModal) return;
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        triggerButtonSwipe('PASS');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        triggerButtonSwipe('LIKE');
      } else if (e.key.toLowerCase() === 'z' || e.key.toLowerCase() === 'u') {
        e.preventDefault();
        handleUndo();
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [whyCard, matchModal, triggerButtonSwipe, handleUndo]);

  const visibleStack = useMemo(() => cards.slice(0, 3), [cards]);

  return (
    <div className="flex flex-col items-center gap-4">
      {/* Quota & Filter Header */}
      <div className="flex w-full max-w-md items-center justify-between text-xs text-slate-400">
        <span>
          Swipes left today:{' '}
          <strong className="text-slate-200">
            {quota.swipes.remaining}/{quota.swipes.limit}
          </strong>
        </span>
        <span>
          Undo PASS left:{' '}
          <strong className="text-slate-200">
            {quota.undos.remaining}/{quota.undos.limit}
          </strong>
        </span>
      </div>

      <DeckFilters
        filters={filters}
        onChange={setFilters}
        onReset={() => setFilters(DEFAULT_FILTERS)}
      />

      {errorBanner && (
        <div
          role="alert"
          className="flex w-full max-w-md items-center justify-between rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-300"
        >
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="ml-2 text-rose-200 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Card Deck Stage */}
      <div className="relative h-[470px] w-full max-w-md">
        {loading ? (
          <div className="flex h-full w-full animate-pulse flex-col justify-between rounded-3xl border border-slate-800 bg-slate-900 p-6">
            <div className="flex items-center gap-4">
              <div className="h-16 w-16 rounded-2xl bg-slate-800" />
              <div className="space-y-2">
                <div className="h-5 w-36 rounded-lg bg-slate-800" />
                <div className="h-3 w-24 rounded-lg bg-slate-800" />
              </div>
            </div>
            <div className="space-y-3">
              <div className="h-20 rounded-2xl bg-slate-800" />
              <div className="h-16 rounded-2xl bg-slate-800" />
            </div>
            <div className="h-8 rounded-xl bg-slate-800" />
          </div>
        ) : visibleStack.length === 0 ? (
          <div className="flex h-full w-full flex-col items-center justify-center rounded-3xl border border-slate-800 bg-slate-900/70 p-8 text-center">
            <Sparkles className="mb-3 h-10 w-10 text-emerald-400" />
            <h3 className="text-xl font-bold text-white">You&apos;re all caught up!</h3>
            <p className="mt-2 max-w-xs text-sm text-slate-400">
              No more eligible candidates match your current filters right now.
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setFilters(DEFAULT_FILTERS)}
                className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700"
              >
                Reset Filters
              </button>
              <button
                type="button"
                onClick={() => loadDeck(null, false)}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Refresh Deck</span>
              </button>
            </div>
          </div>
        ) : (
          // Render bottom-to-top so stackIndex 0 sits visually on top
          [...visibleStack]
            .reverse()
            .map((card, revIdx) => {
              const stackIndex = visibleStack.length - 1 - revIdx;
              const isTop = stackIndex === 0;
              return (
                <SwipeCard
                  key={`${card.targetType}:${card.targetId}`}
                  card={card}
                  isTop={isTop}
                  stackIndex={stackIndex}
                  isSubmitting={submittingId === card.targetId}
                  programmaticAction={isTop ? programmaticAction : null}
                  onSwipeAttempt={handleSwipeAttempt}
                  onOpenWhySheet={setWhyCard}
                />
              );
            })
        )}
      </div>

      {/* Action Buttons + Keyboard Hint */}
      <div className="flex items-center gap-4 pt-2">
        <button
          type="button"
          onClick={handleUndo}
          disabled={!lastPassedCard || quota.undos.remaining <= 0 || Boolean(submittingId)}
          title="Undo last PASS (Z)"
          aria-label="Undo last PASS"
          className="flex h-12 w-12 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-amber-400 shadow-lg transition hover:scale-105 hover:border-amber-400 disabled:cursor-not-allowed disabled:opacity-35"
        >
          <RotateCcw className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => triggerButtonSwipe('PASS')}
          disabled={!topCard || Boolean(submittingId)}
          title="Pass (Left Arrow)"
          aria-label="Pass"
          className="flex h-16 w-16 items-center justify-center rounded-full border border-rose-500/40 bg-rose-500/15 text-rose-400 shadow-lg transition hover:scale-110 hover:bg-rose-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
        >
          <X className="h-7 w-7" />
        </button>

        <button
          type="button"
          onClick={() => triggerButtonSwipe('SUPER_LIKE')}
          disabled={!topCard || Boolean(submittingId)}
          title="Super Like"
          aria-label="Super Like"
          className="flex h-12 w-12 items-center justify-center rounded-full border border-cyan-500/40 bg-cyan-500/15 text-cyan-300 shadow-lg transition hover:scale-105 hover:bg-cyan-500 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-35"
        >
          <Star className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => triggerButtonSwipe('LIKE')}
          disabled={!topCard || Boolean(submittingId)}
          title="Like (Right Arrow)"
          aria-label="Like"
          className="flex h-16 w-16 items-center justify-center rounded-full border border-emerald-500/40 bg-emerald-500/15 text-emerald-400 shadow-lg transition hover:scale-110 hover:bg-emerald-500 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-35"
        >
          <Heart className="h-7 w-7" />
        </button>
      </div>

      <p className="text-[11px] text-slate-500">
        Tip: Drag card or press <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">←</kbd>{' '}
        Pass · <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">→</kbd> Like ·{' '}
        <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">Z</kbd> Undo
      </p>

      <WhyThisPersonSheet card={whyCard} onClose={() => setWhyCard(null)} />

      <MatchCelebrationModal
        matchModal={matchModal}
        currentUserName={currentUserName}
        onSayHi={(m) => {
          setMatchModal(null);
          onOpenChat?.(m);
        }}
        onKeepSwiping={() => setMatchModal(null)}
      />
    </div>
  );
}

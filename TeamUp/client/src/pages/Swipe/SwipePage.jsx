import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import MatchOverlay from '../../components/swipe/MatchOverlay.jsx';
import SwipeCard from '../../components/swipe/SwipeCard.jsx';
import WhyScoreSheet from '../../components/swipe/WhyScoreSheet.jsx';
import { useDeck, useSwipe, useUndoSwipe } from '../../features/matching/queries.js';
import { useSession } from '../../store/session.js';

const ROLES = ['', 'FRONTEND', 'BACKEND', 'FULLSTACK', 'ML', 'DESIGN', 'MOBILE', 'DEVOPS', 'PITCH/PM'];

export default function SwipePage() {
  const { id: eventId } = useParams();
  const me = useSession((s) => s.user);
  const [filters, setFilters] = useState({ role: '', minSkill: '', mode: '', includeCooldown: 'false' });
  const [dismissedIds, setDismissedIds] = useState([]);
  const [whyCard, setWhyCard] = useState(null);
  const [matchedData, setMatchedData] = useState(null);
  const [actionError, setActionError] = useState('');

  const deckQuery = useDeck(eventId, {
    ...(filters.role ? { role: filters.role } : {}),
    ...(filters.minSkill ? { minSkill: filters.minSkill } : {}),
    ...(filters.mode ? { mode: filters.mode } : {}),
    ...(filters.includeCooldown === 'true' ? { includeCooldown: 'true' } : {}),
  });
  const swipeMutation = useSwipe(eventId);
  const undoMutation = useUndoSwipe(eventId);

  const cards = (deckQuery.data?.items ?? []).filter((item) => !dismissedIds.includes(item.id));
  const currentCard = cards[0];

  const handleSwipe = useCallback((action) => {
    if (!currentCard || swipeMutation.isPending) return;
    setActionError('');
    const swipedId = currentCard.id;
    setDismissedIds((prev) => [...prev, swipedId]);

    swipeMutation.mutate(
      { targetType: currentCard.type, targetId: swipedId, action },
      {
        onSuccess(data) {
          if (data?.matched) setMatchedData(data);
        },
        onError(err) {
          setDismissedIds((prev) => prev.filter((id) => id !== swipedId));
          setActionError(err.message);
        },
      },
    );
  }, [currentCard, swipeMutation]);

  useEffect(() => {
    function onKeyDown(e) {
      if (whyCard || matchedData) return;
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target?.tagName)) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleSwipe('LIKE');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSwipe('PASS');
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSwipe, whyCard, matchedData]);

  return (
    <div className="grid gap-5">
      <div className="page-title">
        <div>
          <Link to={`/events/${eventId}`} className="text-xs font-bold text-[#4f46e5]">← Event details</Link>
          <h1>Discovery Deck</h1>
        </div>
        <div className="actions">
          <button
            type="button"
            className="secondary text-sm"
            disabled={undoMutation.isPending}
            onClick={() => {
              setActionError('');
              undoMutation.mutate(undefined, {
                onSuccess(data) {
                  setDismissedIds((prev) => prev.filter((x) => x !== data.targetId));
                },
                onError(err) {
                  setActionError(err.message);
                },
              });
            }}
          >
            ↺ Undo Pass (1/day)
          </button>
        </div>
      </div>

      <section className="panel p-3.5 flex flex-wrap gap-2.5 items-center text-sm">
        <select
          aria-label="Filter by role"
          className="w-auto min-w-36"
          value={filters.role}
          onChange={(e) => {
            setDismissedIds([]);
            setFilters({ ...filters, role: e.target.value });
          }}
        >
          <option value="">All roles</option>
          {ROLES.filter(Boolean).map((r) => <option key={r} value={r}>{r}</option>)}
        </select>

        <select
          aria-label="Filter by minimum skill level"
          className="w-auto min-w-36"
          value={filters.minSkill}
          onChange={(e) => {
            setDismissedIds([]);
            setFilters({ ...filters, minSkill: e.target.value });
          }}
        >
          <option value="">Any skill level</option>
          <option value="3">Skill 3+/5</option>
          <option value="4">Skill 4+/5</option>
        </select>

        <select
          aria-label="Filter by participation mode"
          className="w-auto min-w-36"
          value={filters.mode}
          onChange={(e) => {
            setDismissedIds([]);
            setFilters({ ...filters, mode: e.target.value });
          }}
        >
          <option value="">Any mode</option>
          <option value="IN_PERSON">In-person</option>
          <option value="REMOTE">Remote</option>
        </select>
      </section>

      {actionError && <p className="feedback text-center text-sm">{actionError}</p>}
      {(me?.completeness ?? 0) < 60 && (
        <p className="connection text-sm">
          Your profile is {me?.completeness ?? 0}% complete. <Link to="/onboarding" className="underline font-bold">Reach 60%</Link> to unlock swiping.
        </p>
      )}

      {deckQuery.isLoading && <p className="muted text-center py-12">Scoring compatible teammates…</p>}
      {deckQuery.isError && <p className="feedback text-center">{deckQuery.error.message}</p>}

      {!deckQuery.isLoading && currentCard && (
        <div className="grid gap-5">
          <SwipeCard
            card={currentCard}
            onSwipe={handleSwipe}
            onOpenWhy={() => setWhyCard(currentCard)}
            disabled={swipeMutation.isPending}
          />
          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => handleSwipe('PASS')}
              disabled={swipeMutation.isPending}
              className="h-14 w-14 rounded-full bg-white border-2 border-[#94a3b8] text-[#64748b] text-xl font-black shadow hover:scale-105 transition"
              aria-label="Pass (Left arrow)"
              title="Pass (←)"
            >
              ✕
            </button>
            <button
              type="button"
              onClick={() => handleSwipe('SUPER')}
              disabled={swipeMutation.isPending}
              className="h-12 px-4 rounded-full bg-[#4f46e5] text-white text-sm font-extrabold shadow hover:scale-105 transition"
              aria-label="Super like"
            >
              ★ Super
            </button>
            <button
              type="button"
              onClick={() => handleSwipe('LIKE')}
              disabled={swipeMutation.isPending}
              className="h-14 w-14 rounded-full bg-[#ff5a5f] text-white text-xl font-black shadow-lg hover:scale-105 transition"
              aria-label="Like (Right arrow)"
              title="Like (→)"
            >
              ♥
            </button>
          </div>
          <p className="text-center text-xs text-[#636178]">Tip: Drag the card or press ← / → arrow keys.</p>
        </div>
      )}

      {!deckQuery.isLoading && !currentCard && !deckQuery.isError && (
        <section className="panel p-8 text-center grid gap-3 max-w-md mx-auto">
          <h2 className="text-lg font-extrabold">You&apos;ve reached the end of this deck</h2>
          <p className="muted text-sm">Relax your filters or revisit profiles passed over 7 days ago.</p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <button
              type="button"
              className="secondary text-sm"
              onClick={() => {
                setDismissedIds([]);
                setFilters({ role: '', minSkill: '', mode: '', includeCooldown: 'true' });
              }}
            >
              Reset filters & show cooldowns
            </button>
            <Link to="/matches" className="primary text-sm">View Matches</Link>
          </div>
        </section>
      )}

      <WhyScoreSheet card={whyCard} onClose={() => setWhyCard(null)} />
      <MatchOverlay match={matchedData} me={me} onKeepSwiping={() => setMatchedData(null)} />
    </div>
  );
}

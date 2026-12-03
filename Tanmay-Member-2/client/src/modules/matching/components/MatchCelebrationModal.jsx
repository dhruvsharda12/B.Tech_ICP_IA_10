import React, { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { AnimatePresence, motion } from 'framer-motion';
import { MessageCircle, Sparkles } from 'lucide-react';

export default function MatchCelebrationModal({
  matchModal,
  currentUserName = 'You',
  onSayHi,
  onKeepSwiping,
}) {
  useEffect(() => {
    if (!matchModal) return;
    try {
      confetti({
        particleCount: 90,
        spread: 75,
        origin: { y: 0.55 },
      });
    } catch {
      // Ignore confetti canvas errors in non-browser environments
    }
  }, [matchModal]);

  const partnerName =
    matchModal?.partner?.name ||
    matchModal?.team?.name ||
    matchModal?.displayName ||
    'New Teammate';

  return (
    <AnimatePresence>
      {matchModal && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            initial={{ scale: 0.85, y: 24, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 24 }}
            className="w-full max-w-md rounded-3xl border border-emerald-500/40 bg-gradient-to-b from-slate-900 to-slate-950 p-7 text-center shadow-2xl shadow-emerald-950/40"
          >
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40">
              <Sparkles className="h-7 w-7" />
            </div>

            <p className="text-xs font-bold tracking-widest text-emerald-400 uppercase">
              Mutual Hackathon Match
            </p>
            <h2 className="mt-1 text-3xl font-black text-white">It&apos;s a TeamUp!</h2>
            <p className="mt-2 text-sm text-slate-300">
              <span className="font-semibold text-white">{currentUserName}</span> and{' '}
              <span className="font-semibold text-emerald-300">{partnerName}</span> liked each
              other.
            </p>

            <div className="my-6 flex items-center justify-center gap-3">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-600 text-lg font-bold text-white ring-4 ring-slate-900">
                {currentUserName.slice(0, 2).toUpperCase()}
              </div>
              <div className="rounded-full bg-emerald-500/20 px-3 py-1 text-sm font-black text-emerald-300 ring-1 ring-emerald-400/40">
                {matchModal.compatibilityScore ?? 0}%
              </div>
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-600 text-lg font-bold text-white ring-4 ring-slate-900">
                {partnerName.slice(0, 2).toUpperCase()}
              </div>
            </div>

            {matchModal.reasons?.length > 0 && (
              <div className="mb-6 flex flex-wrap justify-center gap-1.5">
                {matchModal.reasons.slice(0, 3).map((r) => (
                  <span
                    key={r}
                    className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300"
                  >
                    {r}
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => onSayHi(matchModal)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Say Hi</span>
              </button>
              <button
                type="button"
                onClick={onKeepSwiping}
                className="w-full rounded-2xl border border-slate-700 bg-slate-900 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:bg-slate-800"
              >
                Keep Swiping
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Sparkles, X } from 'lucide-react';

const BREAKDOWN_META = [
  { key: 'complementarity', label: 'Role Complementarity', max: 40, barClass: 'bg-emerald-400' },
  { key: 'interests', label: 'Shared Interests', max: 20, barClass: 'bg-cyan-400' },
  { key: 'availability', label: 'Availability Overlap', max: 20, barClass: 'bg-indigo-400' },
  { key: 'experience', label: 'Experience Fit', max: 10, barClass: 'bg-amber-400' },
  { key: 'proximity', label: 'College / City Proximity', max: 10, barClass: 'bg-violet-400' },
];

export default function WhyThisPersonSheet({ card, onClose }) {
  const subjectName = card?.targetType === 'TEAM' ? card?.team?.name : card?.profile?.name;

  return (
    <AnimatePresence>
      {card && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-xs sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl border border-slate-700 bg-slate-900 p-6 shadow-2xl sm:rounded-3xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-emerald-400" />
                <h3 className="text-lg font-bold text-white">Why {subjectName}?</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Close compatibility details"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-5 flex items-center justify-between rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
              <div>
                <p className="text-xs font-medium text-emerald-300/80">Deterministic Match Score</p>
                <p className="text-xs text-slate-400">40·C + 20·I + 20·A + 10·E + 10·P</p>
              </div>
              <span className="text-3xl font-black text-emerald-300">
                {card.compatibilityScore}%
              </span>
            </div>

            <div className="mb-5 space-y-3">
              {BREAKDOWN_META.map(({ key, label, max, barClass }) => {
                const value = Number(card.scoreBreakdown?.[key] ?? 0);
                const pct = Math.min(100, Math.max(0, (value / max) * 100));
                return (
                  <div key={key}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-300">{label}</span>
                      <span className="font-semibold text-slate-200">
                        {value} / {max}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.45, ease: 'easeOut' }}
                        className={`h-full rounded-full ${barClass}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold tracking-wider text-slate-400 uppercase">
                Match Highlights
              </p>
              <ul className="space-y-1.5">
                {(card.reasons || []).length > 0 ? (
                  card.reasons.map((reason) => (
                    <li
                      key={reason}
                      className="flex items-center gap-2 rounded-xl bg-slate-800/70 px-3 py-2 text-sm text-slate-200"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      <span>{reason}</span>
                    </li>
                  ))
                ) : (
                  <li className="text-xs text-slate-400">General hackathon participant match</li>
                )}
              </ul>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

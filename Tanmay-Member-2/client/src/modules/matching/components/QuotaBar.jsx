import React from 'react';

export default function QuotaBar({ quota }) {
  const swipes = quota?.swipes || { used: 0, limit: 100, remaining: 100 };
  const undos = quota?.undos || { used: 0, limit: 1, remaining: 1 };
  const pct = Math.min(100, Math.round((swipes.used / Math.max(1, swipes.limit)) * 100));

  return (
    <div className="w-full max-w-md rounded-2xl border border-slate-800/90 bg-slate-900/70 px-3.5 py-2.5">
      <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
        <span>
          Daily Swipes:{' '}
          <strong className="text-slate-200">
            {swipes.remaining}/{swipes.limit} left
          </strong>
        </span>
        <span>
          Undo PASS:{' '}
          <strong className={undos.remaining > 0 ? 'text-amber-300' : 'text-slate-500'}>
            {undos.remaining}/{undos.limit}
          </strong>
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            pct >= 90 ? 'bg-rose-400' : pct >= 70 ? 'bg-amber-400' : 'bg-emerald-400'
          }`}
          style={{ width: `${Math.max(4, 100 - pct)}%` }}
        />
      </div>
    </div>
  );
}

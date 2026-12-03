import { useEffect, useState } from 'react';
import { Lock, Clock } from 'lucide-react';

/**
 * Informational countdown timer & lock indicator.
 * Actual deadline enforcement is always performed on the backend.
 */
export function DeadlineBanner({ deadline, isLocked, lockReason }) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  if (!deadline && !isLocked) return null;

  const deadlineMs = deadline ? new Date(deadline).getTime() : null;
  const deadlinePassed = deadlineMs ? now >= deadlineMs : false;
  const locked = Boolean(isLocked || deadlinePassed);

  const formatRemaining = () => {
    if (!deadlineMs || deadlinePassed) return 'Deadline passed';
    const diff = deadlineMs - now;
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const mins = Math.floor((diff / (1000 * 60)) % 60);
    return `${days}d ${hours}h ${mins}m remaining`;
  };

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
        locked
          ? 'border-rose-200 bg-rose-50 text-rose-800'
          : 'border-indigo-200 bg-indigo-50 text-indigo-800'
      }`}
    >
      <div className="flex items-center gap-2 font-medium">
        {locked ? <Lock className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
        <span>
          {locked
            ? `Team Locked${lockReason ? `: ${lockReason}` : ' (read-only)'}`
            : `Open for changes • ${formatRemaining()}`}
        </span>
      </div>
      {deadlineMs && (
        <span className="text-[11px] opacity-80">
          Deadline: {new Date(deadlineMs).toLocaleString()}
        </span>
      )}
    </div>
  );
}

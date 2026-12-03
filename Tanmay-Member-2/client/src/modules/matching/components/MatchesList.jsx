import React, { useMemo, useState } from 'react';
import { MessageCircle, Search, Sparkles, Users } from 'lucide-react';

export default function MatchesList({ matches = [], loading = false, onOpenChat }) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return matches;
    return matches.filter((m) => {
      const name = m.partner?.name || m.team?.name || '';
      const roles = [...(m.partner?.roles || []), ...(m.team?.openRoles || [])].join(' ');
      return name.toLowerCase().includes(q) || roles.toLowerCase().includes(q);
    });
  }, [matches, query]);

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search matches by name or role..."
          className="w-full rounded-2xl border border-slate-800 bg-slate-900 py-2.5 pr-4 pl-10 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/70"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-10 text-center">
          <Users className="mx-auto mb-3 h-10 w-10 text-slate-600" />
          <p className="text-base font-semibold text-slate-200">No matches yet</p>
          <p className="mt-1 text-sm text-slate-400">
            Swipe right on compatible builders or teams to start building your squad.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((match) => {
            const name = match.team?.name || match.partner?.name || 'Matched Builder';
            const roles =
              match.targetType === 'TEAM'
                ? match.team?.openRoles || []
                : match.partner?.roles || [];
            const unread = Number(match.unreadCount || 0);

            return (
              <div
                key={match._id}
                className="flex items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-4 transition hover:border-slate-700"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-sm font-bold text-white">
                    {name.slice(0, 2).toUpperCase()}
                    {unread > 0 && (
                      <span
                        data-testid={`unread-badge-${match._id}`}
                        className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[11px] font-bold text-white ring-2 ring-slate-900"
                      >
                        {unread}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className="truncate font-bold text-white">{name}</h4>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-bold text-emerald-300">
                        <Sparkles className="h-3 w-3" />
                        {match.compatibilityScore}%
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-400">
                      {roles.length > 0 ? roles.join(' • ') : 'Hackathon Builder'}
                      {match.partner?.college ? ` — ${match.partner.college}` : ''}
                    </p>
                    {match.reasons?.[0] && (
                      <p className="mt-1 truncate text-xs text-cyan-300/90">{match.reasons[0]}</p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenChat?.(match)}
                  className="flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 hover:text-slate-950"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>{unread > 0 ? `Chat (${unread})` : 'Say Hi'}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

import React, { useState } from 'react';
import { Filter, RotateCcw } from 'lucide-react';

const ROLE_OPTIONS = ['FRONTEND', 'BACKEND', 'ML', 'DESIGN', 'MOBILE', 'DEVOPS'];
const AVAIL_OPTIONS = ['FRI_NIGHT', 'SAT_MORNING', 'SAT_EVENING', 'SUN_MORNING'];

export default function DeckFilters({ filters, onChange, onReset }) {
  const [open, setOpen] = useState(false);

  const activeCount =
    (filters.targetType && filters.targetType !== 'ALL' ? 1 : 0) +
    (filters.roles?.length || 0) +
    (filters.availability?.length || 0) +
    (filters.skills?.length || 0);

  function toggleItem(field, value) {
    const current = filters[field] || [];
    const exists = current.includes(value);
    const next = exists ? current.filter((v) => v !== value) : [...current, value];
    onChange({ ...filters, [field]: next });
  }

  return (
    <div className="w-full max-w-md">
      <div className="flex items-center justify-between gap-2">
        <div className="flex rounded-xl bg-slate-900 p-1 ring-1 ring-slate-800">
          {['ALL', 'USER', 'TEAM'].map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => onChange({ ...filters, targetType: type })}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                (filters.targetType || 'ALL') === type
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {type === 'ALL' ? 'All' : type === 'USER' ? 'Builders' : 'Teams'}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-slate-700"
        >
          <Filter className="h-3.5 w-3.5 text-cyan-400" />
          <span>Filters</span>
          {activeCount > 0 && (
            <span className="rounded-full bg-cyan-500 px-1.5 py-0.2 text-[10px] font-bold text-slate-950">
              {activeCount}
            </span>
          )}
        </button>
      </div>

      {open && (
        <div className="mt-3 space-y-3 rounded-2xl border border-slate-800 bg-slate-900/95 p-4 shadow-xl">
          <div>
            <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              Roles
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ROLE_OPTIONS.map((role) => {
                const selected = filters.roles?.includes(role);
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => toggleItem('roles', role)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      selected
                        ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400'
                        : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {role}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              Availability
            </p>
            <div className="flex flex-wrap gap-1.5">
              {AVAIL_OPTIONS.map((slot) => {
                const selected = filters.availability?.includes(slot);
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => toggleItem('availability', slot)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      selected
                        ? 'bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-400'
                        : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {slot.replace(/_/g, ' ')}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              Skills (comma-separated)
            </p>
            <input
              type="text"
              value={(filters.skills || []).join(', ')}
              onChange={(e) =>
                onChange({
                  ...filters,
                  skills: e.target.value
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              placeholder="e.g. Node.js, React, Figma"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onReset}
              className="flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset filters</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

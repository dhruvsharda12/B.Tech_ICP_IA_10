import { useMemo, useState } from 'react';
import { Download, Users, Layers, CheckCircle2, UserCheck } from 'lucide-react';
import { useDemo } from '../contexts/DemoContext.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import {
  FormationTrendChart,
  SkillsBarChart,
  StatusPieChart,
} from '../components/charts/AnalyticsCharts.jsx';

export function OrganiserDashboardPage() {
  const { state } = useDemo();
  const { addToast } = useToast();
  const [selectedEventId, setSelectedEventId] = useState('');

  const eventTeams = useMemo(() => {
    return state.teams.filter(
      (t) =>
        t.moderationStatus !== 'suspended' &&
        (!selectedEventId || t.eventId === selectedEventId)
    );
  }, [state.teams, selectedEventId]);

  const stats = useMemo(() => {
    const totalTeams = eventTeams.length;
    const totalParticipants = eventTeams.reduce((sum, t) => sum + t.memberIds.length, 0);
    const totalCapacity = eventTeams.reduce((sum, t) => sum + t.maxSize, 0);
    const recruitingCount = eventTeams.filter(
      (t) => t.isRecruiting && t.memberIds.length < t.maxSize
    ).length;

    const approvalPie = [
      {
        name: 'Approved',
        value: eventTeams.filter((t) => t.approvalStatus === 'approved').length,
      },
      {
        name: 'Pending',
        value: eventTeams.filter((t) => t.approvalStatus === 'pending').length,
      },
      {
        name: 'Rejected',
        value: eventTeams.filter((t) => t.approvalStatus === 'rejected').length,
      },
    ];

    const trendMap = new Map();
    for (const t of eventTeams) {
      const day = t.createdAt.slice(0, 10);
      trendMap.set(day, (trendMap.get(day) || 0) + 1);
    }
    const formationTrend = Array.from(trendMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, teams]) => ({ date, teams }));

    const skillMap = new Map();
    for (const t of eventTeams) {
      for (const s of t.requiredSkills) {
        skillMap.set(s, (skillMap.get(s) || 0) + 1);
      }
    }
    const topSkills = Array.from(skillMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([skill, count]) => ({ skill, count }));

    return {
      totalTeams,
      totalParticipants,
      totalCapacity,
      recruitingCount,
      approvalPie,
      formationTrend,
      topSkills,
    };
  }, [eventTeams]);

  const handleExportCsv = () => {
    const escapeCell = (val) => {
      const s = String(val ?? '');
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };

    const headers = [
      'Team Name',
      'Event',
      'Captain',
      'Members Count',
      'Max Capacity',
      'Approval Status',
      'Required Skills',
    ];

    const rows = eventTeams.map((t) => {
      const ev = state.events.find((e) => e.id === t.eventId);
      const cap = state.users.find((u) => u.id === t.captainId);
      return [
        t.name,
        ev?.title || '',
        cap?.name || '',
        t.memberIds.length,
        t.maxSize,
        t.approvalStatus,
        t.requiredSkills.join('; '),
      ]
        .map(escapeCell)
        .join(',');
    });

    const csv = [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `teamup-organiser-teams-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    addToast(`Exported ${eventTeams.length} teams to CSV.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Organiser Dashboard</h1>
          <p className="text-sm text-slate-600">
            Track team participation, event analytics, and export team rosters to CSV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Events</option>
            {state.events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Total Teams</span>
            <Layers className="h-4 w-4 text-indigo-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{stats.totalTeams}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Total Participants</span>
            <Users className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {stats.totalParticipants} / {stats.totalCapacity}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Recruiting Teams</span>
            <UserCheck className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{stats.recruitingCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Active Events</span>
            <CheckCircle2 className="h-4 w-4 text-indigo-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {selectedEventId ? 1 : state.events.length}
          </p>
        </div>
      </div>

      {/* Recharts Visualizations */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <FormationTrendChart data={stats.formationTrend} />
        <StatusPieChart title="Team Approval Status" data={stats.approvalPie} />
        <SkillsBarChart data={stats.topSkills} />
      </div>

      {/* Team Participation Table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-base font-semibold text-slate-900">
          Team Participation Table
        </h2>
        {eventTeams.length === 0 ? (
          <p className="text-sm text-slate-500">No teams found for the selected event.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2.5 pr-4">Team</th>
                  <th className="py-2.5 pr-4">Event</th>
                  <th className="py-2.5 pr-4">Captain</th>
                  <th className="py-2.5 pr-4">Capacity</th>
                  <th className="py-2.5 pr-4">Recruiting</th>
                  <th className="py-2.5">Approval</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {eventTeams.map((t) => {
                  const ev = state.events.find((e) => e.id === t.eventId);
                  const cap = state.users.find((u) => u.id === t.captainId);
                  return (
                    <tr key={t.id}>
                      <td className="py-3 pr-4 font-medium text-slate-900">{t.name}</td>
                      <td className="py-3 pr-4 text-slate-600">{ev?.title}</td>
                      <td className="py-3 pr-4 text-slate-600">{cap?.name}</td>
                      <td className="py-3 pr-4 text-slate-600">
                        {t.memberIds.length} / {t.maxSize}
                      </td>
                      <td className="py-3 pr-4">
                        <StatusBadge
                          status={t.isRecruiting ? 'recruiting' : 'full'}
                          label={t.isRecruiting ? 'Open' : 'Closed'}
                        />
                      </td>
                      <td className="py-3">
                        <StatusBadge status={t.approvalStatus} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

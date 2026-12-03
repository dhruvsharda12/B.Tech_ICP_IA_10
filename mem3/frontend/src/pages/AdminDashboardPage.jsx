import { useMemo, useState } from 'react';
import { CheckCircle, XCircle, Ban, RotateCcw } from 'lucide-react';
import { useDemo } from '../contexts/DemoContext.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { ConfirmModal } from '../components/common/ConfirmModal.jsx';
import { EventsBarChart, StatusPieChart } from '../components/charts/AnalyticsCharts.jsx';

export function AdminDashboardPage() {
  const { state, moderateTeamAction } = useDemo();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [confirmState, setConfirmState] = useState({
    open: false,
    title: '',
    message: '',
    confirmLabel: 'Confirm',
    onConfirm: null,
  });

  const filteredTeams = useMemo(() => {
    return state.teams.filter((t) => {
      if (search && !t.name.toLowerCase().includes(search.toLowerCase())) return false;
      if (statusFilter && t.moderationStatus !== statusFilter) return false;
      return true;
    });
  }, [state.teams, search, statusFilter]);

  const analytics = useMemo(() => {
    const moderationPie = [
      {
        name: 'Active',
        value: state.teams.filter((t) => t.moderationStatus === 'active').length,
      },
      {
        name: 'Flagged',
        value: state.teams.filter((t) => t.moderationStatus === 'flagged').length,
      },
      {
        name: 'Suspended',
        value: state.teams.filter((t) => t.moderationStatus === 'suspended').length,
      },
    ];

    const byEvent = state.events.map((ev) => {
      const evTeams = state.teams.filter((t) => t.eventId === ev.id);
      return {
        event: ev.title,
        teams: evTeams.length,
        participants: evTeams.reduce((sum, t) => sum + t.memberIds.length, 0),
      };
    });

    return {
      totalTeams: state.teams.length,
      activeTeams: moderationPie[0].value,
      flaggedTeams: moderationPie[1].value,
      suspendedTeams: moderationPie[2].value,
      moderationPie,
      byEvent,
    };
  }, [state.teams, state.events]);

  const askModeration = (team, action, title, message, confirmLabel) => {
    setConfirmState({
      open: true,
      title,
      message,
      confirmLabel,
      onConfirm: () => {
        moderateTeamAction(team.id, action);
        setConfirmState((s) => ({ ...s, open: false }));
      },
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Admin Dashboard</h1>
        <p className="text-sm text-slate-600">
          Platform-wide team overview, moderation queue, and approve/reject/suspend actions.
        </p>
      </div>

      {/* Overview KPIs */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Total Teams</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{analytics.totalTeams}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Active Teams</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">{analytics.activeTeams}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Flagged</p>
          <p className="mt-1 text-2xl font-bold text-amber-600">{analytics.flaggedTeams}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Suspended</p>
          <p className="mt-1 text-2xl font-bold text-rose-600">{analytics.suspendedTeams}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <EventsBarChart data={analytics.byEvent} />
        <StatusPieChart title="Moderation Status Breakdown" data={analytics.moderationPie} />
      </div>

      {/* Moderation Table */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900">Moderation Table</h2>
          <div className="flex gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search team..."
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="flagged">Flagged</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2.5 pr-4">Team</th>
                <th className="py-2.5 pr-4">Event</th>
                <th className="py-2.5 pr-4">Members</th>
                <th className="py-2.5 pr-4">Approval</th>
                <th className="py-2.5 pr-4">Moderation</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTeams.map((team) => {
                const ev = state.events.find((e) => e.id === team.eventId);
                return (
                  <tr key={team.id}>
                    <td className="py-3 pr-4 font-medium text-slate-900">{team.name}</td>
                    <td className="py-3 pr-4 text-slate-600">{ev?.title}</td>
                    <td className="py-3 pr-4 text-slate-600">
                      {team.memberIds.length} / {team.maxSize}
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge status={team.approvalStatus} />
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge status={team.moderationStatus} />
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => moderateTeamAction(team.id, 'approve')}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                        >
                          <CheckCircle className="h-3.5 w-3.5" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            askModeration(
                              team,
                              'reject',
                              'Reject Team',
                              `Mark "${team.name}" as rejected?`,
                              'Reject'
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 hover:bg-amber-100"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </button>
                        {team.moderationStatus !== 'suspended' ? (
                          <button
                            type="button"
                            onClick={() =>
                              askModeration(
                                team,
                                'suspend',
                                'Suspend Team',
                                `Suspend "${team.name}"? Recruitment will be closed.`,
                                'Suspend Team'
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                          >
                            <Ban className="h-3.5 w-3.5" /> Suspend
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => moderateTeamAction(team.id, 'restore')}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> Restore
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((s) => ({ ...s, open: false }))}
      />
    </div>
  );
}

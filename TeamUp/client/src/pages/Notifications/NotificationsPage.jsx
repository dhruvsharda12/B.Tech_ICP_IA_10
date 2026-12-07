import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { MoreButton, PageState } from '../../components/common/PageState.jsx';
import { useNotifications } from '../../features/chat/queries.js';
import { notificationsKey } from '../../hooks/useRealtime.js';
import { api } from '../../services/api.js';
import { useMyInvites, useRespondInvite } from '../../features/teams/queries.js';
import { useSession } from '../../store/session.js';

const labels = {
  MATCH_NEW: 'New match',
  CHAT_MESSAGE: 'New message',
  TEAM_INVITE: 'Team invitation',
  INVITE_ACCEPTED: 'Invitation accepted',
  INVITE_REJECTED: 'Invitation declined',
  TEAM_UPDATED: 'Team updated',
  ANNOUNCEMENT: 'Organiser announcement',
  EVENT_JOIN_REQUEST: 'Hackathon join request',
  EVENT_JOIN_APPROVED: 'Hackathon request approved',
  EVENT_JOIN_REJECTED: 'Hackathon request rejected',
};
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function NotificationsPage() {
  const user = useSession((s) => s.user);
  const isPendingOrganiser = user?.role === 'ORGANISER' && user?.isApproved === false;
  const query = useNotifications({ enabled: !isPendingOrganiser });
  const cache = useQueryClient();
  const invitations = useMyInvites({ enabled: !isPendingOrganiser });
  const respond = useRespondInvite();
  const mark = useMutation({
    mutationFn: (id) => api('/notifications/' + (id ? id + '/read' : 'read-all'), { method: 'PATCH' }),
    onSuccess: () => cache.invalidateQueries({ queryKey: notificationsKey }),
  });

  if (isPendingOrganiser) {
    return <>
      <div className="page-title"><h1>Notifications</h1></div>
      <section className="panel notification-panel">
        <p className="muted">Your organiser account is awaiting admin approval before notifications are enabled.</p>
      </section>
    </>;
  }
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  const unread = query.data?.pages[0]?.unreadCount ?? 0;
  const pendingInvites = new Set(invitations.data?.items.map(({ id }) => id));

  return <>
    <div className="page-title">
      <h1>Notifications</h1>
      <button className="secondary" type="button" disabled={!unread || mark.isPending}
        onClick={() => mark.mutate(null)}>Mark all as read</button>
    </div>
    <section className="panel notification-panel" aria-label="Recent notifications">
      {mark.isError && <p role="alert" className="feedback">{mark.error.message}</p>}
      {respond.isError && <p role="alert" className="feedback">{respond.error.message}</p>}
      {respond.isSuccess && <p role="status" className="muted">
        {respond.variables.action === 'ACCEPT' ? 'Invitation accepted.' : 'Invitation declined.'}
      </p>}
      <PageState query={query} empty={items.length ? null : 'You’re all caught up.'}>
        <ul className="notification-list">
          {items.map((item) => <li key={item.id}>
            <div>
              <strong>{labels[item.type] ?? 'Notification'}</strong>
              {!item.readAt && <span className="unread" aria-label="Unread" />}
              {item.payload.user?.displayName && <p>{item.payload.user.displayName}</p>}
              {item.payload.teamName && <p>{item.payload.teamName}</p>}
              {typeof item.payload.message === 'string' && <p>{item.payload.message}</p>}
              <p className="muted"><time dateTime={item.createdAt}>{date.format(new Date(item.createdAt))}</time></p>
            </div>
            <div className="actions">
              {item.type === 'TEAM_INVITE' && pendingInvites.has(item.payload.inviteId) &&
                ['ACCEPT', 'DECLINE'].map((action) => <button key={action} className="secondary" type="button"
                  disabled={respond.isPending} onClick={() => respond.mutate({ inviteId: item.payload.inviteId, action })}>
                  {action === 'ACCEPT' ? 'Accept invitation' : 'Decline invitation'}
                </button>)}
              {item.type === 'EVENT_JOIN_REQUEST' && <Link to={'/org/events/' + item.payload.eventId}>Review requests</Link>}
              {['EVENT_JOIN_APPROVED', 'EVENT_JOIN_REJECTED'].includes(item.type) && <Link to={'/events/' + item.payload.eventId}>View hackathon</Link>}
              {item.payload.matchId && <Link to={'/chat/' + item.payload.matchId}>Open conversation</Link>}
              {!item.readAt && <button className="secondary" type="button" disabled={mark.isPending}
                onClick={() => mark.mutate(item.id)}>Mark as read</button>}
            </div>
          </li>)}
        </ul>
        <MoreButton query={query}>Load older notifications</MoreButton>
      </PageState>
    </section>
  </>;
}

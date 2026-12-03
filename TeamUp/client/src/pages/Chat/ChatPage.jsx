import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import Conversation from '../../components/chat/Conversation.jsx';
import { MoreButton, PageState } from '../../components/common/PageState.jsx';
import { useConversation, useConversations } from '../../features/chat/queries.js';
import { conversationKey, conversationsKey, messagesKey, notificationsKey } from '../../hooks/useRealtime.js';
import { useSession } from '../../store/session.js';

export default function ChatPage({ inviteToTeam }) {
  const { matchId } = useParams();
  const { status } = useOutletContext();
  const session = useSession((state) => state.user);
  const list = useConversations();
  const selection = useConversation(matchId);
  const cache = useQueryClient();
  const navigate = useNavigate();
  const conversations = list.data?.pages.flatMap((page) => page.items) ?? [];
  const showPreview = list.isSuccess && !conversations.length && !list.hasNextPage;

  function onBlocked() {
    navigate('/chat', { replace: true });
    void cache.resetQueries({ queryKey: messagesKey(matchId), exact: true });
    void cache.resetQueries({ queryKey: conversationKey(matchId), exact: true });
    void cache.invalidateQueries({ queryKey: conversationsKey });
    void cache.invalidateQueries({ queryKey: notificationsKey });
  }

  return <>
    <h1>Messages</h1>
    <div className="chat-grid">
      <aside className="panel inbox" aria-label="Conversations">
        <h2>Conversations</h2>
        <PageState query={list} empty={!conversations.length && !list.hasNextPage ? 'Your matches will appear here.' : null}>
          <ul className="conversations">
            {conversations.map(({ matchId: id, peer, lastMessage, unreadCount }) => <li key={id}>
              <Link to={'/chat/' + id} aria-current={id === matchId ? 'page' : undefined}>
                <span className="avatar" aria-hidden="true">{peer.displayName.slice(0, 1).toUpperCase()}</span>
                <span className="conversation-preview">
                  <strong>{peer.displayName}</strong>
                  <span>{lastMessage?.text ?? 'Start a conversation'}</span>
                </span>
                {unreadCount > 0 && <span className="badge" aria-label={unreadCount + ' unread messages'}>{unreadCount}</span>}
              </Link>
            </li>)}
          </ul>
          <MoreButton query={list}>Load more conversations</MoreButton>
        </PageState>
      </aside>
      {matchId && selection.isSuccess
        ? <Conversation key={matchId} conversation={selection.data} user={session}
          status={status} inviteToTeam={inviteToTeam} onBlocked={onBlocked} />
        : <section className="panel empty-conversation">
          {matchId ? <PageState query={selection} /> : showPreview ? <div className="w-full max-w-md grid gap-4 p-5 text-left">
            <div><p className="text-xs font-bold uppercase tracking-wide text-indigo-700">Sample conversation · preview only</p><h2 className="text-xl font-extrabold mt-1">Your next team starts here</h2><p className="muted text-sm">This is an example, not a real message or unread notification.</p></div>
            <div className="rounded-xl bg-slate-100 p-3 text-sm"><strong>Example teammate</strong><p>Hey! I’m building an AI project. Would you like to team up?</p></div>
            <div className="rounded-xl bg-indigo-50 p-3 text-sm"><strong>Example reply</strong><p>Absolutely! Let’s discuss our roles and project idea.</p></div>
            <Link className="primary" to="/events">Find real teammates →</Link>
          </div> : <p className="muted">Choose a conversation to start chatting.</p>}
        </section>}
    </div>
  </>;
}

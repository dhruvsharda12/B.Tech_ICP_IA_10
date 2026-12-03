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
          {matchId ? <PageState query={selection} /> : <p className="muted">Choose a conversation to start chatting.</p>}
        </section>}
    </div>
  </>;
}

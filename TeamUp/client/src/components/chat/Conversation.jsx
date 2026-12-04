import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import { conversationsKey, messagesKey } from '../../hooks/useRealtime.js';
import { useMessages } from '../../features/chat/queries.js';
import { emitRealtime, socket } from '../../services/socket.js';
import { MoreButton, PageState } from '../common/PageState.jsx';
import SafetyDialog from './SafetyDialog.jsx';
import InviteToTeamModal from '../teams/InviteToTeamModal.jsx';

const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

function useRoom(matchId, status, peerId) {
  const cache = useQueryClient();
  const [room, setRoom] = useState({ joined: false, error: '' });
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    if (status !== 'online') return undefined;
    let active = true;
    let timer;
    const showTyping = (event) => {
      if (event.matchId !== matchId || event.userId !== peerId) return;
      clearTimeout(timer);
      setTyping(true);
      timer = setTimeout(() => setTyping(false), 2600);
    };
    emitRealtime('match:join', { matchId }).then(() => {
      if (active) {
        setTyping(false);
        setRoom({ joined: true, error: '' });
        void cache.invalidateQueries({ queryKey: messagesKey(matchId) });
      }
    }).catch((error) => {
      if (active) setRoom({ joined: false, error: error.message });
    });
    socket.on('chat:typing', showTyping);
    return () => {
      active = false;
      clearTimeout(timer);
      socket.off('chat:typing', showTyping);
      if (socket.connected) void emitRealtime('match:leave', { matchId }).catch(() => {});
    };
  }, [status, matchId, peerId, cache]);

  return { ...room, joined: status === 'online' && room.joined, typing: status === 'online' && typing };
}

export default function Conversation({ conversation, user, status, inviteToTeam, onBlocked }) {
  const { matchId, peer } = conversation;
  const query = useMessages(matchId);
  const cache = useQueryClient();
  const { joined, typing, error: roomError } = useRoom(matchId, status, peer.id);
  const reduceMotion = useReducedMotion();
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [safety, setSafety] = useState(null);
  const [inviting, setInviting] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const retry = useRef(null);
  const typedAt = useRef(0);
  const timeline = useRef(null);
  const newest = query.data?.pages[0]?.items[0];
  const messages = query.data?.pages.flatMap((page) => page.items).reverse() ?? [];

  useEffect(() => {
    if (!joined || !newest?.id || !query.isSuccess) return undefined;
    const mark = () => {
      if (document.visibilityState !== 'visible') return;
      const current = cache.getQueryData(messagesKey(matchId));
      const unread = current?.pages.some(({ items }) =>
        items.some((message) => message.from !== user.id && !message.readBy.includes(user.id)));
      if (!unread) return;
      void emitRealtime('chat:read', { matchId, upToMessageId: newest.id }).then(() => {
        void cache.invalidateQueries({ queryKey: messagesKey(matchId) });
        void cache.invalidateQueries({ queryKey: conversationsKey });
      }).catch(() => {});
    };
    mark();
    document.addEventListener('visibilitychange', mark);
    return () => document.removeEventListener('visibilitychange', mark);
  }, [joined, matchId, user.id, newest?.id, query.isSuccess, cache]);

  useEffect(() => {
    timeline.current?.scrollTo({ top: timeline.current.scrollHeight, behavior: 'instant' });
  }, [newest?.id]);

  function changeDraft(event) {
    const value = event.target.value;
    setDraft(value);
    if (retry.current && value.trim() !== retry.current.text) retry.current = null;
    if (value.trim() && joined && Date.now() - typedAt.current > 2200) {
      typedAt.current = Date.now();
      void emitRealtime('chat:typing', { matchId }).catch(() => {});
    }
  }

  async function send(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !joined || pending) return;
    const payload = retry.current ?? { matchId, text, clientId: crypto.randomUUID() };
    retry.current = payload;
    setPending(true);
    setFeedback(null);
    try {
      await emitRealtime('chat:message', payload);
      setDraft('');
      retry.current = null;
      void cache.invalidateQueries({ queryKey: messagesKey(matchId) });
      void cache.invalidateQueries({ queryKey: conversationsKey });
    } catch (error) {
      setFeedback({ error: true, text: error.message });
    } finally {
      setPending(false);
    }
  }

  async function invite() {
    setInviting(true);
    setFeedback(null);
    try {
      await inviteToTeam({ matchId, userId: peer.id });
      setFeedback({ text: 'Team invitation sent.' });
    } catch (error) {
      setFeedback({ error: true, text: error.message });
    } finally {
      setInviting(false);
    }
  }

  const unavailable = query.error?.code === 'MATCH_UNAVAILABLE';
  return <section className="panel conversation" aria-label={'Conversation with ' + peer.displayName}>
    <div className="conversation-header">
      <div>
        <h2>{peer.displayName}</h2>
        <p className="muted">{peer.online ? 'Online' : 'Offline'}</p>
      </div>
      {!unavailable && <details className="profile-peek">
        <summary>Profile &amp; actions</summary>
        <div className="profile-peek-body">
          {peer.headline && <p className="text-sm">{peer.headline}</p>}
          {peer.roles.length > 0 && <p className="muted text-xs">{peer.roles.join(' · ')}</p>}
          <div className="actions">
            <button type="button" className="secondary" disabled={inviting}
              onClick={() => inviteToTeam ? void invite() : setShowInvite((open) => !open)}>
              {inviting ? 'Sending…' : 'Invite to team'}
            </button>
            <button type="button" className="secondary" onClick={() => setSafety('report')}>Report</button>
            <button type="button" className="secondary" onClick={() => setSafety('block')}>Block</button>
          </div>
        </div>
      </details>}
    </div>
    <div className="timeline" ref={timeline}>
      <PageState query={query} empty={messages.length ? null : 'Send a message to start the conversation.'}>
        <MoreButton query={query}>Load older messages</MoreButton>
        <ol className="message-list" aria-label="Messages">
          {messages.map((message) => {
            const mine = message.from === user.id;
            return <li key={message.id} className={mine ? 'mine' : ''}>
              <p className="bubble">{message.text}</p>
              <p className="message-meta">
                <time dateTime={message.createdAt}>{time.format(new Date(message.createdAt))}</time>
                {mine && <span>{message.readBy.includes(peer.id) ? 'Read' : 'Sent'}</span>}
              </p>
            </li>;
          })}
        </ol>
      </PageState>
    </div>
    {!unavailable && <div className="composer-region">
      {typing && <motion.p className="muted" role="status" animate={reduceMotion ? {} : { opacity: [1, 0.55, 1] }}
        transition={{ duration: 1.2, repeat: Infinity }}>{peer.displayName} is typing…</motion.p>}
      {roomError && <p role="alert" className="feedback">{roomError}</p>}
      {feedback && <p role={feedback.error ? 'alert' : 'status'} className={feedback.error ? 'feedback' : 'muted'}>
        {feedback.text}
      </p>}
      <form className="composer" onSubmit={send}>
        <label className="sr-only" htmlFor="message">Message</label>
        <textarea id="message" rows={2} maxLength={2000} value={draft} onChange={changeDraft}
          placeholder="Write a message…" disabled={pending} />
        <button className="primary" disabled={!joined || !draft.trim() || pending}>
          {pending ? 'Sending…' : 'Send'}
        </button>
      </form>
    </div>}
    {showInvite && <InviteToTeamModal target={{ userId: peer.id, displayName: peer.displayName }}
      onClose={() => setShowInvite(false)} />}
    {safety && <SafetyDialog mode={safety} peer={peer} onClose={() => setSafety(null)} onSuccess={(mode) => {
      setSafety(null);
      if (mode === 'block') onBlocked();
      else setFeedback({ text: 'Report submitted.' });
    }} />}
  </section>;
}

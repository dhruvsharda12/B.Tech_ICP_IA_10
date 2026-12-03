import { useEffect, useRef, useState } from 'react';
import { api } from '../../services/api.js';

const reasons = [
  ['HARASSMENT', 'Harassment'],
  ['SPAM', 'Spam'],
  ['INAPPROPRIATE_CONTENT', 'Inappropriate content'],
  ['IMPERSONATION', 'Impersonation'],
  ['OTHER', 'Other'],
];

export default function SafetyDialog({ mode, peer, onClose, onSuccess }) {
  const dialog = useRef(null);
  const reportAttempt = useRef(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const blocking = mode === 'block';

  useEffect(() => {
    dialog.current.showModal();
  }, []);

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError('');
    try {
      if (blocking) await api('/blocks', { method: 'POST', body: { blockedId: peer.id } });
      else {
        const reason = form.get('reason');
        const details = form.get('details');
        if (reportAttempt.current?.reason !== reason || reportAttempt.current?.details !== details) {
          reportAttempt.current = { clientId: crypto.randomUUID(), reason, details };
        }
        await api('/reports', { method: 'POST', body: { reportedId: peer.id, ...reportAttempt.current } });
      }
      onSuccess(mode);
    } catch (failure) {
      setError(failure.message);
      setPending(false);
    }
  }

  return <dialog ref={dialog} aria-labelledby="safety-title" onCancel={(event) => {
    event.preventDefault();
    if (!pending) onClose();
  }}>
    <form onSubmit={submit} className="dialog-form">
      <h2 id="safety-title">{blocking ? 'Block' : 'Report'} {peer.displayName}</h2>
      {blocking ? <p className="muted">This conversation will be closed and you’ll stop seeing each other in recommendations.</p> : <>
        <label>Reason
          <select name="reason" required defaultValue="">
            <option value="" disabled>Select a reason</option>
            {reasons.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label>Details <span className="muted">(optional)</span>
          <textarea name="details" rows={3} maxLength={1000} />
        </label>
      </>}
      {error && <p role="alert" className="feedback">{error}</p>}
      <div className="actions">
        <button type="button" className="secondary" disabled={pending} onClick={onClose}>Cancel</button>
        <button className="primary" disabled={pending}>{pending ? 'Submitting…' : blocking ? 'Block user' : 'Send report'}</button>
      </div>
    </form>
  </dialog>;
}

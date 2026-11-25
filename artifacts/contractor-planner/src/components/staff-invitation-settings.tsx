import { Mail, UserPlus } from 'lucide-react';
import { useState } from 'react';

export function StaffInvitationSettings({ isOwner }: { isOwner?: boolean }) {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  if (!isOwner) return null;

  async function invite() {
    const normalized = email.trim().toLowerCase();
    if (!normalized) {
      setError('Enter the staff member’s email address.');
      return;
    }
    setSending(true);
    setError('');
    setStatus('');
    try {
      const response = await fetch('/api/staff/invitations', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalized }),
      });
      const payload = await response.json().catch(() => null) as { error?: string; status?: string } | null;
      if (!response.ok) throw new Error(payload?.error || `Could not send invitation (${response.status}).`);
      setEmail('');
      setStatus(payload?.status === 'access_granted' ? 'Existing account granted staff access.' : 'Invitation sent.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not send invitation.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mt-4 border-t border-[#d3cbc0] pt-3">
      <div className="flex items-center gap-2">
        <UserPlus size={15} className="text-[#64743b]" />
        <span className="label-caps text-[#64743b]">Staff access</span>
      </div>
      <p className="mt-1 text-xs leading-5 text-[#786e66]">Invite a teammate to sign in and use the workbench.</p>
      <label className="mt-2 block">
        <span className="sr-only">Staff email address</span>
        <input
          data-testid="input-staff-invite-email"
          className="planner-input w-full rounded-sm px-2.5 py-2 text-sm"
          type="email"
          value={email}
          placeholder="staff@example.com"
          onChange={(event) => setEmail(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void invite(); } }}
        />
      </label>
      <button data-testid="button-send-staff-invite" type="button" className="action-primary mt-2 w-full justify-center" disabled={sending} onClick={() => void invite()}>
        <Mail size={14} /> {sending ? 'Sending invitation…' : 'Invite staff member'}
      </button>
      {error && <p role="alert" className="mt-2 text-xs text-[#a32e29]">{error}</p>}
      {status && <p role="status" className="mt-2 text-xs font-semibold text-[#236b4a]">{status}</p>}
    </div>
  );
}

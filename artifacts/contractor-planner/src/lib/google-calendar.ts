import { useCallback, useState } from 'react';

type GoogleTokenResponse = { access_token?: string; error?: string };
type GoogleTokenClient = { requestAccessToken: (options?: { prompt?: string }) => void };
type GoogleWindow = Window & { google?: { accounts?: { oauth2?: { initTokenClient: (options: { client_id: string; scope: string; callback: (response: GoogleTokenResponse) => void; error_callback?: (error: { type?: string }) => void }) => GoogleTokenClient } } } };
type GoogleWindow = Window & {
  google?: {
    accounts?: {
      oauth2?: {
        initTokenClient: (options: {
          client_id: string;
          scope: string;
          callback: (response: GoogleTokenResponse) => void;
          error_callback?: (error: { type?: string }) => void;
        }) => GoogleTokenClient;
      };
    };
  };
};

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events.owned';

function loadGoogleIdentity(): Promise<NonNullable<GoogleWindow['google']>> {
  const existing = (window as GoogleWindow).google;
  if (existing?.accounts?.oauth2) return Promise.resolve(existing);
  return new Promise((resolve, reject) => {
    const prior = document.querySelector<HTMLScriptElement>('script[data-google-identity]');
    const script = prior ?? document.createElement('script');
    const finish = () => { const google = (window as GoogleWindow).google; if (google?.accounts?.oauth2) resolve(google); else reject(new Error('Google sign-in did not finish loading.')); };
    script.addEventListener('load', finish, { once: true });
    script.addEventListener('error', () => reject(new Error('Google sign-in could not load.')), { once: true });
    if (!prior) { script.src = 'https://accounts.google.com/gsi/client'; script.async = true; script.defer = true; script.dataset.googleIdentity = 'true'; document.head.appendChild(script); }
    const finish = () => {
      const google = (window as GoogleWindow).google;
      if (google?.accounts?.oauth2) resolve(google);
      else reject(new Error('Google sign-in did not finish loading.'));
    };
    script.addEventListener('load', finish, { once: true });
    script.addEventListener('error', () => reject(new Error('Google sign-in could not load.')), { once: true });
    if (!prior) {
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.dataset.googleIdentity = 'true';
      document.head.appendChild(script);
    }
  });
}

export function useGoogleCalendar() {
  const [accessToken, setAccessToken] = useState('');
  const [status, setStatus] = useState('');
  const connect = useCallback(async () => {
    if (!clientId) { setStatus('Google Calendar needs VITE_GOOGLE_CLIENT_ID configured in Replit.'); return; }
    try {
      const google = await loadGoogleIdentity();
      const tokenClient = google.accounts!.oauth2!.initTokenClient({ client_id: clientId, scope: CALENDAR_SCOPE, callback: (response) => { if (response.error || !response.access_token) { setStatus('Google Calendar was not connected. Choose the work account and approve calendar access.'); return; } setAccessToken(response.access_token); setStatus('Connected. New appointments can be added to the selected account’s primary calendar.'); }, error_callback: () => setStatus('Google sign-in was closed or could not complete. Try again.') });
      tokenClient.requestAccessToken({ prompt: 'select_account' });
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Google sign-in could not load.'); }
  }, []);
  return { accessToken, connected: Boolean(accessToken), status, connect };
}

export async function addCountyLineJobToGoogleCalendar(accessToken: string, appointment: { title: string; start: string; end: string; location: string; description: string }): Promise<string> {
  const response = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ summary: appointment.title || 'County Line appointment', description: appointment.description, location: appointment.location, start: { dateTime: appointment.start, timeZone: 'America/Chicago' }, end: { dateTime: appointment.end, timeZone: 'America/Chicago' } }) });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.error?.message || `Google Calendar could not save the event (${response.status}).`);
    if (!clientId) {
      setStatus('Google sign-in needs a VITE_GOOGLE_CLIENT_ID configured in Replit.');
      return;
    }
    try {
      const google = await loadGoogleIdentity();
      const tokenClient = google.accounts!.oauth2!.initTokenClient({
        client_id: clientId,
        scope: CALENDAR_SCOPE,
        callback: (response) => {
          if (response.error || !response.access_token) {
            setStatus('Google Calendar was not connected. Choose your work account and approve calendar access.');
            return;
          }
          setAccessToken(response.access_token);
          setStatus('Google Calendar is connected for this session. New bookings will be added to the selected account’s primary calendar.');
        },
        error_callback: () => setStatus('Google sign-in was closed or could not complete. Try again.'),
      });
      tokenClient.requestAccessToken({ prompt: 'select_account' });
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Google sign-in could not load.');
    }
  }, []);
  return { accessToken, connected: Boolean(accessToken), status, configured: Boolean(clientId), connect };
}

function localNextDate(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  const next = new Date(year, month - 1, day + 1, 12);
  return [next.getFullYear(), String(next.getMonth() + 1).padStart(2, '0'), String(next.getDate()).padStart(2, '0')].join('-');
}

export async function addCountyLineJobToGoogleCalendar(accessToken: string, date: string): Promise<string> {
  const response = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      summary: 'County Line job',
      description: 'A job is scheduled in County Line Workdesk.',
      start: { date },
      end: { date: localNextDate(date) },
    }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.error?.message || 'Google Calendar could not save the event (' + response.status + ').');
  return typeof result?.id === 'string' ? result.id : '';
}

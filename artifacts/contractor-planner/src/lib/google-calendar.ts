import { useCallback, useRef, useState } from 'react';

type GoogleTokenResponse = { access_token?: string; error?: string };
type GoogleTokenClient = { requestAccessToken: (options?: { prompt?: string }) => void };
type GoogleWindow = Window & {
  google?: {
    accounts?: {
      oauth2?: {
        initTokenClient: (options: {
          client_id: string;
          scope: string;
          login_hint?: string;
          callback: (response: GoogleTokenResponse) => void;
          error_callback?: (error: { type?: string }) => void;
        }) => GoogleTokenClient;
      };
    };
  };
};

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
const GOOGLE_SCOPES = 'openid email https://www.googleapis.com/auth/calendar.events.owned';

function loadGoogleIdentity(): Promise<NonNullable<GoogleWindow['google']>> {
  const existing = (window as GoogleWindow).google;
  if (existing?.accounts?.oauth2) return Promise.resolve(existing);
  return new Promise((resolve, reject) => {
    const prior = document.querySelector<HTMLScriptElement>('script[data-google-identity]');
    const script = prior ?? document.createElement('script');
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
  const [email, setEmail] = useState('');
  const [connecting, setConnecting] = useState(false);
  const pending = useRef(false);
  const connect = useCallback(async (accountEmail = '') => {
    const expectedEmail = accountEmail.trim().toLowerCase();
    if (!clientId) {
      setStatus('Google Calendar needs VITE_GOOGLE_CLIENT_ID configured in Replit.');
      return;
    }
    if (pending.current) return;
    pending.current = true;
    setAccessToken('');
    setEmail('');
    setConnecting(true);
    setStatus('Choose the Google account you use for work.');
    const finish = () => { pending.current = false; setConnecting(false); };
    try {
      const google = await loadGoogleIdentity();
      const tokenClient = google.accounts!.oauth2!.initTokenClient({
        client_id: clientId,
        scope: GOOGLE_SCOPES,
        login_hint: expectedEmail || undefined,
        callback: async (response) => {
          try {
            if (response.error || !response.access_token) throw new Error('Choose your work account and approve calendar access.');
            const identity = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${response.access_token}` } });
            const account: { email?: string } = await identity.json();
            if (!identity.ok || !account.email) throw new Error('Could not verify the Google account. Connect again.');
            if (expectedEmail && account.email.toLowerCase() !== expectedEmail) {
              throw new Error(`Google returned ${account.email}. Sign in with ${expectedEmail} and try again.`);
            }
            setEmail(account.email);
            setAccessToken(response.access_token);
            setStatus('');
          } catch (error) {
            setStatus(error instanceof Error ? error.message : 'Google Calendar could not connect.');
          } finally { finish(); }
        },
        error_callback: () => { finish(); setStatus('Google sign-in was closed or could not complete. Try again or open Workdesk directly if you are in Replit Preview.'); },
      });
      tokenClient.requestAccessToken({ prompt: expectedEmail ? 'consent' : 'select_account consent' });
    } catch (error) {
      finish();
      setStatus(error instanceof Error ? error.message : 'Google sign-in could not load.');
    }
  }, []);
  return { accessToken, connected: Boolean(accessToken), status, email, connecting, configured: Boolean(clientId), connect };
}

type Appointment = { title: string; start: string; end: string; location: string; description: string };

export async function addCountyLineJobToGoogleCalendar(accessToken: string, appointment: Appointment): Promise<string>;
export async function addCountyLineJobToGoogleCalendar(accessToken: string, date: string): Promise<string>;
export async function addCountyLineJobToGoogleCalendar(accessToken: string, appointmentOrDate: Appointment | string): Promise<string> {
  const isAppointment = typeof appointmentOrDate !== 'string';
  const body = isAppointment
    ? {
        summary: appointmentOrDate.title || 'County Line appointment',
        description: appointmentOrDate.description,
        location: appointmentOrDate.location,
        start: { dateTime: appointmentOrDate.start, timeZone: 'America/Chicago' },
        end: { dateTime: appointmentOrDate.end, timeZone: 'America/Chicago' },
      }
    : {
        summary: 'County Line job',
        description: 'A job is scheduled in County Line Workdesk.',
        start: { date: appointmentOrDate },
        end: { date: localNextDate(appointmentOrDate) },
      };
  const response = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.error?.message || `Google Calendar could not save the event (${response.status}).`);
  return typeof result?.id === 'string' ? result.id : '';
}

function localNextDate(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  const next = new Date(year, month - 1, day + 1, 12);
  return [next.getFullYear(), String(next.getMonth() + 1).padStart(2, '0'), String(next.getDate()).padStart(2, '0')].join('-');
}

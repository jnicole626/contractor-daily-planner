import { useEffect, useState, type FormEvent } from 'react';
import { CalendarDays } from 'lucide-react';
import { getJobs, scheduleApprovedJob, type JobListItem } from '@/lib/operations-actions';
import { addCountyLineJobToGoogleCalendar, useGoogleCalendar } from '@/lib/google-calendar';

const date = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' });
const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const inputClass = 'planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm';
const BUSINESS_TIME_ZONE = 'America/Chicago';

function businessLocalToIso(day: string, value: string) {
  const [year, month, calendarDay] = day.split('-').map(Number);
  const [hours, minutes] = value.split(':').map(Number);
  const desired = Date.UTC(year!, month! - 1, calendarDay!, hours!, minutes!);
  let candidate = new Date(desired);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: BUSINESS_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(candidate);
    const shown = Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
    candidate = new Date(candidate.getTime() + desired - Date.UTC(shown.year, shown.month - 1, shown.day, shown.hour, shown.minute));
  }
  return candidate.toISOString();
}

export function JobSchedulePanel({ todayOnly, initialJobId, showCalendar = false, onOpenClients }: { todayOnly: boolean; initialJobId?: string; showCalendar?: boolean; onOpenClients?: () => void }) {
  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState('');
  const [day, setDay] = useState(() => date.format(new Date()));
  const [start, setStart] = useState('08:00');
  const [end, setEnd] = useState('12:00');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [calendarEvents, setCalendarEvents] = useState<Record<string, string>>({});
  const google = useGoogleCalendar();

  useEffect(() => {
    let active = true;
    void getJobs().then(({ jobs: loadedJobs }) => {
      if (!active) return;
      setJobs(loadedJobs);
      if (loadedJobs.some(({ job }) => job.id === initialJobId && job.status === 'approved')) setSelectedId(initialJobId ?? '');
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Could not load jobs.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [initialJobId]);

  const today = date.format(new Date());
  const waiting = jobs.filter(({ job }) => job.status === 'approved');
  const scheduled = jobs.filter(({ job }) => job.scheduledStart && ['scheduled', 'in_progress'].includes(job.status) && (!todayOnly || job.serviceDate === today)).sort((a, b) => (a.job.scheduledStart ?? '').localeCompare(b.job.scheduledStart ?? ''));

  async function addToCalendar(item: JobListItem) {
    if (!google.accessToken || !item.job.scheduledStart || !item.job.scheduledEnd) return;
    setError('');
    try {
      const eventId = await addCountyLineJobToGoogleCalendar(google.accessToken, {
        title: item.job.title,
        start: item.job.scheduledStart,
        end: item.job.scheduledEnd,
        location: item.propertyAddress,
        description: `${item.customerName} · ${item.job.jobNumber}`,
      });
      setCalendarEvents((current) => ({ ...current, [item.job.id]: eventId }));
      setMessage(`${item.job.jobNumber} was added to Google Calendar.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not add the appointment to Google Calendar.');
    }
  }

  async function schedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !selectedId) return;
    setError(''); setMessage(''); setSaving(true);
    try {
      const result = await scheduleApprovedJob(selectedId, businessLocalToIso(day, start), businessLocalToIso(day, end));
      const item = jobs.find(({ job }) => job.id === selectedId);
      const updated = item ? { ...item, job: result.job } : undefined;
      setJobs((current) => current.map((entry) => entry.job.id === selectedId ? { ...entry, job: result.job } : entry));
      setSelectedId('');
      setMessage(`${result.job.jobNumber} scheduled in ${BUSINESS_TIME_ZONE}.`);
      if (showCalendar && updated && google.accessToken) await addToCalendar(updated);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not schedule this job.');
    } finally { setSaving(false); }
  }

  return (
    <main className="mx-auto max-w-[1600px] p-3 pb-16 md:p-7">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4"><div><h1 className="font-display text-4xl font-bold text-[#29231f]">{todayOnly ? 'Today' : showCalendar ? 'Appointments' : 'Field Work'}</h1><p className="mt-2 text-sm text-[#786e66]">Service calls and jobs are stored in business time ({BUSINESS_TIME_ZONE}).</p></div>{showCalendar && <div className="flex flex-col items-end gap-2"><button type="button" onClick={() => void google.connect()} className="action-secondary"><CalendarDays size={15} />{google.connected ? 'Google Calendar connected' : 'Connect Google Calendar'}</button>{google.status && <span className="max-w-sm text-right text-xs text-[#786e66]">{google.status}</span>}</div>}</div>
      {error && <p role="alert" className="mb-4 rounded-sm bg-[#fdf0ee] p-3 text-sm text-[#a32e29]">{error}</p>}
      {message && <p role="status" className="mb-4 rounded-sm bg-[#f7f2ea] p-3 text-sm">{message}</p>}
      {loading ? <p>Loading jobs…</p> : <div className="grid gap-5 lg:grid-cols-2">
        {!todayOnly && <section className="workbook-page rounded-md p-5 md:p-7"><h2 className="font-display text-2xl font-bold">Ready to schedule</h2>{waiting.length === 0 ? <><p className="mt-3 text-sm leading-6">No approved jobs are waiting. Approve an estimate in <strong>Estimates</strong>, or schedule a service call directly from <strong>Clients</strong>. Then return here to place it on the appointment calendar and Google Calendar.</p>{onOpenClients && <button type="button" className="action-primary mt-4" onClick={onOpenClients}>Schedule a service call</button>}</> : <form onSubmit={schedule} className="mt-4 space-y-4"><label className="block"><span className="label-caps">Approved job</span><select required className={inputClass} value={selectedId} onChange={(event) => setSelectedId(event.target.value)}><option value="">Choose a job</option>{waiting.map(({ job, customerName }) => <option key={job.id} value={job.id}>{job.title} · {customerName} · {job.jobNumber}</option>)}</select></label><div className="grid gap-3 sm:grid-cols-3"><label><span className="label-caps">Date</span><input type="date" required className={inputClass} value={day} onChange={(event) => setDay(event.target.value)} /></label><label><span className="label-caps">Start time</span><input type="time" required className={inputClass} value={start} onChange={(event) => setStart(event.target.value)} /></label><label><span className="label-caps">End time</span><input type="time" required className={inputClass} value={end} onChange={(event) => setEnd(event.target.value)} /></label></div><button className="action-primary" disabled={saving || !selectedId}>{saving ? 'Scheduling…' : 'Schedule appointment'}</button></form>}</section>}
        <section className="workbook-page rounded-md p-5 md:p-7"><h2 className="font-display text-2xl font-bold">Scheduled appointments</h2>{scheduled.length === 0 ? <p className="mt-3 text-sm">No scheduled appointments{todayOnly ? ' today' : ''}.</p> : <ul className="mt-3 divide-y divide-[#d3cbc0]">{scheduled.map((item) => <li key={item.job.id} className="py-3"><p className="font-bold">{item.job.title} · {item.customerName}</p><p className="text-sm">{item.propertyAddress}</p><p className="text-sm">{item.job.serviceDate} · {item.job.scheduledStart && time.format(new Date(item.job.scheduledStart))}–{item.job.scheduledEnd && time.format(new Date(item.job.scheduledEnd))}</p>{showCalendar && google.connected && !calendarEvents[item.job.id] && <button type="button" className="action-secondary mt-2" onClick={() => void addToCalendar(item)}><CalendarDays size={14} /> Add to Google Calendar</button>}{calendarEvents[item.job.id] && <p className="mt-2 text-xs font-semibold text-[#236b4a]">Added to Google Calendar</p>}</li>)}</ul>}</section>
      </div>}
    </main>
  );
}

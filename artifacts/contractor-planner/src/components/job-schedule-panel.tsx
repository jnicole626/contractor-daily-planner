import { useEffect, useState, type FormEvent } from 'react';
import { getJobs, scheduleApprovedJob, type JobListItem } from '@/lib/operations-actions';

const date = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' });
const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const inputClass = 'planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm';

export function JobSchedulePanel({ todayOnly, initialJobId }: { todayOnly: boolean; initialJobId?: string }) {
  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState('');
  const [day, setDay] = useState(() => date.format(new Date()));
  const [start, setStart] = useState('08:00');
  const [end, setEnd] = useState('12:00');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    void getJobs().then(({ jobs }) => {
      if (!active) return;
      setJobs(jobs);
      if (jobs.some(({ job }) => job.id === initialJobId && job.status === 'approved')) {
        setSelectedId(initialJobId ?? '');
      }
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Could not load jobs.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [initialJobId]);

  const today = date.format(new Date());
  const waiting = jobs.filter(({ job }) => job.status === 'approved');
  const scheduled = jobs.filter(({ job }) => job.scheduledStart
    && ['scheduled', 'in_progress'].includes(job.status)
    && (!todayOnly || job.serviceDate === today))
    .sort((a, b) => (a.job.scheduledStart ?? '').localeCompare(b.job.scheduledStart ?? ''));

  async function schedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !selectedId) return;
    setError('');
    setMessage('');
    setSaving(true);
    try {
      const result = await scheduleApprovedJob(selectedId,
        new Date(`${day}T${start}`).toISOString(), new Date(`${day}T${end}`).toISOString());
      setJobs((current) => current.map((item) => item.job.id === selectedId ? { ...item, job: result.job } : item));
      setSelectedId('');
      setMessage(`${result.job.jobNumber} scheduled.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not schedule this job.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto max-w-[1600px] p-3 pb-16 md:p-7">
      <h1 className="mb-5 font-display text-4xl font-bold text-[#29231f]">{todayOnly ? 'Today' : 'Field Work'}</h1>
      {error && <p role="alert" className="mb-4 rounded-sm bg-[#fdf0ee] p-3 text-sm text-[#a32e29]">{error}</p>}
      {message && <p role="status" className="mb-4 rounded-sm bg-[#f7f2ea] p-3 text-sm">{message}</p>}
      {loading ? <p>Loading jobs…</p> : (
        <div className="grid gap-5 lg:grid-cols-2">
          {!todayOnly && <section className="workbook-page rounded-md p-5 md:p-7">
            <h2 className="font-display text-2xl font-bold">Ready to schedule</h2>
            {waiting.length === 0 ? <p className="mt-3 text-sm">No approved jobs are waiting.</p> : (
              <form onSubmit={schedule} className="mt-4 space-y-4">
                <label className="block"><span className="label-caps">Approved job</span>
                  <select required className={inputClass} value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
                    <option value="">Choose a job</option>
                    {waiting.map(({ job, customerName }) => <option key={job.id} value={job.id}>{job.title} · {customerName} · {job.jobNumber}</option>)}
                  </select>
                </label>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label><span className="label-caps">Date</span><input type="date" required className={inputClass} value={day} onChange={(event) => setDay(event.target.value)} /></label>
                  <label><span className="label-caps">Start time</span><input type="time" required className={inputClass} value={start} onChange={(event) => setStart(event.target.value)} /></label>
                  <label><span className="label-caps">End time</span><input type="time" required className={inputClass} value={end} onChange={(event) => setEnd(event.target.value)} /></label>
                </div>
                <button className="action-primary" disabled={saving || !selectedId}>{saving ? 'Scheduling…' : 'Schedule job'}</button>
              </form>
            )}
          </section>}
          <section className="workbook-page rounded-md p-5 md:p-7">
            <h2 className="font-display text-2xl font-bold">Scheduled jobs</h2>
            {scheduled.length === 0 ? <p className="mt-3 text-sm">No scheduled jobs{todayOnly ? ' today' : ''}.</p> : (
              <ul className="mt-3 divide-y divide-[#d3cbc0]">
                {scheduled.map(({ job, customerName, propertyAddress }) => (
                  <li key={job.id} className="py-3">
                    <p className="font-bold">{job.title} · {customerName}</p>
                    <p className="text-sm">{propertyAddress}</p>
                    <p className="text-sm">{job.serviceDate} · {job.scheduledStart && time.format(new Date(job.scheduledStart))}–{job.scheduledEnd && time.format(new Date(job.scheduledEnd))}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

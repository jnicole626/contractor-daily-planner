import { EmployeeAssignment } from './employees-panel';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, MapPin, Plus } from 'lucide-react';
import { cancelJob, createDirectJob, getCustomers, getJobs, rescheduleJob, scheduleApprovedJob, type CustomerRecord, type JobListItem } from '@/lib/operations-actions';
import { addCountyLineJobToGoogleCalendar, useGoogleCalendar } from '@/lib/google-calendar';

const date = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' });
const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' });
const time = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit' });
const timeInput = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Chicago', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const inputClass = 'planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm';
const BUSINESS_TIME_ZONE = 'America/Chicago';
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type CalendarCell = { day: number; value: string };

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

function dateFor(year: number, month: number, day: number) {
  return date.format(new Date(year, month, day));
}

function monthCells(cursor: Date): CalendarCell[] {
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const totalDays = new Date(year, month + 1, 0).getDate();
  const cells: CalendarCell[] = [];
  for (let index = 0; index < firstWeekday; index += 1) cells.push({ day: 0, value: '' });
  for (let day = 1; day <= totalDays; day += 1) cells.push({ day, value: dateFor(year, month, day) });
  while (cells.length % 7 !== 0) cells.push({ day: 0, value: '' });
  return cells;
}

function ScheduleActions({ job, onChanged }: { job: JobListItem['job']; onChanged: () => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [day, setDay] = useState(job.serviceDate ?? '');
  const [start, setStart] = useState(job.scheduledStart ? timeInput.format(new Date(job.scheduledStart)) : '08:00');
  const [end, setEnd] = useState(job.scheduledEnd ? timeInput.format(new Date(job.scheduledEnd)) : '12:00');

  async function change(kind: 'reschedule' | 'cancel') {
    if (busy) return;
    if (kind === 'cancel' && !window.confirm('Remove this job from the Workdesk schedule? Its records will be kept.')) return;
    setBusy(true);
    setMessage('');
    try {
      if (kind === 'cancel') await cancelJob(job.id);
      else await rescheduleJob(job.id, businessLocalToIso(day, start), businessLocalToIso(day, end));
      setEditing(false);
      await onChanged();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not update the job.'); }
    finally { setBusy(false); }
  }

  return <div className="mt-2 space-y-2">
    <div className="flex flex-wrap gap-2">
      {job.scheduledStart && <button type="button" className="action-secondary" disabled={busy} onClick={() => setEditing((open) => !open)}>{editing ? 'Close reschedule' : 'Reschedule'}</button>}
      <button type="button" className="action-secondary" disabled={busy} onClick={() => void change('cancel')}>Cancel job</button>
    </div>
    {editing && <form className="grid gap-2 sm:grid-cols-3" onSubmit={(event) => { event.preventDefault(); void change('reschedule'); }}>
      <label className="text-sm">New date<input type="date" required className={inputClass} value={day} onChange={(event) => setDay(event.target.value)} /></label>
      <label className="text-sm">New start<input type="time" required className={inputClass} value={start} onChange={(event) => setStart(event.target.value)} /></label>
      <label className="text-sm">New end<input type="time" required className={inputClass} value={end} onChange={(event) => setEnd(event.target.value)} /></label>
      <button className="action-primary sm:col-span-3" disabled={busy}>Save new schedule</button>
    </form>}
    {message && <p role="alert" className="text-sm text-[#a32e29]">{message}</p>}
  </div>;
}

export function JobSchedulePanel({ todayOnly, initialJobId, showCalendar = false, onOpenClients }: { todayOnly: boolean; initialJobId?: string; showCalendar?: boolean; onOpenClients?: () => void }) {
  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedDay, setSelectedDay] = useState(() => date.format(new Date()));
  const [monthCursor, setMonthCursor] = useState(() => new Date());
  const [start, setStart] = useState('08:00');
  const [end, setEnd] = useState('12:00');
  const [jobTitle, setJobTitle] = useState('');
  const [assignedCrew, setAssignedCrew] = useState('');
  const [jobNotes, setJobNotes] = useState('');
  const [priceType, setPriceType] = useState<'default' | 'flat' | 'hourly'>('default');
  const [price, setPrice] = useState('');
  const [calendarEmail, setCalendarEmail] = useState('');
  const [serviceType, setServiceType] = useState<'handyman' | 'lawn_care' | 'landscaping' | 'construction'>('handyman');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [calendarEvents, setCalendarEvents] = useState<Record<string, string>>({});
  const google = useGoogleCalendar();

  async function reload() {
    const [jobResult, customerResult] = await Promise.all([getJobs(), getCustomers()]);
    setJobs(jobResult.jobs);
    setCustomers(customerResult.customers);
    setSelectedCustomerId((current) => current || customerResult.customers[0]?.id || '');
    if (jobResult.jobs.some(({ job }) => job.id === initialJobId && job.status === 'approved')) setSelectedId(initialJobId ?? '');
  }

  useEffect(() => {
    let active = true;
    void reload().catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Could not load jobs and customers.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [initialJobId]);

  const today = date.format(new Date());
  const cells = useMemo(() => monthCells(monthCursor), [monthCursor]);
  const waiting = jobs.filter(({ job }) => job.status === 'approved');
  const scheduled = jobs.filter(({ job }) => job.scheduledStart && ['scheduled', 'in_progress'].includes(job.status) && (!todayOnly || job.serviceDate === today)).sort((a, b) => (a.job.scheduledStart ?? '').localeCompare(b.job.scheduledStart ?? ''));
  const selectedApprovedJob = waiting.find(({ job }) => job.id === selectedId)?.job;
  const selectedCustomer = customers.find((customer) => customer.id === selectedCustomerId);
  const selectedDayAppointments = scheduled.filter(({ job }) => job.serviceDate === selectedDay);

  async function addToCalendar(item: Pick<JobListItem, 'customerName' | 'propertyAddress'> & { job: Pick<JobListItem['job'], 'id' | 'title' | 'jobNumber' | 'scheduledStart' | 'scheduledEnd'> }) {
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
      setCalendarEvents((current) => ({ ...current, [`${google.email}:${item.job.id}`]: eventId }));
      setMessage(`${item.job.jobNumber} was added to Google Calendar.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not add the appointment to Google Calendar.');
    }
  }

  async function scheduleApproved(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !selectedId) return;
    setError(''); setMessage(''); setSaving(true);
    try {
      const result = await scheduleApprovedJob(selectedId, businessLocalToIso(selectedDay, start), businessLocalToIso(selectedDay, end), assignedCrew || undefined);
      await reload();
      setSelectedId('');
      setMessage(`${result.job.jobNumber} scheduled for ${selectedDay}.`);
      const item = jobs.find(({ job }) => job.id === selectedId);
      if (showCalendar && item && google.accessToken) await addToCalendar({ ...item, job: result.job });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not schedule this job.');
    } finally { setSaving(false); }
  }

  async function addAppointment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !selectedCustomer || !jobTitle.trim()) return;
    const property = selectedCustomer.properties[0];
    if (!property) { setError('Add a service address to this customer before scheduling.'); return; }
    const priceCents = priceType === 'default' ? null : Math.round(Number(price) * 100);
    if (priceCents !== null && (!Number.isFinite(priceCents) || priceCents < 1 || priceCents > 1_000_000_000)) {
      setError('Enter a price between $0.01 and $10,000,000.');
      return;
    }
    setError(''); setMessage(''); setSaving(true);
    try {
      const startIso = businessLocalToIso(selectedDay, start);
      const endIso = businessLocalToIso(selectedDay, end);
      const result = await createDirectJob({
        customerId: selectedCustomer.id,
        propertyId: property.id,
        serviceType,
        title: jobTitle.trim(),
        description: jobNotes.trim(),
        fixedPriceCents: priceType === 'flat' ? priceCents : null,
        hourlyRateCents: priceType === 'hourly' ? priceCents : null,
        serviceDate: selectedDay,
        scheduledStart: startIso,
        scheduledEnd: endIso,
        assignedCrew,
        dispatchNotes: '',
        internalNotes: '',
        status: 'scheduled',
      });
      setMessage(`${result.job.jobNumber} added to Appointments.`);
      setJobTitle(''); setJobNotes(''); setPrice(''); setPriceType('default');
      await reload();
      if (google.accessToken) {
        await addToCalendar({
          job: { ...result.job, scheduledStart: startIso, scheduledEnd: endIso },
          customerName: selectedCustomer.name,
          propertyAddress: property.addressLine1,
        });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not add the appointment.');
    } finally { setSaving(false); }
  }

  return (
    <main className="mx-auto max-w-[1600px] p-3 pb-16 md:p-7">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4"><div><h1 className="font-display text-4xl font-bold text-[#29231f]">{todayOnly ? 'Today' : showCalendar ? 'Appointments' : 'Field Work'}</h1><p className="mt-2 text-sm text-[#786e66]">Click a day to schedule service calls and jobs in business time ({BUSINESS_TIME_ZONE}).{showCalendar && ' Update any events already sent to Google in Google Calendar.'}</p></div>{showCalendar && <form className="flex flex-col gap-2" onSubmit={(event) => { event.preventDefault(); void google.connect(calendarEmail); }}><label className="block"><span className="label-caps">Google Calendar email</span><input type="email" className={inputClass} value={calendarEmail} onChange={(event) => setCalendarEmail(event.target.value)} placeholder="Your work Google account" /></label><button type="submit" disabled={google.connecting} className="action-secondary"><CalendarDays size={15} />{google.connecting ? 'Connecting…' : google.connected ? 'Switch Google account' : 'Connect Google Calendar'}</button>{google.email && <span className="max-w-sm text-right text-xs text-[#786e66]">Connected as {google.email}</span>}{google.status && <span className="max-w-sm text-right text-xs text-[#786e66]">{google.status}</span>}</form>}</div>
      {error && <p role="alert" className="mb-4 rounded-sm bg-[#fdf0ee] p-3 text-sm text-[#a32e29]">{error}</p>}
      {message && <p role="status" className="mb-4 rounded-sm bg-[#f7f2ea] p-3 text-sm">{message}</p>}
      {loading ? <p>Loading calendar…</p> : showCalendar ? <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,0.7fr)]">
        <section className="workbook-page rounded-md p-4 md:p-6"><div className="mb-4 flex items-center justify-between"><button type="button" className="icon-button" aria-label="Previous month" onClick={() => setMonthCursor((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))}><ChevronLeft size={18} /></button><h2 className="font-display text-2xl font-bold">{monthLabel.format(monthCursor)}</h2><button type="button" className="icon-button" aria-label="Next month" onClick={() => setMonthCursor((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))}><ChevronRight size={18} /></button></div><div className="grid grid-cols-7 border-l border-t border-[#d3cbc0]">{weekdays.map((weekday) => <div key={weekday} className="border-b border-r border-[#d3cbc0] bg-[#e7e0d6] px-2 py-2 text-center font-mono text-[10px] uppercase tracking-wider text-[#786e66]">{weekday}</div>)}{cells.map((cell, index) => { const dayJobs = cell.value ? scheduled.filter(({ job }) => job.serviceDate === cell.value) : []; return <button key={`${cell.value}-${index}`} type="button" disabled={!cell.value} onClick={() => cell.value && setSelectedDay(cell.value)} className={`min-h-24 border-b border-r border-[#d3cbc0] p-2 text-left align-top transition-colors ${!cell.value ? 'cursor-default bg-[#eee8df]/60' : selectedDay === cell.value ? 'bg-[#eef2e6] ring-2 ring-inset ring-[#64743b]' : 'bg-white/60 hover:bg-[#f4eee5]'}`}><span className={`font-mono text-xs ${cell.value === today ? 'rounded-full bg-[#64743b] px-1.5 py-0.5 font-bold text-white' : 'text-[#786e66]'}`}>{cell.day || ''}</span>{dayJobs.slice(0, 3).map(({ job, customerName }) => <span key={job.id} className="mt-1 block truncate rounded-sm bg-[#64743b] px-1.5 py-1 text-[10px] font-bold text-white">{job.title}<br /><span className="font-normal">{customerName}</span></span>)}{dayJobs.length > 3 && <span className="mt-1 block text-[10px] text-[#786e66]">+{dayJobs.length - 3} more</span>}</button>; })}</div></section>
        <section className="workbook-page rounded-md p-5 md:p-6"><div className="label-caps text-[#64743b]">{selectedDay}</div><h2 className="mt-1 font-display text-2xl font-bold">Add appointment</h2><form onSubmit={addAppointment} className="mt-4 space-y-3"><label className="block"><span className="label-caps">Customer</span><select required className={inputClass} value={selectedCustomerId} onChange={(event) => setSelectedCustomerId(event.target.value)}><option value="">Choose a customer</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}</select></label><label className="block"><span className="label-caps">Job or service call</span><input required className={inputClass} value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} placeholder="Service call, repair, or lawn visit" /></label><label className="block"><span className="label-caps">Service type</span><select className={inputClass} value={serviceType} onChange={(event) => setServiceType(event.target.value as typeof serviceType)}><option value="handyman">Handyman</option><option value="lawn_care">Lawn care</option><option value="landscaping">Landscaping</option><option value="construction">Contract labor</option></select></label><div className="grid grid-cols-2 gap-3"><label><span className="label-caps">Start</span><input type="time" required className={inputClass} value={start} onChange={(event) => setStart(event.target.value)} /></label><label><span className="label-caps">End</span><input type="time" required className={inputClass} value={end} onChange={(event) => setEnd(event.target.value)} /></label></div><fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="label-caps">Job pricing</legend>
          <label className="block"><span className="label-caps">Billing method</span><select className={inputClass} value={priceType} onChange={(event) => setPriceType(event.target.value as typeof priceType)}><option value="default">Use saved customer rate, if any</option><option value="flat">Flat price</option><option value="hourly">Hourly rate</option></select></label>
          {priceType !== 'default' && <label className="block"><span className="label-caps">{priceType === 'flat' ? 'Flat price ($)' : 'Hourly rate ($)'}</span><input required type="number" min="0.01" max="10000000" step="0.01" className={inputClass} value={price} onChange={(event) => setPrice(event.target.value)} /></label>}
        </fieldset><label className="block"><span className="label-caps">Notes</span><textarea className={`${inputClass} resize-none`} rows={3} value={jobNotes} onChange={(event) => setJobNotes(event.target.value)} placeholder="Access notes or job details" /></label><EmployeeAssignment value={assignedCrew} onChange={setAssignedCrew} className={inputClass} /><button type="submit" className="action-primary w-full justify-center" disabled={saving || !selectedCustomer}>{saving ? 'Saving appointment…' : <><Plus size={15} /> Add job to this day</>}</button></form><div className="mt-5 border-t border-[#d3cbc0] pt-4"><div className="label-caps">Appointments on this day</div>{selectedDayAppointments.length === 0 ? <p className="mt-2 text-sm text-[#786e66]">No appointments yet.</p> : <ul className="mt-2 space-y-2">{selectedDayAppointments.map((item) => <li key={item.job.id} className="rounded-sm border border-[#d3cbc0] bg-white/60 p-2"><p className="font-bold">{item.job.title}</p><p className="text-xs text-[#786e66]">{item.customerName} · {item.job.scheduledStart && time.format(new Date(item.job.scheduledStart))}–{item.job.scheduledEnd && time.format(new Date(item.job.scheduledEnd))}</p><p className="mt-1 flex items-center gap-1 text-xs text-[#786e66]"><MapPin size={12} />{item.propertyAddress}</p><ScheduleActions key={item.job.scheduledStart} job={item.job} onChanged={reload} />{google.connected && !calendarEvents[`${google.email}:${item.job.id}`] && <button type="button" className="action-secondary mt-2" onClick={() => void addToCalendar(item)}><CalendarDays size={13} /> Add to Google Calendar</button>}</li>)}</ul>}</div></section>
      </div> : <div className="grid gap-5 lg:grid-cols-2">{!todayOnly && <section className="workbook-page rounded-md p-5 md:p-7"><h2 className="font-display text-2xl font-bold">Ready to schedule</h2>{waiting.length === 0 ? <><p className="mt-3 text-sm leading-6">No approved jobs are waiting. Open Appointments to click a day and add a job, or approve an estimate first.</p>{onOpenClients && <button type="button" className="action-primary mt-4" onClick={onOpenClients}>Schedule a service call</button>}</> : <form onSubmit={scheduleApproved} className="mt-4 space-y-4"><label className="block"><span className="label-caps">Approved job</span><select required className={inputClass} value={selectedId} onChange={(event) => setSelectedId(event.target.value)}><option value="">Choose a job</option>{waiting.map(({ job, customerName }) => <option key={job.id} value={job.id}>{job.title} · {customerName} · {job.jobNumber}</option>)}</select></label><div className="grid gap-3 sm:grid-cols-3"><label><span className="label-caps">Date</span><input type="date" required className={inputClass} value={selectedDay} onChange={(event) => setSelectedDay(event.target.value)} /></label><label><span className="label-caps">Start time</span><input type="time" required className={inputClass} value={start} onChange={(event) => setStart(event.target.value)} /></label><label><span className="label-caps">End time</span><input type="time" required className={inputClass} value={end} onChange={(event) => setEnd(event.target.value)} /></label></div><EmployeeAssignment value={assignedCrew} onChange={setAssignedCrew} className={inputClass} /><button className="action-primary" disabled={saving || !selectedId}>{saving ? 'Scheduling…' : 'Schedule appointment'}</button></form>}{selectedApprovedJob && <ScheduleActions key={selectedApprovedJob.id} job={selectedApprovedJob} onChanged={reload} />}</section>}<section className="workbook-page rounded-md p-5 md:p-7"><h2 className="font-display text-2xl font-bold">Scheduled appointments</h2>{scheduled.length === 0 ? <p className="mt-3 text-sm">No scheduled appointments{todayOnly ? ' today' : ''}.</p> : <ul className="mt-3 divide-y divide-[#d3cbc0]">{scheduled.map((item) => <li key={item.job.id} className="py-3"><p className="font-bold">{item.job.title} · {item.customerName}</p><p className="text-sm">{item.propertyAddress}</p>{item.job.assignedCrew && <p className="text-sm">Assigned to {item.job.assignedCrew}</p>}<p className="text-sm">{item.job.serviceDate} · {item.job.scheduledStart && time.format(new Date(item.job.scheduledStart))}–{item.job.scheduledEnd && time.format(new Date(item.job.scheduledEnd))}</p><ScheduleActions key={item.job.scheduledStart} job={item.job} onChanged={reload} /></li>)}</ul>}</section></div>}
    </main>
  );
}

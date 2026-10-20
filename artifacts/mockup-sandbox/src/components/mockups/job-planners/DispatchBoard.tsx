import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, CalendarDays, CheckCircle2, Clock3, MapPin, RefreshCw, Truck, UserRound, X } from "lucide-react";
import { getDispatchJobs, scheduleDispatchJob, type DispatchJob } from "@/lib/estimate-actions";
import { getTeamMembers, type TeamMember } from "@/lib/operations-actions";

const dateString = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const money = (cents: number, currency: string) => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
const prettyService = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const prettyDate = (value: string) => new Date(value).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const prettyTime = (value: string) => new Date(value).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

export function DispatchBoard() {
  const [jobs, setJobs] = useState<DispatchJob[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [selectedDate, setSelectedDate] = useState(dateString(new Date()));
  const [selectedJob, setSelectedJob] = useState<DispatchJob | null>(null);
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("10:00");
  const [assignedCrew, setAssignedCrew] = useState("");
  const [selectedTeamMemberIds, setSelectedTeamMemberIds] = useState<string[]>([]);
  const [dispatchNotes, setDispatchNotes] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage("");
    try {
      const [nextJobs, nextMembers] = await Promise.all([getDispatchJobs(), getTeamMembers()]);
      setJobs(nextJobs);
      setTeamMembers(nextMembers);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not load dispatch jobs.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const unscheduled = useMemo(() => jobs.filter((job) => (job.jobStatus === "approved" || job.jobStatus === "scheduled") && (!job.scheduledStart || !job.scheduledEnd)), [jobs]);
  const scheduled = useMemo(() => jobs
    .filter((job) => job.jobStatus === "scheduled" && job.scheduledStart && job.scheduledEnd)
    .sort((a, b) => new Date(a.scheduledStart!).getTime() - new Date(b.scheduledStart!).getTime()), [jobs]);
  const daySchedule = useMemo(() => scheduled.filter((job) => job.scheduledStart && dateString(new Date(job.scheduledStart)) === selectedDate), [scheduled, selectedDate]);
  const mapsRouteUrl = useMemo(() => {
    if (!daySchedule.length) return "";
    const locations = daySchedule.map((job) => encodeURIComponent(job.propertyAddress));
    if (locations.length === 1) return `https://www.google.com/maps/search/?api=1&query=${locations[0]}`;
    const waypoints = locations.slice(1, -1).join("%7C");
    return `https://www.google.com/maps/dir/?api=1&origin=${locations[0]}&destination=${locations.at(-1)}${waypoints ? `&waypoints=${waypoints}` : ""}`;
  }, [daySchedule]);

  const openScheduler = (job: DispatchJob) => {
    setSelectedJob(job);
    if (job.serviceDate) setSelectedDate(job.serviceDate);
    setAssignedCrew(job.assignedCrew || "");
    setSelectedTeamMemberIds(job.teamMemberIds ?? []);
    setDispatchNotes(job.dispatchNotes || job.propertyAccessNotes || "");
    setErrorMessage("");
    setSuccessMessage("");
  };

  const handleSchedule = async () => {
    if (!selectedJob) return;
    const start = new Date(`${selectedDate}T${startTime}`);
    const end = new Date(`${selectedDate}T${endTime}`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      setErrorMessage("Choose an end time later than the start time.");
      return;
    }
    setIsSaving(true);
    setErrorMessage("");
    try {
      await scheduleDispatchJob(selectedJob.jobId, {
        scheduledStart: start.toISOString(),
        scheduledEnd: end.toISOString(),
        assignedCrew: assignedCrew.trim(),
        teamMemberIds: selectedTeamMemberIds,
        dispatchNotes: dispatchNotes.trim(),
      });
      setSelectedJob(null);
      setSuccessMessage(`${selectedJob.jobNumber} added to the schedule.`);
      await refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not schedule this job.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-stone-100 text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3"><div className="rounded-xl bg-emerald-700 p-2.5 text-white"><Truck size={22} /></div><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-800">SoloStone Services</p><h1 className="text-2xl font-black tracking-tight">Schedule & dispatch</h1></div></div>
          <div className="flex items-center gap-3"><label className="text-sm font-semibold text-stone-600">Calendar date<input type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)} className="ml-2 rounded-lg border border-stone-300 px-3 py-2 text-stone-900" /></label><button type="button" onClick={() => void refresh()} className="rounded-lg border border-stone-300 p-2.5 text-stone-700 hover:bg-stone-50" aria-label="Refresh dispatch board"><RefreshCw size={17} /></button></div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,0.8fr)] lg:px-8">
        <section className="space-y-6">
          <div className="flex items-end justify-between"><div><p className="text-xs font-bold uppercase tracking-widest text-emerald-800">Approved work</p><h2 className="mt-1 text-xl font-black">Ready to schedule <span className="ml-1 rounded-full bg-emerald-100 px-2.5 py-1 text-sm text-emerald-900">{unscheduled.length}</span></h2></div></div>
          {errorMessage && !selectedJob && <p role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900"><AlertCircle size={17} />{errorMessage}</p>}
          {successMessage && <p role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"><CheckCircle2 size={17} />{successMessage}</p>}
          {isLoading ? <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-stone-500">Loading approved estimates…</div> : unscheduled.length === 0 ? <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center"><CalendarDays className="mx-auto mb-3 text-stone-400" size={28} /><h3 className="font-bold">No approved jobs waiting</h3><p className="mt-1 text-sm text-stone-500">Customer-approved fixed-price jobs will appear here for scheduling.</p></div> : (
            <div className="space-y-3">
              {unscheduled.map((job) => <article key={job.jobId} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex items-center gap-2"><span className="font-mono text-xs font-bold text-stone-500">{job.jobNumber}</span><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-emerald-800">{prettyService(job.serviceType)}</span>{job.servicePlanId && <span className="rounded-full bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-900">Recurring visit</span>}</div><h3 className="mt-2 text-lg font-black">{job.jobTitle}</h3></div><div className="text-right"><p className="text-lg font-black text-emerald-900">{money(job.totalCents, job.currency)}</p><p className="text-xs text-stone-500">{job.servicePlanId ? "service-plan price" : "approved fixed price"}</p></div></div>
                <div className="mt-3 grid gap-2 text-sm text-stone-600 sm:grid-cols-2"><p className="flex items-center gap-2"><UserRound size={15} />{job.customerName}</p><p className="flex items-center gap-2"><MapPin size={15} />{job.propertyAddress}</p></div>
                <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-3"><p className="text-xs text-stone-500">{job.servicePlanId ? `Recurring visit · ${job.serviceDate ? prettyDate(`${job.serviceDate}T12:00:00`) : "date not set"}` : `Approved ${job.acceptedAt ? prettyDate(job.acceptedAt) : ""}`}</p><button type="button" onClick={() => openScheduler(job)} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-emerald-800">Add to calendar</button></div>
              </article>)}
            </div>
          )}

          {selectedJob && <section className="rounded-2xl border-2 border-emerald-300 bg-white p-5 shadow-lg">
            <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Schedule approved job</p><h3 className="mt-1 text-lg font-black">{selectedJob.jobTitle}</h3><p className="text-sm text-stone-500">{selectedJob.jobNumber} · {selectedJob.customerName}</p></div><button type="button" onClick={() => setSelectedJob(null)} className="rounded-lg p-2 text-stone-500 hover:bg-stone-100" aria-label="Close schedule form"><X size={18} /></button></div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">Date<input type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal" /></label>
              <div className="grid grid-cols-2 gap-2"><label className="text-sm font-semibold">Start<input type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal" /></label><label className="text-sm font-semibold">End<input type="time" value={endTime} onChange={(event) => setEndTime(event.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal" /></label></div>
              <fieldset className="sm:col-span-2"><legend className="text-sm font-semibold">Assign team members <span className="font-normal text-stone-500">(optional; 30-minute travel buffer is enforced)</span></legend>{teamMembers.filter((member) => member.status === "active").length ? <div className="mt-2 grid gap-2 rounded-lg bg-stone-50 p-3 sm:grid-cols-2">{teamMembers.filter((member) => member.status === "active").map((member) => <label key={member.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selectedTeamMemberIds.includes(member.id)} onChange={(event) => setSelectedTeamMemberIds((current) => event.target.checked ? [...current, member.id] : current.filter((id) => id !== member.id))} className="h-4 w-4 accent-emerald-700" />{member.name}{member.role ? <span className="text-stone-500">· {member.role}</span> : null}</label>)}</div> : <p className="mt-1 text-xs text-stone-500">No active team members added yet; you can still assign a crew by name below.</p>}</fieldset>
              <label className="text-sm font-semibold sm:col-span-2">Crew label (optional fallback)<input value={assignedCrew} onChange={(event) => setAssignedCrew(event.target.value)} placeholder="e.g., Jenn and Sam" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal" /></label>
              <label className="text-sm font-semibold sm:col-span-2">Dispatch notes<textarea value={dispatchNotes} onChange={(event) => setDispatchNotes(event.target.value)} rows={2} placeholder="Access instructions, materials to bring, customer notes…" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal" /></label>
            </div>
            {errorMessage && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-900">{errorMessage}</p>}
            <button type="button" disabled={isSaving} onClick={() => void handleSchedule()} className="mt-4 w-full rounded-xl bg-emerald-700 px-4 py-3 font-extrabold text-white hover:bg-emerald-800 disabled:opacity-50">{isSaving ? "Scheduling…" : "Confirm calendar entry"}</button>
          </section>}
        </section>

        <aside className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="mb-5 flex items-center gap-2"><CalendarDays size={20} className="text-emerald-700" /><div><p className="text-xs font-bold uppercase tracking-widest text-emerald-800">Calendar</p><h2 className="text-xl font-black">{new Date(`${selectedDate}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</h2></div></div>
          {mapsRouteUrl && <a href={mapsRouteUrl} target="_blank" rel="noreferrer" className="mb-4 inline-flex rounded-lg bg-blue-700 px-3 py-2 text-sm font-bold text-white hover:bg-blue-800">Open today's route in Google Maps</a>}
          {isLoading ? <p className="py-8 text-center text-sm text-stone-500">Loading schedule…</p> : daySchedule.length === 0 ? <div className="rounded-xl bg-stone-50 p-6 text-center text-sm text-stone-500">No jobs scheduled for this date.</div> : <div className="space-y-3">
            {daySchedule.map((job) => <article key={job.jobId} className="relative rounded-xl border border-stone-200 p-4 pl-5 before:absolute before:bottom-4 before:left-0 before:top-4 before:w-1 before:rounded-r before:bg-emerald-600">
              <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-800"><Clock3 size={14} />{prettyTime(job.scheduledStart!)} – {prettyTime(job.scheduledEnd!)}</p><h3 className="mt-2 font-extrabold">{job.jobTitle}</h3><p className="mt-1 text-sm text-stone-600">{job.customerName}</p><p className="mt-1 flex items-center gap-1.5 text-xs text-stone-500"><MapPin size={13} />{job.propertyAddress}</p>{job.assignedCrew && <p className="mt-2 flex items-center gap-1.5 text-xs text-stone-600"><UserRound size={13} />{job.assignedCrew}</p>}<div className="mt-3 flex justify-between border-t border-stone-100 pt-2 text-xs"><span className="font-mono text-stone-500">{job.jobNumber}</span><span className="font-bold">{money(job.totalCents, job.currency)}</span></div>
            </article>)}
          </div>}
          <p className="mt-5 rounded-lg bg-blue-50 p-3 text-xs leading-5 text-blue-950">Only jobs with a customer-approved estimate can be scheduled. Scheduling writes a calendar date and time onto the approved job record.</p>
        </aside>
      </div>
    </main>
  );
}

export default DispatchBoard;

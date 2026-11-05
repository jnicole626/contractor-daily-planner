import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertCircle, Camera, CheckCircle2, ClipboardCheck, CloudRain, Plus, ReceiptText, RefreshCw, UserPlus, X } from "lucide-react";
import {
  addJobAssignment, completeJob, completeJobTask, createChangeOrder, createJobTask, getChangeOrders, getJob, getTeamMembers, sendChangeOrder, updateJobTask, uploadJobPhoto, weatherRescheduleJob,
  type ChangeOrder, type JobDetails, type JobPhoto, type TeamMember,
} from "@/lib/operations-actions";

interface JobOperationsProps { jobId: string; }
const money = (cents: number, currency: string) => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
const pretty = (value: string | null) => value ? new Date(value).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }) : "Not scheduled";
const localDateTime = (value: string | null) => { if (!value) return ""; const date = new Date(value); const offset = date.getTimezoneOffset() * 60_000; return new Date(date.getTime() - offset).toISOString().slice(0, 16); };
const publicPhotoUrl = (jobId: string, photoId: string) => `/api/jobs/${encodeURIComponent(jobId)}/photos/${encodeURIComponent(photoId)}/content`;

export function JobOperations({ jobId }: JobOperationsProps) {
  const [details, setDetails] = useState<JobDetails | null>(null);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [orders, setOrders] = useState<ChangeOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [assignmentId, setAssignmentId] = useState("");
  const [assignmentRole, setAssignmentRole] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPhase, setPhotoPhase] = useState<JobPhoto["phase"]>("before");
  const [photoCaption, setPhotoCaption] = useState("");
  const [rescheduleStart, setRescheduleStart] = useState("");
  const [rescheduleEnd, setRescheduleEnd] = useState("");
  const [weatherReason, setWeatherReason] = useState("");
  const [completionNotes, setCompletionNotes] = useState("");
  const [orderTitle, setOrderTitle] = useState("");
  const [orderDescription, setOrderDescription] = useState("");
  const [orderPrice, setOrderPrice] = useState("");
  const [orderCurrency, setOrderCurrency] = useState("USD");

  const load = async () => {
    setLoading(true); setError("");
    try {
      const [nextDetails, nextMembers, nextOrders] = await Promise.all([getJob(jobId), getTeamMembers(), getChangeOrders(jobId)]);
      setDetails(nextDetails); setMembers(nextMembers); setOrders(nextOrders);
      setRescheduleStart(localDateTime(nextDetails.job.scheduledStart));
      setRescheduleEnd(localDateTime(nextDetails.job.scheduledEnd));
      setOrderCurrency(nextDetails.job.currency);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load job operations."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [jobId]);

  const activeUnassigned = useMemo(() => members.filter((member) => member.status === "active" && !details?.assignments.some((assignment) => assignment.teamMember.id === member.id)), [details?.assignments, members]);
  const act = async (operation: () => Promise<void>, fallback: string) => { setWorking(true); setError(""); setSuccess(""); try { await operation(); } catch (cause) { setError(cause instanceof Error ? cause.message : fallback); } finally { setWorking(false); } };

  const createTask = (event: FormEvent<HTMLFormElement>) => void act(async () => {
    event.preventDefault(); if (!taskTitle.trim()) throw new Error("Enter a task title.");
    await createJobTask(jobId, { title: taskTitle.trim(), description: taskDescription.trim() || null, sortOrder: details?.tasks.length ?? 0, isRequired: true });
    setTaskTitle(""); setTaskDescription(""); setSuccess("Task added."); await load();
  }, "Could not add the task.");

  const assignMember = (event: FormEvent<HTMLFormElement>) => void act(async () => {
    event.preventDefault(); if (!assignmentId) throw new Error("Choose an active team member.");
    await addJobAssignment(jobId, { teamMemberId: assignmentId, role: assignmentRole.trim() });
    setAssignmentId(""); setAssignmentRole(""); setSuccess("Team member assigned."); await load();
  }, "Could not assign the team member.");

  const photoSubmit = (event: FormEvent<HTMLFormElement>) => void act(async () => {
    event.preventDefault(); if (!photoFile) throw new Error("Choose a JPEG, PNG, or WebP photo.");
    if (!["image/jpeg", "image/png", "image/webp"].includes(photoFile.type)) throw new Error("Choose a JPEG, PNG, or WebP photo.");
    await uploadJobPhoto(jobId, photoFile, { phase: photoPhase, caption: photoCaption.trim() || undefined });
    setPhotoFile(null); setPhotoCaption(""); setSuccess("Job photo uploaded."); await load();
  }, "Could not upload the job photo.");

  const reschedule = (event: FormEvent<HTMLFormElement>) => void act(async () => {
    event.preventDefault(); if (!rescheduleStart || !rescheduleEnd || !weatherReason.trim()) throw new Error("Enter new start and end times plus a weather reason.");
    await weatherRescheduleJob(jobId, { scheduledStart: new Date(rescheduleStart).toISOString(), scheduledEnd: new Date(rescheduleEnd).toISOString(), weatherDelayReason: weatherReason.trim() });
    setWeatherReason(""); setSuccess("Weather reschedule recorded."); await load();
  }, "Could not weather-reschedule this job.");

  const finishJob = () => void act(async () => {
    const result = await completeJob(jobId, { notes: completionNotes.trim() || undefined });
    setSuccess(result.alreadyCompleted ? `Job was already completed; invoice ${result.invoice.invoiceNumber} is available.` : `Job completed and draft invoice ${result.invoice.invoiceNumber} created.`);
    await load();
  }, "Could not complete the job.");

  const createOrder = (event: FormEvent<HTMLFormElement>) => void act(async () => {
    event.preventDefault(); const fixedPriceCents = Math.round(Number(orderPrice) * 100);
    if (!orderTitle.trim() || !orderDescription.trim() || !Number.isSafeInteger(fixedPriceCents) || fixedPriceCents <= 0) throw new Error("Enter a title, description, and fixed price greater than zero.");
    await createChangeOrder(jobId, { title: orderTitle.trim(), description: orderDescription.trim(), fixedPriceCents, currency: orderCurrency.trim().toUpperCase() || "USD" });
    setOrderTitle(""); setOrderDescription(""); setOrderPrice(""); setSuccess("Draft change order created."); await load();
  }, "Could not create the change order.");

  const sendOrder = (order: ChangeOrder) => void act(async () => {
    const result = await sendChangeOrder(order.id);
    setSuccess(`Change order sent for review. Approval path: ${result.approvalPath}`); await load();
  }, "Could not send the change order for review.");

  if (loading) return <main className="grid min-h-screen place-items-center bg-[#f3f1eb] p-6"><p className="text-stone-600">Loading job operations…</p></main>;
  if (!details) return <main className="grid min-h-screen place-items-center bg-[#f3f1eb] p-6"><section className="max-w-lg rounded-2xl bg-white p-7 text-center shadow-sm"><AlertCircle className="mx-auto text-red-700" /><h1 className="mt-3 text-xl font-black">Job unavailable</h1><p className="mt-2 text-stone-600">{error || "This job could not be loaded."}</p></section></main>;
  const { job, customer, property, tasks, assignments, photos, scheduleHistory } = details;

  return <main className="min-h-screen bg-[#f3f1eb] p-4 text-stone-900 sm:p-6"><div className="mx-auto max-w-6xl">
    <header className="mb-6 rounded-2xl bg-stone-900 px-5 py-5 text-white shadow-lg sm:px-7"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-200">Job operations · {job.jobNumber}</p><h1 className="mt-1 text-2xl font-black">{job.title}</h1><p className="mt-2 text-sm text-stone-300">{customer.name} · {[property.label, property.addressLine1, property.city].filter(Boolean).join(" — ")}</p></div><span className="rounded-full bg-emerald-700 px-3 py-1 text-sm font-bold">{job.status.replaceAll("_", " ")}</span></div></header>
    <div className="mb-4 flex flex-wrap items-center gap-3" aria-live="polite"><button type="button" onClick={() => void load()} disabled={loading || working} className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-stone-50 disabled:opacity-50"><RefreshCw size={15} />Refresh</button>{success && <p role="status" className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-950"><CheckCircle2 size={16} />{success}</p>}{error && <p role="alert" className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900"><AlertCircle size={16} />{error}</p>}</div>
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"><h2 className="flex items-center gap-2 text-lg font-black"><ClipboardCheck className="text-emerald-700" />Tasks</h2><div className="mt-4 space-y-2">{tasks.length === 0 ? <p className="rounded-lg bg-stone-50 p-3 text-sm text-stone-500">No job tasks yet.</p> : tasks.map((task) => <div key={task.id} className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 p-3"><div><p className={`font-semibold ${task.status === "completed" ? "line-through text-stone-500" : ""}`}>{task.title}</p>{task.description && <p className="mt-1 text-sm text-stone-600">{task.description}</p>}<p className="mt-1 text-xs font-bold uppercase tracking-wide text-stone-500">{task.status.replaceAll("_", " ")}</p></div><div className="flex shrink-0 gap-2">{task.status !== "completed" && <button type="button" disabled={working} onClick={() => void act(async () => { await completeJobTask(jobId, task.id, assignments[0]?.teamMember.id ?? null); setSuccess("Task marked complete."); await load(); }, "Could not complete the task.")} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50">Complete</button>}{task.status !== "completed" && <select aria-label={`Change status for ${task.title}`} disabled={working} value={task.status} onChange={(event) => void act(async () => { await updateJobTask(jobId, task.id, { status: event.target.value as "pending" | "in_progress" | "skipped" }); setSuccess("Task status updated."); await load(); }, "Could not update the task.")} className="rounded-lg border border-stone-300 bg-white px-2 text-xs"><option value="pending">Pending</option><option value="in_progress">In progress</option><option value="skipped">Skipped</option></select>}</div></div>)}</div><form onSubmit={createTask} className="mt-4 grid gap-2 rounded-xl bg-stone-50 p-3 sm:grid-cols-[1fr_auto]"><label className="sr-only" htmlFor="new-task-title">New task</label><input id="new-task-title" required maxLength={300} value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} className="rounded-lg border border-stone-300 px-3 py-2 text-sm" placeholder="Add a task" /><input value={taskDescription} onChange={(event) => setTaskDescription(event.target.value)} className="rounded-lg border border-stone-300 px-3 py-2 text-sm sm:col-span-2" placeholder="Optional task details" /><button disabled={working} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-stone-900 px-3 py-2 text-sm font-bold text-white disabled:opacity-50"><Plus size={15} />Add task</button></form></section>
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"><h2 className="flex items-center gap-2 text-lg font-black"><UserPlus className="text-emerald-700" />Assigned team</h2><div className="mt-4 space-y-2">{assignments.length === 0 ? <p className="rounded-lg bg-stone-50 p-3 text-sm text-stone-500">No one assigned yet.</p> : assignments.map((item) => <div key={item.assignment.id} className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 p-3"><div><p className="font-semibold">{item.teamMember.name}</p><p className="text-sm text-stone-600">{item.assignment.role || item.teamMember.role || "Team member"}</p></div><button type="button" disabled={working} onClick={() => void act(async () => { const response = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/team-members/${encodeURIComponent(item.teamMember.id)}`, { method: "DELETE", credentials: "same-origin" }); if (!response.ok) { const payload: unknown = await response.json().catch(() => null); throw new Error(payload && typeof payload === "object" && "error" in payload && typeof (payload as { error?: unknown }).error === "string" ? (payload as { error: string }).error : "Could not remove the assignment."); } setSuccess("Team member removed."); await load(); }, "Could not remove the assignment.")} className="rounded-lg p-2 text-red-700 hover:bg-red-50 disabled:opacity-50" aria-label={`Remove ${item.teamMember.name}`}><X size={17} /></button></div>)}</div><form onSubmit={assignMember} className="mt-4 grid gap-2 rounded-xl bg-stone-50 p-3 sm:grid-cols-2"><select required value={assignmentId} onChange={(event) => setAssignmentId(event.target.value)} className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Choose active member</option>{activeUnassigned.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select><input value={assignmentRole} onChange={(event) => setAssignmentRole(event.target.value)} maxLength={120} className="rounded-lg border border-stone-300 px-3 py-2 text-sm" placeholder="Assignment role (optional)" /><button disabled={working || activeUnassigned.length === 0} className="rounded-lg bg-stone-900 px-3 py-2 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2">Assign to job</button></form></section>
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm lg:col-span-2"><h2 className="flex items-center gap-2 text-lg font-black"><Camera className="text-emerald-700" />Job photos</h2><form onSubmit={photoSubmit} className="mt-4 grid gap-3 rounded-xl bg-stone-50 p-3 sm:grid-cols-4"><label className="text-sm font-semibold">Photo<input required accept="image/jpeg,image/png,image/webp" type="file" onChange={(event) => setPhotoFile(event.target.files?.[0] ?? null)} className="mt-1 block w-full text-sm font-normal" /></label><label className="text-sm font-semibold">Phase<select value={photoPhase} onChange={(event) => setPhotoPhase(event.target.value as JobPhoto["phase"])} className="mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-normal"><option value="before">Before</option><option value="progress">In progress</option><option value="after">After</option></select></label><label className="text-sm font-semibold sm:col-span-2">Caption<input value={photoCaption} onChange={(event) => setPhotoCaption(event.target.value)} maxLength={2000} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label><button disabled={working || !photoFile} className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50 sm:col-span-4">Upload private job photo</button></form><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{photos.map((photo) => <figure key={photo.id} className="overflow-hidden rounded-xl border border-stone-200"><img src={publicPhotoUrl(jobId, photo.id)} alt={photo.caption || `${photo.phase} job photo: ${photo.fileName}`} className="h-36 w-full object-cover" /><figcaption className="p-2 text-xs"><span className="font-bold capitalize">{photo.phase}</span>{photo.caption && <span> · {photo.caption}</span>}</figcaption></figure>)}</div>{photos.length === 0 && <p className="mt-4 text-sm text-stone-500">No photos uploaded.</p>}</section>
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"><h2 className="flex items-center gap-2 text-lg font-black"><CloudRain className="text-emerald-700" />Weather reschedule</h2><p className="mt-1 text-sm text-stone-600">Current schedule: {pretty(job.scheduledStart)} — {pretty(job.scheduledEnd)}</p><form onSubmit={reschedule} className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold">New start<input required type="datetime-local" value={rescheduleStart} onChange={(event) => setRescheduleStart(event.target.value)} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label><label className="text-sm font-semibold">New end<input required type="datetime-local" value={rescheduleEnd} onChange={(event) => setRescheduleEnd(event.target.value)} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label><label className="text-sm font-semibold sm:col-span-2">Weather delay reason<textarea required value={weatherReason} onChange={(event) => setWeatherReason(event.target.value)} rows={2} maxLength={2000} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label><button disabled={working} className="rounded-lg bg-stone-900 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2">Record weather reschedule</button></form>{scheduleHistory.length > 0 && <div className="mt-4 border-t border-stone-200 pt-3"><h3 className="font-bold">Schedule history</h3>{scheduleHistory.map((item) => <p key={item.id} className="mt-2 text-xs text-stone-600">{pretty(item.oldScheduledStart)} → {pretty(item.newScheduledStart)} · {item.weatherDelayReason}</p>)}</div>}</section>
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"><h2 className="flex items-center gap-2 text-lg font-black"><ReceiptText className="text-emerald-700" />Complete job</h2><p className="mt-1 text-sm text-stone-600">Completing a priced job creates a draft invoice. It includes accepted change orders in the same currency.</p><label className="mt-4 block text-sm font-semibold">Completion notes<textarea value={completionNotes} onChange={(event) => setCompletionNotes(event.target.value)} rows={3} maxLength={10000} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label><button type="button" disabled={working || job.status === "completed"} onClick={finishJob} className="mt-4 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">{job.status === "completed" ? "Job already completed" : "Complete job and create draft invoice"}</button></section>
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm lg:col-span-2"><h2 className="text-lg font-black">Change orders</h2><p className="mt-1 text-sm text-stone-600">Create fixed-price scope changes; sending creates an approval link only and does not send email.</p><form onSubmit={createOrder} className="mt-4 grid gap-3 rounded-xl bg-stone-50 p-3 sm:grid-cols-2"><label className="text-sm font-semibold">Title<input required maxLength={180} value={orderTitle} onChange={(event) => setOrderTitle(event.target.value)} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label><label className="text-sm font-semibold">Fixed price<input required min="0.01" step="0.01" type="number" value={orderPrice} onChange={(event) => setOrderPrice(event.target.value)} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label><label className="text-sm font-semibold">Currency<input required minLength={3} maxLength={3} value={orderCurrency} onChange={(event) => setOrderCurrency(event.target.value.toUpperCase())} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label><label className="text-sm font-semibold sm:col-span-2">Description<textarea required rows={2} maxLength={10000} value={orderDescription} onChange={(event) => setOrderDescription(event.target.value)} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label><button disabled={working} className="rounded-lg bg-stone-900 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2">Create draft change order</button></form><div className="mt-4 space-y-2">{orders.length === 0 ? <p className="text-sm text-stone-500">No change orders.</p> : orders.map((order) => <div key={order.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 p-3"><div><p className="font-bold">{order.changeOrderNumber} · {order.title}</p><p className="text-sm text-stone-600">{money(order.fixedPriceCents, order.currency)} · {order.status}</p></div>{order.status === "draft" && <button type="button" disabled={working} onClick={() => sendOrder(order)} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">Create approval link</button>}</div>)}</div></section>
    </div>
  </div></main>;
}

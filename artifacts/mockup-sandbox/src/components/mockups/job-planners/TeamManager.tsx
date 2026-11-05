import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Edit3, Plus, RefreshCw, UsersRound } from "lucide-react";
import { createTeamMember, getTeamMembers, replaceAvailability, updateTeamMember, type AvailabilityEntry, type TeamMember, type TeamMemberInput } from "@/lib/operations-actions";

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
type MemberForm = Omit<TeamMemberInput, "availability"> & { availability: AvailabilityEntry[] };

const defaultAvailability = (): AvailabilityEntry[] => weekdays.map((_, dayOfWeek) => ({ dayOfWeek, isAvailable: dayOfWeek > 0 && dayOfWeek < 6, startTime: dayOfWeek > 0 && dayOfWeek < 6 ? "08:00" : null, endTime: dayOfWeek > 0 && dayOfWeek < 6 ? "16:00" : null }));
const emptyForm = (): MemberForm => ({ name: "", email: "", phone: "", role: "", status: "active", notes: "", availability: defaultAvailability() });
const memberForm = (member: TeamMember): MemberForm => ({ name: member.name, email: member.email ?? "", phone: member.phone ?? "", role: member.role ?? "", status: member.status, notes: member.notes ?? "", availability: weekdays.map((_, dayOfWeek) => member.availability.find((entry) => entry.dayOfWeek === dayOfWeek) ?? { dayOfWeek, isAvailable: false, startTime: null, endTime: null }) });

export function TeamManager() {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [form, setForm] = useState<MemberForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = async () => {
    setLoading(true); setError("");
    try { setMembers(await getTeamMembers()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load team members."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const updateAvailability = (dayOfWeek: number, patch: Partial<AvailabilityEntry>) => setForm((current) => ({ ...current, availability: current.availability.map((entry) => entry.dayOfWeek === dayOfWeek ? { ...entry, ...patch } : entry) }));
  const beginNew = () => { setForm(emptyForm()); setEditingId(null); setFormOpen(true); setError(""); setSuccess(""); };
  const beginEdit = (member: TeamMember) => { setForm(memberForm(member)); setEditingId(member.id); setFormOpen(true); setError(""); setSuccess(""); };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaving(true); setError(""); setSuccess("");
    const availability = form.availability.map((entry) => entry.isAvailable ? entry : { dayOfWeek: entry.dayOfWeek, isAvailable: false, startTime: null, endTime: null });
    try {
      if (!form.name.trim()) throw new Error("Enter a team member name.");
      if (availability.some((entry) => entry.isAvailable && (!entry.startTime || !entry.endTime || entry.endTime <= entry.startTime))) throw new Error("Each available day needs an end time after its start time.");
      if (editingId) {
        await updateTeamMember(editingId, { name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(), role: form.role.trim(), status: form.status, notes: form.notes.trim() });
        await replaceAvailability(editingId, availability);
        setSuccess("Team member and availability updated.");
      } else {
        await createTeamMember({ ...form, name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(), role: form.role.trim(), notes: form.notes.trim(), availability });
        setSuccess("Team member added.");
      }
      setFormOpen(false); setEditingId(null); setForm(emptyForm()); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save the team member."); }
    finally { setSaving(false); }
  };

  return <main className="min-h-screen bg-[#f3f1eb] p-4 text-stone-900 sm:p-6"><div className="mx-auto max-w-6xl">
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4 rounded-2xl bg-stone-900 px-5 py-5 text-white shadow-lg sm:px-7"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-200">Operations</p><h1 className="flex items-center gap-2 text-2xl font-black"><UsersRound />Team manager</h1><p className="mt-1 text-sm text-stone-300">Maintain contact details, active status, and weekly working hours.</p></div><button type="button" onClick={beginNew} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-extrabold hover:bg-emerald-500"><Plus size={17} />Add team member</button></header>
    <div className="mb-4 flex flex-wrap items-center gap-3" aria-live="polite"><button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-stone-50 disabled:opacity-50"><RefreshCw size={15} className={loading ? "animate-spin" : ""} />Refresh</button>{success && <p role="status" className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-950"><CheckCircle2 size={16} />{success}</p>}{error && <p role="alert" className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900"><AlertCircle size={16} />{error}</p>}</div>
    {formOpen && <section aria-labelledby="member-form-title" className="mb-6 rounded-2xl border-2 border-emerald-300 bg-white p-5 shadow-sm sm:p-6"><div className="mb-5 flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-emerald-800">{editingId ? "Edit" : "Add"}</p><h2 id="member-form-title" className="text-xl font-black">{editingId ? "Update team member" : "New team member"}</h2></div><button type="button" onClick={() => setFormOpen(false)} className="rounded-lg px-3 py-2 text-sm font-semibold text-stone-600 hover:bg-stone-100">Cancel</button></div><form onSubmit={(event) => void submit(event)} className="grid gap-4 sm:grid-cols-2">
      <label className="text-sm font-semibold">Name <span className="text-red-700">*</span><input required maxLength={180} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal" /></label>
      <label className="text-sm font-semibold">Role<input maxLength={120} value={form.role} onChange={(event) => setForm((current) => ({ ...current, role: event.target.value }))} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal" placeholder="Crew lead" /></label>
      <label className="text-sm font-semibold">Email<input type="email" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal" /></label>
      <label className="text-sm font-semibold">Phone<input value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal" /></label>
      <label className="text-sm font-semibold">Status<select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as MemberForm["status"] }))} className="mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 font-normal"><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
      <label className="text-sm font-semibold sm:col-span-2">Notes<textarea rows={2} value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal" /></label>
      <fieldset className="sm:col-span-2"><legend className="font-bold">Weekly availability</legend><p className="mt-1 text-sm text-stone-600">Choose working days and their available time windows.</p><div className="mt-3 overflow-hidden rounded-xl border border-stone-200">{form.availability.map((entry) => <div key={entry.dayOfWeek} className="grid gap-3 border-b border-stone-100 p-3 last:border-b-0 sm:grid-cols-[11rem_1fr_1fr]"><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={entry.isAvailable} onChange={(event) => updateAvailability(entry.dayOfWeek, { isAvailable: event.target.checked, startTime: event.target.checked ? (entry.startTime ?? "08:00") : null, endTime: event.target.checked ? (entry.endTime ?? "16:00") : null })} className="h-4 w-4 accent-emerald-700" />{weekdays[entry.dayOfWeek]}</label><label className="text-xs font-semibold text-stone-600">Start<input disabled={!entry.isAvailable} type="time" value={entry.startTime ?? ""} onChange={(event) => updateAvailability(entry.dayOfWeek, { startTime: event.target.value || null })} className="mt-1 block w-full rounded-md border border-stone-300 px-2 py-1.5 text-sm disabled:bg-stone-100" /></label><label className="text-xs font-semibold text-stone-600">End<input disabled={!entry.isAvailable} type="time" value={entry.endTime ?? ""} onChange={(event) => updateAvailability(entry.dayOfWeek, { endTime: event.target.value || null })} className="mt-1 block w-full rounded-md border border-stone-300 px-2 py-1.5 text-sm disabled:bg-stone-100" /></label></div>)}</div></fieldset>
      <div className="sm:col-span-2"><button type="submit" disabled={saving} className="rounded-xl bg-emerald-700 px-5 py-3 font-extrabold text-white hover:bg-emerald-800 disabled:opacity-50">{saving ? "Saving…" : editingId ? "Save team member" : "Add team member"}</button></div>
    </form></section>}
    <section aria-labelledby="member-list-title" className="rounded-2xl border border-stone-200 bg-white shadow-sm"><div className="border-b border-stone-200 px-5 py-4"><h2 id="member-list-title" className="font-black">Team members</h2></div>{loading ? <p className="p-8 text-center text-sm text-stone-500">Loading team members…</p> : members.length === 0 ? <p className="p-8 text-center text-sm text-stone-500">No team members yet.</p> : <div className="grid divide-y divide-stone-200 md:grid-cols-2 md:divide-x md:divide-y-0">{members.map((member) => <article key={member.id} className="p-5"><div className="flex items-start justify-between gap-3"><div><h3 className="font-extrabold">{member.name}</h3><p className="mt-1 text-sm text-stone-600">{member.role || "No role set"}</p></div><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${member.status === "active" ? "bg-emerald-100 text-emerald-900" : "bg-stone-100 text-stone-700"}`}>{member.status}</span></div><p className="mt-3 text-sm text-stone-600">{[member.email, member.phone].filter(Boolean).join(" · ") || "No contact details"}</p><p className="mt-3 text-xs text-stone-500">{member.availability.filter((item) => item.isAvailable).map((item) => weekdays[item.dayOfWeek]?.slice(0, 3)).join(", ") || "No availability set"}</p><button type="button" onClick={() => beginEdit(member)} className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-2 text-sm font-semibold hover:bg-stone-50"><Edit3 size={15} />Edit member</button></article>)}</div>}</section>
  </div></main>;
}

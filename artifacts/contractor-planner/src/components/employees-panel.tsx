import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getEmployees, saveEmployee, type Employee } from '@/lib/operations-actions';

const rosterKey = ['employees'] as const;
const emptyRecord: Omit<Employee, 'id'> = { name: '', email: '', phone: '', role: '', startDate: null, status: 'active' };
const fieldClass = 'planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm';

export function useEmployeeRoster() {
  return useQuery({ queryKey: rosterKey, queryFn: getEmployees });
}

export function EmployeeAssignment({ value, onChange, className }: { value: string; onChange: (name: string) => void; className: string }) {
  const roster = useEmployeeRoster();
  const employees = roster.data?.teamMembers.filter((employee) => employee.status === 'active') ?? [];
  return (
    <label className="block">
      <span className="label-caps">Assign employee</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} className={className} disabled={roster.isPending || roster.isError}>
        <option value="">Unassigned</option>
        {employees.map((employee) => <option key={employee.id} value={employee.name}>{employee.name}{employee.role ? ` · ${employee.role}` : ''}</option>)}
      </select>
      {roster.isError && <span className="text-sm text-[#a32e29]">Could not load employees.</span>}
    </label>
  );
}

export function EmployeesPanel() {
  const roster = useEmployeeRoster();
  const cache = useQueryClient();
  const [draft, setDraft] = useState(emptyRecord);
  const [editingId, setEditingId] = useState<string>();
  const [message, setMessage] = useState('');
  const save = useMutation({
    mutationFn: ({ employee, id }: { employee: Omit<Employee, 'id'>; id?: string }) => saveEmployee(employee, id),
    onSuccess: async ({ teamMember }) => {
      await cache.invalidateQueries({ queryKey: rosterKey });
      setDraft(emptyRecord);
      setEditingId(undefined);
      setMessage(`Saved ${teamMember.name}.`);
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending || !draft.name.trim()) return;
    setMessage('');
    save.mutate({ employee: { ...draft, name: draft.name.trim() }, id: editingId });
  }

  function edit(id?: string, employee = emptyRecord) {
    setEditingId(id);
    setDraft(employee);
    setMessage('');
    save.reset();
  }

  const fields = [
    { key: 'name', label: 'Full name', type: 'text', maxLength: 180 },
    { key: 'email', label: 'Email', type: 'email', maxLength: 254 },
    { key: 'phone', label: 'Phone', type: 'tel', maxLength: 80 },
    { key: 'role', label: 'Role', type: 'text', maxLength: 120 },
  ] as const;

  return (
    <main className="mx-auto max-w-[1600px] p-3 pb-16 md:p-7">
      <h1 className="mb-5 font-display text-4xl font-bold md:text-6xl">Employees</h1>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className="workbook-page rounded-md p-5" aria-label="Employee roster">
          {roster.isPending && <p role="status">Loading employees…</p>}
          {roster.isError && <div><p role="alert">{roster.error.message}</p><button type="button" className="action-secondary mt-2" onClick={() => void roster.refetch()}>Retry</button></div>}
          {roster.data?.teamMembers.length === 0 && <p>No employee records yet.</p>}
          <ul className="divide-y divide-[#d3cbc0]">
            {roster.data?.teamMembers.map(({ id, name, email, phone, role, startDate, status }) => (
              <li key={id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0 break-words">
                  <p className="font-bold">{name}</p>
                  <p className="text-sm capitalize">{role && `${role} · `}{status}</p>
                  {email && <p className="text-sm">{email}</p>}
                  {phone && <p className="text-sm">{phone}</p>}
                  {startDate && <p className="text-sm">Start date {startDate}</p>}
                </div>
                <button type="button" disabled={save.isPending} className="action-secondary" aria-label={`Edit ${name}`} onClick={() => edit(id, { name, email, phone, role, startDate, status })}>Edit</button>
              </li>
            ))}
          </ul>
        </section>
        <form className="workbook-page rounded-md p-5" onSubmit={submit}>
          <h2 className="font-display text-2xl font-bold">{editingId ? 'Edit employee' : 'Add employee'}</h2>
          <fieldset disabled={save.isPending} className="mt-4 grid gap-3 sm:grid-cols-2">
            {fields.map(({ key, label, type, maxLength }) => (
              <label key={key}><span className="label-caps">{label}</span><input type={type} maxLength={maxLength} required={key === 'name'} value={draft[key] ?? ''} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} className={fieldClass} /></label>
            ))}
            <label><span className="label-caps">Start date</span><input type="date" value={draft.startDate ?? ''} onChange={(event) => setDraft({ ...draft, startDate: event.target.value || null })} className={fieldClass} /></label>
            <label><span className="label-caps">Status</span><select value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value === 'inactive' ? 'inactive' : 'active' })} className={fieldClass}><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <button className="action-primary" disabled={!draft.name.trim()}>{save.isPending ? 'Saving…' : 'Save employee'}</button>
              {editingId && <button type="button" className="action-secondary" onClick={() => edit()}>Cancel</button>}
            </div>
          </fieldset>
          {save.error && <p role="alert" className="mt-3 text-sm text-[#a32e29]">{save.error.message}</p>}
          {message && <p role="status" className="mt-3 text-sm">{message}</p>}
        </form>
      </div>
    </main>
  );
}

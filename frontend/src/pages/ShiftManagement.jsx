import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarClock, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { useScope } from '../hooks';
import Modal from '../components/ui/Modal';
import StatusBadge from '../components/ui/StatusBadge';
import { EmptyState, Field, PageHeader } from '../components/ui/misc';

const EMPTY = { name: '', branchId: '', start: '09:00', end: '17:00', breakMinutes: 30 };

export default function ShiftManagement() {
  const { role, roleKey, user } = useAuth();
  const { branches } = useData();
  const { scopeBranches } = useScope();
  const toast = useToast();
  const [shifts, setShifts] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [branchFilter, setBranchFilter] = useState('All');
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const canManage = role.canManageStaff;

  const load = useCallback(async () => {
    try {
      setError('');
      const [shiftRows, staffRows] = await Promise.all([api('/shifts'), api('/staff')]);
      setShifts(shiftRows);
      setEmployees(staffRows);
    } catch (requestError) {
      setError(requestError.message || 'Could not load shift schedules.');
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const visible = useMemo(() => shifts.filter((shift) => branchFilter === 'All' || shift.branchId === branchFilter), [shifts, branchFilter]);
  const branchName = (id) => branches.find((branch) => branch.id === id)?.name || '—';

  const save = async () => {
    if (!form) return;
    setBusy(true);
    try {
      if (!form.name.trim() || !form.branchId || !form.start || !form.end || form.start === form.end) {
        throw new Error('Enter a name, branch, and different start and end times.');
      }
      const payload = { name: form.name.trim(), branchId: form.branchId, start: form.start, end: form.end, breakMinutes: Number(form.breakMinutes) };
      await api(form.id ? `/shifts/${form.id}` : '/shifts', { method: form.id ? 'PUT' : 'POST', body: JSON.stringify(payload) });
      await load();
      toast.success(`Shift ${form.id ? 'updated' : 'created'}.`);
      setForm(null);
    } catch (requestError) {
      toast.error(requestError.message || 'Could not save shift.');
    } finally { setBusy(false); }
  };

  const removeShift = async (shift) => {
    if (!window.confirm(`Delete the ${shift.name} shift at ${branchName(shift.branchId)}?`)) return;
    try {
      await api(`/shifts/${shift.id}`, { method: 'DELETE' });
      await load();
      toast.success('Shift deleted.');
    } catch (requestError) {
      toast.error(requestError.message || 'Could not delete shift.');
    }
  };

  const assign = async (employeeId, shiftId) => {
    try {
      await api(`/shifts/assignments/${employeeId}`, { method: 'PUT', body: JSON.stringify({ shiftId: shiftId || null }) });
      await load();
      toast.success(shiftId ? 'Employee shift assigned.' : 'Employee shift cleared.');
    } catch (requestError) { toast.error(requestError.message || 'Could not update shift assignment.'); }
  };

  const openNew = () => setForm({ ...EMPTY, branchId: roleKey === 'branch_manager' ? user.branchId : (scopeBranches[0]?.id || '') });

  return (
    <>
      <PageHeader title="Shift Management" subtitle="Create branch shifts and assign employees to scheduled hours"
        actions={canManage && <button className="btn-primary" onClick={openNew}><Plus size={16} /> Create shift</button>} />
      {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      {roleKey !== 'staff' && <div className="mb-4 max-w-xs"><select aria-label="Filter by branch" className="input" value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}><option value="All">All authorized branches</option>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></div>}
      {visible.length ? <div className="grid gap-4 xl:grid-cols-2">{visible.map((shift) => {
        const assigned = employees.filter((employee) => employee.shiftId === shift.id);
        const eligible = employees.filter((employee) => employee.branchId === shift.branchId && (roleKey !== 'branch_manager' || employee.role === 'Staff'));
        return <section className="card overflow-hidden" key={shift.id}>
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-5">
            <div><p className="text-sm font-semibold text-slate-500">{shift.name} shift</p><p className="mt-1 text-xl font-semibold">{shift.start} <span className="text-slate-400">→</span> {shift.end}</p>
              <p className="mt-1 text-xs text-slate-500">{branchName(shift.branchId)} · {shift.breakMinutes} min break</p></div>
            <div className="flex items-center gap-1">{canManage && <><button className="icon-btn" title="Edit shift" onClick={() => setForm({ ...shift })}><Pencil size={15} /></button><button className="icon-btn hover:!bg-red-50 hover:!text-red-600" title="Delete shift" onClick={() => removeShift(shift)}><Trash2 size={15} /></button></>}</div>
          </div>
          <div className="flex items-center justify-between px-5 py-3"><span className="inline-flex items-center gap-2 text-sm text-slate-600"><Users size={15} /> Assigned employees</span><span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-800">{assigned.length}</span></div>
          <div className="divide-y divide-slate-100">
            {eligible.map((employee) => <div key={employee.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div><p className="text-sm font-medium">{employee.name}</p><p className="text-xs text-slate-500">{employee.employeeId || employee.designation || employee.role}</p></div>
              {canManage ? <select aria-label={`Shift for ${employee.name}`} className="input max-w-52" value={employee.shiftId || ''} onChange={(event) => assign(employee.id, event.target.value)}><option value="">Unassigned</option>{shifts.filter((item) => item.branchId === employee.branchId).map((item) => <option key={item.id} value={item.id}>{item.name} · {item.start}–{item.end}</option>)}</select>
                : employee.shiftId === shift.id ? <StatusBadge status="Active" /> : <span className="text-xs text-slate-400">Not assigned</span>}
            </div>)}
            {!eligible.length && <p className="px-5 pb-5 text-sm text-slate-500">{roleKey === 'staff' ? 'This is your assigned shift.' : 'No staff in this branch.'}</p>}
          </div>
        </section>;
      })}</div> : <div className="card"><EmptyState title="No shifts configured" text={canManage ? 'Create a shift for a branch to assign staff.' : 'No shift has been assigned to your account.'} /></div>}

      <Modal open={!!form} onClose={() => setForm(null)} title={`${form?.id ? 'Edit' : 'Create'} shift`}
        footer={<><button className="btn-ghost" onClick={() => setForm(null)}>Cancel</button><button className="btn-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save shift'}</button></>}>
        {form && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Shift name"><input className="input" maxLength={80} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
          <Field label="Branch"><select className="input" disabled={roleKey === 'branch_manager'} value={form.branchId} onChange={(event) => setForm({ ...form, branchId: event.target.value })}>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field>
          <Field label="Start time"><input className="input" type="time" value={form.start} onChange={(event) => setForm({ ...form, start: event.target.value })} /></Field>
          <Field label="End time"><input className="input" type="time" value={form.end} onChange={(event) => setForm({ ...form, end: event.target.value })} /></Field>
          <Field label="Break duration (minutes)"><input className="input" type="number" min="0" max="480" value={form.breakMinutes} onChange={(event) => setForm({ ...form, breakMinutes: event.target.value })} /></Field>
        </div>}
      </Modal>
    </>
  );
}

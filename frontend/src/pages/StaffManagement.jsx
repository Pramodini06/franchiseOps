import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Eye, Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { usePagination, useScope } from '../hooks';
import { localDate } from '../people';
import Modal from '../components/ui/Modal';
import Pagination from '../components/ui/Pagination';
import StatusBadge from '../components/ui/StatusBadge';
import StatCard from '../components/ui/StatCard';
import { EmptyState, Field, PageHeader } from '../components/ui/misc';
import { PrintButton, PrintReport } from '../components/ui/PrintReport';
import ConfirmDialog from '../components/ui/ConfirmDialog';

const blankStaff = (branchId = '', employee = null) => ({
  employeeId: employee?.employeeId || '',
  name: employee?.name || '',
  email: employee?.email || '',
  phone: employee?.phone || '',
  designation: employee?.designation || '',
  joiningDate: employee?.joiningDate || localDate(),
  branchId: employee?.branchId || branchId,
  status: employee?.status === 'Inactive' ? 'Inactive' : 'Active',
  password: ''
});

export default function StaffManagement() {
  const { role, roleKey, user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const { branches } = useData();
  const { scopeBranches, ids } = useScope();
  const toast = useToast();
  const [employees, setEmployees] = useState([]);
  const [query, setQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState('All');
  const [designationFilter, setDesignationFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [form, setForm] = useState(null);
  const [profile, setProfile] = useState(null);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canManage = role.canManageStaff;

  const loadStaff = useCallback(async () => {
    try {
      setError('');
      setEmployees(await api('/staff'));
    } catch (requestError) {
      setError(requestError.message || 'Could not load staff.');
    }
  }, []);

  useEffect(() => { loadStaff(); }, [loadStaff]);
  useEffect(() => {
    if (searchParams.get('new') !== '1' || !canManage) return;
    openForm();
    const next = new URLSearchParams(searchParams);
    next.delete('new');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, canManage]);

  const roster = useMemo(() => employees
    .filter((employee) => ids.includes(employee.branchId))
    .filter((employee) => roleKey !== 'branch_manager' || employee.role === 'Staff'), [employees, ids, roleKey]);
  const designations = [...new Set(roster.map((employee) => employee.designation).filter(Boolean))].sort();
  const filtered = roster.filter((employee) => (
    (branchFilter === 'All' || employee.branchId === branchFilter)
    && (designationFilter === 'All' || employee.designation === designationFilter)
    && (statusFilter === 'All' || employee.status === statusFilter)
    && `${employee.name} ${employee.employeeId} ${employee.email} ${employee.phone}`.toLowerCase().includes(query.toLowerCase())
  ));
  const page = usePagination(filtered, 10);
  const activeCount = roster.filter((employee) => employee.status === 'Active').length;
  const branchName = (id) => branches.find((branch) => branch.id === id)?.name || '—';

  const save = async () => {
    if (!form) return;
    setBusy(true);
    try {
      const payload = { ...form, role: 'Staff' };
      if (form.employeeId.trim().length < 2 || !form.name.trim() || !form.designation.trim() || !form.joiningDate || !form.branchId) {
        throw new Error('Complete all required staff fields.');
      }
      if (!/^\S+@\S+\.\S+$/.test(form.email)) throw new Error('Enter a valid email address.');
      if (!/^\d{7,20}$/.test(form.phone)) throw new Error('Phone number must contain 7 to 20 digits.');
      if (!form.id && form.password.length < 8) throw new Error('Set an initial password of at least 8 characters.');
      if (form.password && form.password.length < 8) throw new Error('Password must contain at least 8 characters.');
      if (form.id) await api(`/staff/${form.id}`, { method: 'PUT', body: JSON.stringify(payload) });
      else await api('/staff', { method: 'POST', body: JSON.stringify(payload) });
      await loadStaff();
      toast.success(`Staff member ${form.id ? 'updated' : 'added'}.`);
      setForm(null);
    } catch (requestError) {
      toast.error(requestError.message || 'Could not save staff member.');
    } finally {
      setBusy(false);
    }
  };

  const canEditEmployee = (employee) => canManage && (roleKey !== 'branch_manager' || employee.role === 'Staff');
  const canDeactivateEmployee = (employee) => employee.status === 'Active'
    && employee.id !== user.id
    && (roleKey === 'branch_manager' ? employee.role === 'Staff' : ['super_admin', 'franchise_owner'].includes(roleKey));
  const deactivateEmployee = async () => {
    if (!removeTarget) return;
    setBusy(true);
    try {
      await api(`/staff/${removeTarget.id}`, { method: 'DELETE' });
      await loadStaff();
      toast.success(`${removeTarget.name} is now inactive; their attendance history is retained.`);
      setRemoveTarget(null);
    } catch (requestError) {
      toast.error(requestError.message || 'Could not deactivate staff member.');
    } finally {
      setBusy(false);
    }
  };
  const openForm = (employee = null) => setForm({ id: employee?.id, ...blankStaff(user.branchId !== 'all' ? user.branchId : scopeBranches[0]?.id, employee) });

  return (
    <>
      <PageHeader title={roleKey === 'staff' ? 'My Profile' : 'Staff Management'}
        subtitle={roleKey === 'staff' ? 'Your profile and branch assignment' : 'Employee profiles and branch assignments'}
        actions={<>{roleKey !== 'staff' && <PrintButton targetId="staff-directory-report" />}{canManage && <button className="btn-primary" onClick={() => openForm()}><Plus size={16} /> Add staff member</button>}</>} />

      {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      {roleKey !== 'staff' && <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard icon={Users} label="Staff records" value={roster.length} tone="brand" />
        <StatCard icon={Users} label="Active staff" value={activeCount} tone="emerald" />
        <StatCard icon={Users} label="Branches" value={new Set(roster.map((employee) => employee.branchId)).size} tone="sky" />
      </div>}

      {roleKey !== 'staff' && <div className="card mb-4 grid gap-3 border-b border-slate-100 p-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Search name, ID, email or phone" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
        <select aria-label="Filter by branch" className="input" value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}><option value="All">All branches</option>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select>
        <select aria-label="Filter by designation" className="input" value={designationFilter} onChange={(event) => setDesignationFilter(event.target.value)}><option value="All">All designations</option>{designations.map((name) => <option key={name}>{name}</option>)}</select>
        <select aria-label="Filter by employee status" className="input" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="All">All statuses</option><option>Active</option><option>Inactive</option></select>
      </div>}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto"><table className="w-full min-w-[980px]">
          <thead><tr><th className="th">Employee</th><th className="th">Employee ID</th><th className="th">Designation</th><th className="th">Branch</th><th className="th">Joining date</th><th className="th">Contact</th><th className="th">Status</th><th className="th">Actions</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{page.slice.map((employee) => <tr key={employee.id} className="hover:bg-slate-50/70">
            <td className="td"><p className="font-semibold">{employee.name}</p><p className="text-xs text-slate-500">{employee.email}</p></td>
            <td className="td font-mono text-xs">{employee.employeeId || 'Not assigned'}</td>
            <td className="td">{employee.designation || employee.role}</td>
            <td className="td">{employee.branchName || branchName(employee.branchId)}</td>
            <td className="td">{employee.joiningDate || '—'}</td>
            <td className="td">{employee.phone}</td>
            <td className="td"><StatusBadge status={employee.status} /></td>
            <td className="td"><div className="flex items-center gap-1">
              <button className="icon-btn" title="View staff profile" onClick={() => setProfile(employee)}><Eye size={16} /></button>
              {canEditEmployee(employee) && <button className="icon-btn" title="Edit staff profile" onClick={() => openForm(employee)}><Pencil size={15} /></button>}
              {canDeactivateEmployee(employee) && <button className="icon-btn hover:!bg-red-50 hover:!text-red-600" title="Deactivate staff member" onClick={() => setRemoveTarget(employee)}><Trash2 size={15} /></button>}
            </div></td>
          </tr>)}</tbody>
        </table></div>
        {!page.total && <EmptyState title="No staff records found" text={error ? 'Staff information could not be loaded.' : 'Try changing your search or filters.'} />}
        {roleKey !== 'staff' && <Pagination {...page} onChange={page.setPage} />}
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} title={`${form?.id ? 'Edit' : 'Add'} staff member`}
        subtitle="Staff accounts are shared with the existing FoodOps user and attendance records."
        footer={<><button className="btn-ghost" onClick={() => setForm(null)}>Cancel</button><button className="btn-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save staff member'}</button></>}>
        {form && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Employee ID *"><input className="input" maxLength={32} value={form.employeeId} onChange={(event) => setForm({ ...form, employeeId: event.target.value })} /></Field>
          <Field label="Full name *"><input className="input" maxLength={120} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
          <Field label="Email *"><input className="input" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></Field>
          <Field label="Phone number *"><input className="input" maxLength={20} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value.replace(/[^\d+ -]/g, '') })} /></Field>
          <Field label="Designation *"><input className="input" maxLength={80} value={form.designation} onChange={(event) => setForm({ ...form, designation: event.target.value })} /></Field>
          <Field label="Joining date *"><input className="input" type="date" value={form.joiningDate} onChange={(event) => setForm({ ...form, joiningDate: event.target.value })} /></Field>
          <Field label="Branch *"><select className="input" value={form.branchId} onChange={(event) => setForm({ ...form, branchId: event.target.value })} disabled={roleKey === 'branch_manager'}>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field>
          <Field label="Status"><select className="input" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}><option>Active</option><option>Inactive</option></select></Field>
          <Field label={form.id ? 'New password (optional)' : 'Initial password *'}><input className="input" type="password" autoComplete="new-password" minLength={8} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></Field>
        </div>}
      </Modal>

      <Modal open={!!profile} onClose={() => setProfile(null)} title={profile?.name || 'Staff profile'} subtitle={profile?.designation || profile?.role}>
        {profile && <dl className="grid gap-4 sm:grid-cols-2">
          <div><dt className="label">Employee ID</dt><dd>{profile.employeeId || 'Not assigned'}</dd></div>
          <div><dt className="label">Status</dt><dd><StatusBadge status={profile.status} /></dd></div>
          <div><dt className="label">Email</dt><dd>{profile.email}</dd></div>
          <div><dt className="label">Phone</dt><dd>{profile.phone}</dd></div>
          <div><dt className="label">Branch</dt><dd>{profile.branchName || branchName(profile.branchId)}</dd></div>
          <div><dt className="label">Joining date</dt><dd>{profile.joiningDate || '—'}</dd></div>
          <div><dt className="label">Assigned shift</dt><dd>{profile.shiftName || 'Not assigned'}</dd></div>
        </dl>}
      </Modal>

      <ConfirmDialog open={!!removeTarget} title="Deactivate staff member"
        message={`Deactivate ${removeTarget?.name || 'this employee'}? Their account access will be removed, and attendance and leave history will be retained.`}
        confirmText={busy ? 'Deactivating…' : 'Deactivate'} onConfirm={deactivateEmployee} onCancel={() => !busy && setRemoveTarget(null)} />

      <PrintReport id="staff-directory-report" title="Staff directory" subtitle={`${filtered.length} staff member(s) · ${localDate()}`} branch={branchFilter === 'All' ? 'All authorized branches' : branchName(branchFilter)}>
        <table><thead><tr><th>Name</th><th>Employee ID</th><th>Designation</th><th>Branch</th><th>Email</th><th>Phone</th><th>Joining date</th><th>Status</th></tr></thead>
          <tbody>{filtered.map((employee) => <tr key={employee.id}><td>{employee.name}</td><td>{employee.employeeId || 'Not assigned'}</td><td>{employee.designation || employee.role}</td><td>{employee.branchName || branchName(employee.branchId)}</td><td>{employee.email}</td><td>{employee.phone}</td><td>{employee.joiningDate || '—'}</td><td>{employee.status}</td></tr>)}</tbody></table>
      </PrintReport>
    </>
  );
}

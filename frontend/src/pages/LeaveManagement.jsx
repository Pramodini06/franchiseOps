import { useCallback, useEffect, useState } from 'react';
import { Check, Plus, Search, X } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { useScope } from '../hooks';
import Modal from '../components/ui/Modal';
import StatusBadge from '../components/ui/StatusBadge';
import { EmptyState, Field, PageHeader } from '../components/ui/misc';

const EMPTY = { leaveType: 'Annual leave', startDate: '', endDate: '', reason: '' };
const TYPES = ['Annual leave', 'Sick leave', 'Personal leave', 'Unpaid leave', 'Other'];

export default function LeaveManagement() {
  const { role, roleKey } = useAuth();
  const { branches } = useData();
  const { scopeBranches } = useScope();
  const toast = useToast();
  const [leaves, setLeaves] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [form, setForm] = useState(null);
  const [statusFilter, setStatusFilter] = useState('All');
  const [branchFilter, setBranchFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const canReview = role.canManageStaff;
  const isStaff = roleKey === 'staff';

  const load = useCallback(async () => {
    try { setError(''); setLeaves(await api('/leaves')); }
    catch (requestError) { setError(requestError.message || 'Could not load leave requests.'); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const visible = leaves.filter((leave) => (statusFilter === 'All' || leave.status === statusFilter)
    && (branchFilter === 'All' || leave.branchId === branchFilter)
    && `${leave.name} ${leave.employeeCode || ''} ${leave.leaveType}`.toLowerCase().includes(query.toLowerCase()));
  const branchName = (id) => branches.find((branch) => branch.id === id)?.name || '—';

  const openRequest = async () => {
    if (isStaff) { setForm({ ...EMPTY }); return; }
    try {
      const staff = (await api('/staff')).filter(e => e.status === 'Active');
      setEmployees(staff);
      setForm({ ...EMPTY, employeeId: staff[0]?.id || '' });
    } catch (e) { toast.error(e.message || 'Could not load staff.'); }
  };

  const submit = async () => {
    if (!form) return;
    setBusy(true);
    try {
      if (!isStaff && !form.employeeId) throw new Error('Choose an employee.');
      if (!form.startDate || !form.endDate || form.endDate < form.startDate || form.reason.trim().length < 3) {
        throw new Error('Provide valid leave dates and a reason.');
      }
      await api('/leaves', { method: 'POST', body: JSON.stringify({ ...form, reason: form.reason.trim() }) });
      await load();
      toast.success('Leave request submitted.');
      setForm(null);
    } catch (requestError) {
      toast.error(requestError.message || 'Could not submit leave request.');
    } finally { setBusy(false); }
  };

  const decide = async (leave, status) => {
    const action = status.toLowerCase();
    if (!window.confirm(`${status} the ${leave.leaveType} request from ${leave.name}?${status === 'Approved' ? ' Approved dates will be marked On Leave in attendance.' : ''}`)) return;
    try {
      await api(`/leaves/${leave.id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await load();
      toast.success(`Leave request ${action}.`);
    } catch (requestError) { toast.error(requestError.message || `Could not ${action} leave request.`); }
  };

  return (
    <>
      <PageHeader title={isStaff ? 'My Leave Requests' : 'Leave Management'}
        subtitle={isStaff ? 'Submit requests and track their review status' : 'Review branch requests and maintain leave history'}
        actions={(isStaff || canReview) && <button className="btn-primary" onClick={openRequest}><Plus size={16} /> Request leave</button>} />
      {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      <div className="card overflow-hidden">
        <div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-2 xl:grid-cols-3">
          <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Search employee or leave type" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
          <select aria-label="Filter by request status" className="input" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="All">All request statuses</option>{['Pending', 'Approved', 'Rejected'].map((status) => <option key={status}>{status}</option>)}</select>
          {!isStaff && <select aria-label="Filter by branch" className="input" value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}><option value="All">All branches</option>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select>}
        </div>
        <div className="overflow-x-auto"><table className="w-full min-w-[950px]">
          <thead><tr>{!isStaff && <th className="th">Employee</th>}<th className="th">Leave type</th><th className="th">Date range</th>{!isStaff && <th className="th">Branch</th>}<th className="th">Reason</th><th className="th">Status</th><th className="th">Submitted / reviewed</th>{canReview && <th className="th">Actions</th>}</tr></thead>
          <tbody className="divide-y divide-slate-100">{visible.map((leave) => <tr key={leave.id}>
            {!isStaff && <td className="td"><p className="font-medium">{leave.name}</p><p className="text-xs text-slate-500">{leave.employeeCode || 'Employee ID not assigned'}</p></td>}
            <td className="td">{leave.leaveType}</td><td className="td whitespace-nowrap">{leave.startDate} – {leave.endDate}</td>
            {!isStaff && <td className="td">{leave.branchName || branchName(leave.branchId)}</td>}
            <td className="td max-w-xs whitespace-normal">{leave.reason}</td><td className="td"><StatusBadge status={leave.status} /></td>
            <td className="td text-xs text-slate-500">{leave.reviewedAt ? `${leave.reviewerName || 'Manager'} · ${new Date(leave.reviewedAt).toLocaleDateString()}` : new Date(leave.createdAt).toLocaleDateString()}</td>
            {canReview && <td className="td">{leave.status === 'Pending' ? <div className="flex gap-1"><button className="icon-btn text-emerald-700" title="Approve leave" onClick={() => decide(leave, 'Approved')}><Check size={17} /></button><button className="icon-btn text-red-600" title="Reject leave" onClick={() => decide(leave, 'Rejected')}><X size={17} /></button></div> : <span className="text-xs text-slate-400">Reviewed</span>}</td>}
          </tr>)}</tbody>
        </table></div>
        {!visible.length && <EmptyState title="No leave requests" text="Requests will appear here after they are submitted." />}
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} title="Submit leave request"
        subtitle="The request will be sent for review."
        footer={<><button className="btn-ghost" onClick={() => setForm(null)}>Cancel</button><button className="btn-primary" disabled={busy} onClick={submit}>{busy ? 'Submitting…' : 'Submit request'}</button></>}>
        {form && <div className="grid gap-4 sm:grid-cols-2">
          {!isStaff && <Field label="Employee" className="sm:col-span-2"><select className="input" value={form.employeeId} onChange={e => setForm({ ...form, employeeId: e.target.value })}>
            <option value="">Choose employee</option>{employees.map(e => <option key={e.id} value={e.id}>{e.name} - {e.branchName || branchName(e.branchId)}</option>)}
          </select></Field>}
          <Field label="Leave type"><select className="input" value={form.leaveType} onChange={(event) => setForm({ ...form, leaveType: event.target.value })}>{TYPES.map((type) => <option key={type}>{type}</option>)}</select></Field>
          <div />
          <Field label="Start date"><input className="input" type="date" value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.target.value })} /></Field>
          <Field label="End date"><input className="input" type="date" min={form.startDate || undefined} value={form.endDate} onChange={(event) => setForm({ ...form, endDate: event.target.value })} /></Field>
          <Field label="Reason" className="sm:col-span-2"><textarea className="input min-h-28" maxLength={1000} value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} /></Field>
        </div>}
      </Modal>
    </>
  );
}

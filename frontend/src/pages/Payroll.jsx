import { useCallback, useEffect, useMemo, useState } from 'react';
import { Banknote, Download, Pencil, Printer, Users } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { useScope } from '../hooks';
import Modal from '../components/ui/Modal';
import StatCard from '../components/ui/StatCard';
import StatusBadge from '../components/ui/StatusBadge';
import { EmptyState, Field, PageHeader } from '../components/ui/misc';
import { PrintButton, PrintReport } from '../components/ui/PrintReport';

const STORAGE_KEY = 'fops_payroll_sample_v1';
const money = (value) => new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0
}).format(Number(value) || 0);

function readPayrollPreview() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return {};
  const parsed = JSON.parse(saved);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Saved payroll preview data is invalid. Clear this browser’s payroll preview data and reload.');
  }
  return parsed;
}

function sampleRecord(employee, month) {
  const isManager = employee.role === 'Branch Manager';
  return {
    employeeId: employee.id,
    employeeName: employee.name,
    employeeCode: employee.employeeId || '',
    branchId: employee.branchId,
    branchName: employee.branchName || '',
    month,
    basicSalary: isManager ? 46000 : 25000,
    allowances: isManager ? 5000 : 2500,
    deductions: 500,
    status: 'Pending',
    isSample: true
  };
}

function csvCell(value) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

export default function Payroll() {
  const { role, roleKey } = useAuth();
  const { branches } = useData();
  const { scopeBranches } = useScope();
  const toast = useToast();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [records, setRecords] = useState([]);
  const [branchFilter, setBranchFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [form, setForm] = useState(null);
  const [slip, setSlip] = useState(null);
  const [error, setError] = useState('');
  const canManage = role.canManageStaff;
  const isStaff = roleKey === 'staff';

  const load = useCallback(async () => {
    try {
      setError('');
      const staffRows = await api('/staff');
      const saved = readPayrollPreview();
      const monthRows = staffRows
        .filter((employee) => employee.status === 'Active' || saved[`${month}:${employee.id}`])
        .map((employee) => ({
          ...sampleRecord(employee, month),
          ...(saved[`${month}:${employee.id}`] || {})
        }));
      setRecords(monthRows);
    } catch (requestError) {
      setError(requestError.message || 'Could not load payroll preview.');
    }
  }, [month]);

  useEffect(() => { load(); }, [load]);

  const branchName = (id) => branches.find((branch) => branch.id === id)?.name || '—';
  const visible = useMemo(() => records
    .filter((record) => branchFilter === 'All' || record.branchId === branchFilter)
    .filter((record) => `${record.employeeName} ${record.employeeCode || ''}`.toLowerCase().includes(query.toLowerCase())),
  [records, branchFilter, query]);
  const totals = {
    pending: visible.filter((record) => record.status === 'Pending').reduce((sum, record) => sum + record.basicSalary + record.allowances - record.deductions, 0),
    paid: visible.filter((record) => record.status === 'Paid').reduce((sum, record) => sum + record.basicSalary + record.allowances - record.deductions, 0)
  };

  const persist = (record) => {
    try {
      const saved = readPayrollPreview();
      const next = { ...saved, [`${record.month}:${record.employeeId}`]: { ...record, isSample: true } };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setRecords((current) => current.map((item) => item.employeeId === record.employeeId ? record : item));
      return true;
    } catch (storageError) {
      toast.error(storageError.message || 'Could not save this payroll preview in the browser.');
      return false;
    }
  };

  const save = () => {
    if (!form) return;
    const basicSalary = Number(form.basicSalary);
    const allowances = Number(form.allowances);
    const deductions = Number(form.deductions);
    if (![basicSalary, allowances, deductions].every((value) => Number.isFinite(value) && value >= 0)) {
      toast.error('Salary, allowances and deductions must be valid non-negative amounts.');
      return;
    }
    const saved = persist({ ...form, basicSalary, allowances, deductions, isSample: true });
    if (saved) {
      toast.info('Sample payroll updated in this browser only; it is not saved to the server.');
      setForm(null);
    }
  };

  const updateStatus = (record, status) => {
    if (persist({ ...record, status })) toast.info(`Sample payroll marked ${status.toLowerCase()} in this browser only.`);
  };

  const downloadCsv = () => {
    const rows = [
      ['Employee', 'Employee ID', 'Branch', 'Month', 'Basic salary (INR)', 'Allowances (INR)', 'Deductions (INR)', 'Net salary (INR)', 'Status'],
      ...visible.map((record) => [
        record.employeeName, record.employeeCode, record.branchName || branchName(record.branchId), record.month,
        record.basicSalary, record.allowances, record.deductions,
        record.basicSalary + record.allowances - record.deductions, record.status
      ])
    ];
    const content = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `foodops-payroll-${month}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeader title={isStaff ? 'My Salary' : 'Employee Payroll'}
        subtitle={isStaff ? 'View your monthly salary preview and salary slip' : 'Monthly salary records and payment tracking'}
        actions={<>{!isStaff && <button type="button" className="btn-ghost" onClick={downloadCsv}><Download size={15} /> Export CSV</button>}
          {slip && <PrintButton targetId="payroll-slip" label="Print salary slip" />}</>} />

      <div role="note" className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <strong>Sample payroll preview.</strong> The backend does not store salary data or payroll rules. Amounts below are examples, saved only in this browser; do not enter real compensation information. Net salary is basic salary + allowances − deductions.
      </div>
      {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard icon={Users} label="Employees in view" value={visible.length} tone="brand" />
        <StatCard icon={Banknote} label="Pending sample payroll" value={money(totals.pending)} tone="amber" />
        <StatCard icon={Banknote} label="Paid sample payroll" value={money(totals.paid)} tone="emerald" />
      </div>

      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
        <Field label="Payroll month"><input className="input" type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></Field>
        {!isStaff && <Field label="Branch"><select className="input" value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}><option value="All">All authorized branches</option>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field>}
        {!isStaff && <Field label="Search employee"><input className="input" placeholder="Name or employee ID" value={query} onChange={(event) => setQuery(event.target.value)} /></Field>}
      </div>

      <section className="card overflow-hidden">
        <div className="overflow-x-auto"><table className="w-full min-w-[1000px]">
          <thead><tr><th className="th">Employee</th>{!isStaff && <th className="th">Branch</th>}<th className="th">Basic salary</th><th className="th">Allowances</th><th className="th">Deductions</th><th className="th">Net salary</th><th className="th">Status</th><th className="th">Actions</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{visible.map((record) => {
            const net = record.basicSalary + record.allowances - record.deductions;
            return <tr key={record.employeeId}>
              <td className="td"><p className="font-medium">{record.employeeName}</p><p className="text-xs text-slate-500">{record.employeeCode || 'Employee ID not assigned'}</p></td>
              {!isStaff && <td className="td">{record.branchName || branchName(record.branchId)}</td>}
              <td className="td">{money(record.basicSalary)}</td><td className="td">{money(record.allowances)}</td><td className="td">{money(record.deductions)}</td><td className="td font-semibold">{money(net)}</td>
              <td className="td"><StatusBadge status={record.status} /></td>
              <td className="td"><div className="flex items-center gap-1">
                <button type="button" className="icon-btn" title="View salary slip" onClick={() => setSlip(record)}><Printer size={15} /></button>
                {canManage && <button type="button" className="icon-btn" title="Edit sample payroll" onClick={() => setForm({ ...record })}><Pencil size={15} /></button>}
                {canManage && record.status === 'Pending' && <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => updateStatus(record, 'Processed')}>Process</button>}
                {canManage && record.status === 'Processed' && <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => updateStatus(record, 'Paid')}>Mark paid</button>}
              </div></td>
            </tr>;
          })}</tbody>
        </table></div>
        {!visible.length && <EmptyState title="No payroll records" text={error ? 'Payroll data could not be loaded.' : 'No employee records match this month and the selected filters.'} />}
      </section>

      <Modal open={!!form} onClose={() => setForm(null)} title="Edit sample payroll"
        subtitle={`${form?.employeeName || ''} · ${form?.month || ''}`}
        footer={<><button className="btn-ghost" onClick={() => setForm(null)}>Cancel</button><button className="btn-primary" onClick={save}>Save sample record</button></>}>
        {form && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Basic salary (INR)"><input className="input" type="number" min="0" step="100" value={form.basicSalary} onChange={(event) => setForm({ ...form, basicSalary: event.target.value })} /></Field>
          <Field label="Allowances (INR)"><input className="input" type="number" min="0" step="100" value={form.allowances} onChange={(event) => setForm({ ...form, allowances: event.target.value })} /></Field>
          <Field label="Deductions (INR)"><input className="input" type="number" min="0" step="100" value={form.deductions} onChange={(event) => setForm({ ...form, deductions: event.target.value })} /></Field>
          <Field label="Payment status"><select className="input" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}><option>Pending</option><option>Processed</option><option>Paid</option></select></Field>
        </div>}
      </Modal>

      <Modal open={!!slip} onClose={() => setSlip(null)} title="Salary slip preview"
        subtitle={`${slip?.employeeName || ''} · ${slip?.month || ''}`}
        footer={<><button className="btn-ghost" onClick={() => setSlip(null)}>Close</button><PrintButton targetId="payroll-slip" label="Print / Save PDF" /></>}>
        {slip && <div className="space-y-3 text-sm">
          <p>Basic salary <span className="float-right font-medium">{money(slip.basicSalary)}</span></p>
          <p>Allowances <span className="float-right font-medium">{money(slip.allowances)}</span></p>
          <p>Deductions <span className="float-right font-medium">− {money(slip.deductions)}</span></p>
          <p className="border-t border-slate-200 pt-3 font-semibold">Net salary <span className="float-right">{money(slip.basicSalary + slip.allowances - slip.deductions)}</span></p>
          <p className="text-xs text-slate-500">Sample data only — not an official payslip.</p>
        </div>}
      </Modal>

      {slip && <PrintReport id="payroll-slip" title="Sample salary slip" subtitle={`${slip.month} · ${slip.employeeName} · ${slip.employeeCode || 'No employee ID'}`} branch={slip.branchName || branchName(slip.branchId)}>
        <table><tbody><tr><th>Basic salary</th><td>{money(slip.basicSalary)}</td></tr><tr><th>Allowances</th><td>{money(slip.allowances)}</td></tr><tr><th>Deductions</th><td>{money(slip.deductions)}</td></tr><tr><th>Net salary</th><td>{money(slip.basicSalary + slip.allowances - slip.deductions)}</td></tr><tr><th>Payment status</th><td>{slip.status}</td></tr></tbody></table>
        <p>Sample data only — not an official payslip.</p>
      </PrintReport>}
    </>
  );
}
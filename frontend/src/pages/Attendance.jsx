import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, Clock3, Search, UserCheck, UserRoundX, Users } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { useScope } from '../hooks';
import { formatHours, localDate } from '../people';
import Modal from '../components/ui/Modal';
import { PrintButton, PrintReport } from '../components/ui/PrintReport';
import StatusBadge from '../components/ui/StatusBadge';
import StatCard from '../components/ui/StatCard';
import { EmptyState, Field, PageHeader } from '../components/ui/misc';

const STATUSES = ['Present', 'Absent', 'Late', 'Half-day', 'On Leave'];
const monthRange = (date) => {
  const [year, month] = date.split('-').map(Number);
  return [`${date.slice(0, 7)}-01`, localDate(new Date(year, month, 0))];
};

export default function Attendance() {
  const { role, roleKey, user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const { branches } = useData();
  const { scopeBranches } = useScope();
  const toast = useToast();
  const [selectedDate, setSelectedDate] = useState(localDate());
  const [employees, setEmployees] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [history, setHistory] = useState([]);
  const [historyMode, setHistoryMode] = useState(false);
  const [query, setQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState('All');
  const [employeeFilter, setEmployeeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const canEdit = role.canManageAttendance;
  const [rangeStart, rangeEnd] = monthRange(selectedDate);

  const loadData = useCallback(async () => {
    try {
      setError('');
      const [staff, records] = await Promise.all([
        api('/staff'),
        api(`/attendance?startDate=${rangeStart}&endDate=${rangeEnd}`)
      ]);
      setEmployees(staff.filter((person) => person.status === 'Active'));
      setAttendance(records);
    } catch (requestError) {
      setError(requestError.message || 'Could not load attendance.');
    }
  }, [rangeStart, rangeEnd]);

  useEffect(() => { loadData(); }, [loadData]);
  useEffect(() => {
    if (searchParams.get('mark') !== '1') return;
    if (!canEdit || !employees.length) return;
    const employee = employees.find((item) => item.status === 'Active');
    if (!employee) return;
    const record = attendance.find((item) => item.employeeId === employee.id && item.date === selectedDate);
    setEditing({ ...employee, status: record?.status || 'Present', checkIn: record?.checkIn || '', checkOut: record?.checkOut || '' });
    const next = new URLSearchParams(searchParams);
    next.delete('mark');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, canEdit, employees, attendance, selectedDate]);

  const todays = useMemo(() => employees
    .filter((employee) => branchFilter === 'All' || employee.branchId === branchFilter)
    .filter((employee) => employeeFilter === 'All' || employee.id === employeeFilter)
    .filter((employee) => `${employee.name} ${employee.employeeId} ${employee.email}`.toLowerCase().includes(query.toLowerCase()))
    .map((employee) => {
      const saved = attendance.find((record) => record.employeeId === employee.id && record.date === selectedDate);
      return {
        ...employee,
        attendanceId: saved?.id,
        date: selectedDate,
        status: saved?.status || 'Not marked',
        checkIn: saved?.checkIn || '',
        checkOut: saved?.checkOut || '',
        workingMinutes: saved?.workingMinutes || 0,
        shiftName: employee.shiftName || 'Not assigned',
        shiftStart: employee.shiftStart || ''
      };
    })
    .filter((record) => statusFilter === 'All' || record.status === statusFilter), [employees, attendance, selectedDate, branchFilter, employeeFilter, query, statusFilter]);
  const summary = {
    total: todays.length,
    present: todays.filter((record) => record.status === 'Present').length,
    late: todays.filter((record) => record.status === 'Late').length,
    absent: todays.filter((record) => record.status === 'Absent').length,
    leave: todays.filter((record) => record.status === 'On Leave' || record.status === 'On leave').length,
    hours: todays.reduce((sum, record) => sum + record.workingMinutes, 0)
  };
  const branchName = (id) => branches.find((branch) => branch.id === id)?.name || '—';

  const loadHistory = useCallback(async () => {
    try {
      setError('');
      const [changes, saved] = await Promise.all([
        api(`/attendance/history?startDate=${rangeStart}&endDate=${rangeEnd}`),
        api(`/attendance?startDate=${rangeStart}&endDate=${rangeEnd}`)
      ]);
      const covered = new Set(changes.map(r => r.attendance_id));
      const legacy = saved.filter(r => !covered.has(r.id)).map(r => ({
        id: 'saved-' + r.id, name: r.name, employee_id: r.employeeId, employeeCode: r.employeeCode,
        branchId: r.branchId, attendance_date: r.date, changed_at: r.updatedAt,
        new_status: r.status, new_check_in: r.checkIn, new_check_out: r.checkOut,
        working_minutes: r.workingMinutes, changedByName: 'Saved record'
      }));
      setHistory([...changes, ...legacy].sort((a,b) => String(b.attendance_date).localeCompare(String(a.attendance_date))));
      setHistoryMode(true);
    } catch (requestError) {
      setError(requestError.message || 'Could not load attendance history.');
    }
  }, [rangeStart, rangeEnd]);

  useEffect(() => {
    if (searchParams.get('history') === '1') loadHistory();
  }, [searchParams, loadHistory]);

  const saveAttendance = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      await api('/attendance', {
        method: 'POST',
        body: JSON.stringify({
          employeeId: editing.id,
          date: selectedDate,
          status: editing.status,
          checkIn: editing.checkIn || '',
          checkOut: editing.checkOut || ''
        })
      });
      await loadData();
      toast.success('Attendance record saved.');
      setEditing(null);
    } catch (requestError) {
      toast.error(requestError.message || 'Could not save attendance.');
    } finally {
      setBusy(false);
    }
  };

  const changeDate = (offset) => {
    const date = new Date(`${selectedDate}T00:00:00`);
    date.setDate(date.getDate() + offset);
    setSelectedDate(localDate(date));
  };
  const selectedBranch = branchFilter === 'All' ? 'All authorized branches' : branchName(branchFilter);
  const reportRows = todays.filter((record) => record.status !== 'Not marked');

  return (
    <>
      <PageHeader title={roleKey === 'staff' ? 'My Attendance' : 'Attendance'}
        subtitle="Daily records, check-in times and retained correction history"
        actions={<><PrintButton targetId="daily-attendance-report" /><button className="btn-ghost" onClick={loadHistory}>Attendance history</button></>} />

      {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-100 bg-brand-50/70 px-4 py-3">
        <p className="text-sm text-brand-900">Attendance is stored by employee and date; repeated saves update the same record and append its change history.</p>
        <div className="flex items-center gap-2"><button className="icon-btn" aria-label="Previous day" onClick={() => changeDate(-1)}><span aria-hidden="true">‹</span></button>
          <input aria-label="Attendance date" className="input w-40 bg-white" type="date" value={selectedDate} onChange={(event) => { if (event.target.value) setSelectedDate(event.target.value); }} />
          <button className="icon-btn" aria-label="Next day" onClick={() => changeDate(1)}><span aria-hidden="true">›</span></button></div>
      </div>

      {!historyMode && <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <StatCard icon={Users} label="Staff in view" value={summary.total} tone="brand" />
        <StatCard icon={UserCheck} label="Present" value={summary.present} tone="emerald" />
        <StatCard icon={Clock3} label="Late arrivals" value={summary.late} tone="amber" />
        <StatCard icon={UserRoundX} label="Absent" value={summary.absent} tone="rose" />
        <StatCard icon={CalendarDays} label="On leave" value={summary.leave} tone="sky" />
        <StatCard icon={Clock3} label="Total working hours" value={formatHours(summary.hours)} tone="brand" />
      </div>}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2"><button className={`btn-ghost ${!historyMode ? '!border-brand-300 !text-brand-800' : ''}`} onClick={() => setHistoryMode(false)}>Daily view</button>{historyMode && <button className="btn-ghost" onClick={() => setHistoryMode(false)}>Close history</button>}</div>
        <div className="grid w-full gap-2 sm:w-auto sm:grid-cols-2 xl:grid-cols-4">
          <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Search employee or ID" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
          {roleKey !== 'staff' && <select aria-label="Filter by branch" className="input" value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}><option value="All">All branches</option>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select>}
          {roleKey !== 'staff' && <select aria-label="Filter by employee" className="input" value={employeeFilter} onChange={(event) => setEmployeeFilter(event.target.value)}><option value="All">All employees</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}</select>}
          {!historyMode && <select aria-label="Filter by attendance status" className="input" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="All">All statuses</option>{[...STATUSES, 'Not marked'].map((status) => <option key={status}>{status}</option>)}</select>}
        </div>
      </div>

      {!historyMode && <p className="mb-3 text-sm text-slate-500">
        {selectedDate} · {todays.filter(r => r.status === 'Not marked').length} unmarked staff. Use Record on each row to save actual attendance.
      </p>}
      <div className="card overflow-hidden">
        {historyMode ? <div className="overflow-x-auto"><table className="w-full min-w-[1050px]"><thead><tr><th className="th">Changed</th><th className="th">Employee</th><th className="th">Date</th><th className="th">Change</th><th className="th">Check-in</th><th className="th">Check-out</th><th className="th">Working time</th><th className="th">Changed by</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{history.filter((item) => (branchFilter === 'All' || item.branchId === branchFilter) && (employeeFilter === 'All' || item.employee_id === employeeFilter) && `${item.name} ${item.employeeCode || ''}`.toLowerCase().includes(query.toLowerCase())).map((item) => <tr key={item.id}><td className="td text-xs">{new Date(item.changed_at).toLocaleString()}</td><td className="td">{item.name} <span className="text-xs text-slate-500">{item.employeeCode || ''}</span></td><td className="td">{item.attendance_date}</td><td className="td">{item.old_status || 'Created'} → {item.new_status}</td><td className="td">{item.new_check_in || '—'}</td><td className="td">{item.new_check_out || '—'}</td><td className="td">{formatHours(item.working_minutes)}</td><td className="td">{item.changedByName || 'System'}</td></tr>)}</tbody>
        </table></div> : <div className="overflow-x-auto"><table className="w-full min-w-[900px]">
          <thead><tr><th className="th">Employee</th><th className="th">Employee ID</th><th className="th">Branch</th><th className="th">Shift</th><th className="th">Check-in</th><th className="th">Check-out</th><th className="th">Working hours</th><th className="th">Status</th>{canEdit && <th className="th">Action</th>}</tr></thead>
          <tbody className="divide-y divide-slate-100">{todays.map((record) => <tr key={record.id} className="hover:bg-slate-50/70">
            <td className="td font-medium">{record.name}</td><td className="td font-mono text-xs">{record.employeeId || '—'}</td><td className="td">{record.branchName || branchName(record.branchId)}</td>
            <td className="td">{record.shiftName}{record.shiftStart ? ` · ${record.shiftStart}` : ''}</td><td className="td">{record.checkIn || '—'}</td><td className="td">{record.checkOut || '—'}</td>
            <td className="td">{record.attendanceId ? formatHours(record.workingMinutes) : '—'}</td><td className="td"><StatusBadge status={record.status} /></td>
            {canEdit && <td className="td"><button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => setEditing({ ...record, status: record.status === 'Not marked' ? 'Present' : record.status })}>{record.status === 'Not marked' ? 'Record' : 'Correct'}</button></td>}
          </tr>)}</tbody>
        </table></div>}
        {historyMode && !history.length && <EmptyState title="No saved attendance in this month" text="Return to the daily roster and record attendance for each employee. Saved entries will appear here." />}
        {!historyMode && !todays.length && <EmptyState title="No staff to show" text="Change the branch or search filters, or add active staff in Staff Directory." />}
      </div>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={`Record attendance · ${editing?.name || ''}`}
        subtitle={`${selectedDate} · one record per employee and date`}
        footer={<><button className="btn-ghost" onClick={() => setEditing(null)}>Cancel</button><button className="btn-primary" disabled={busy} onClick={saveAttendance}>{busy ? 'Saving…' : 'Save attendance'}</button></>}>
        {editing && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Status"><select className="input" value={editing.status} onChange={(event) => setEditing({ ...editing, status: event.target.value })}>{STATUSES.map((status) => <option key={status}>{status}</option>)}</select></Field>
          <div />
          <Field label="Check-in"><input className="input" type="time" value={editing.checkIn} onChange={(event) => setEditing({ ...editing, checkIn: event.target.value })} /></Field>
          <Field label="Check-out"><input className="input" type="time" value={editing.checkOut} onChange={(event) => setEditing({ ...editing, checkOut: event.target.value })} /></Field>
          <p className="text-xs text-slate-500 sm:col-span-2">Late arrival is applied automatically when a check-in is later than the employee’s assigned shift start. Working hours exclude the assigned shift break.</p>
        </div>}
      </Modal>

      <PrintReport id="daily-attendance-report" title="Daily attendance report" subtitle={`Date: ${selectedDate} · ${reportRows.length} saved attendance record(s)`} branch={selectedBranch}>
        <table><thead><tr><th>Employee</th><th>Employee ID</th><th>Branch</th><th>Shift</th><th>Check-in</th><th>Check-out</th><th>Hours</th><th>Status</th></tr></thead>
          <tbody>{reportRows.map((record) => <tr key={record.id}><td>{record.name}</td><td>{record.employeeId || '—'}</td><td>{record.branchName || branchName(record.branchId)}</td><td>{record.shiftName}</td><td>{record.checkIn || '—'}</td><td>{record.checkOut || '—'}</td><td>{formatHours(record.workingMinutes)}</td><td>{record.status}</td></tr>)}</tbody></table>
      </PrintReport>
    </>
  );
}

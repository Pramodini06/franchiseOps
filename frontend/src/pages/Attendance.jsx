import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, Clock3, Search, UserCheck, UserRoundX, Users } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
<<<<<<< HEAD
import { useOperationsPreview } from '../context/OperationsPreviewContext';
=======
>>>>>>> 6ec5001 (Updated project files)
import { useScope } from '../hooks';
import { formatHours, localDate } from '../people';
import Modal from '../components/ui/Modal';
import StatusBadge from '../components/ui/StatusBadge';
import StatCard from '../components/ui/StatCard';
import { EmptyState, Field, PageHeader } from '../components/ui/misc';

<<<<<<< HEAD
const STATUSES = ['Present', 'Absent', 'Late', 'Half-day', 'On leave'];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const localDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const shortDate = (value) => new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

function summarize(records) {
  const total = records.length;
  const count = (status) => records.filter((record) => record.status === status).length;
  const attended = count('Present') + count('Late') + count('Half-day') * 0.5;
  const denominator = total - count('On leave');
  return {
    total,
    present: count('Present'),
    absent: count('Absent'),
    late: count('Late'),
    leave: count('On leave'),
    halfDay: count('Half-day'),
    percentage: denominator ? Math.round((attended / denominator) * 100) : 0
  };
}

function getWeek(date) {
  const start = new Date(`${date}T00:00:00`);
  start.setDate(start.getDate() - (start.getDay() + 6) % 7);
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(start);
    day.setDate(start.getDate() + index);
    return localDate(day);
  });
}
=======
const STATUSES = ['Present', 'Absent', 'Late', 'Half-day', 'On Leave'];
const monthRange = (date) => {
  const [year, month] = date.split('-').map(Number);
  return [`${date.slice(0, 7)}-01`, localDate(new Date(year, month, 0))];
};
>>>>>>> 6ec5001 (Updated project files)

export default function Attendance() {
  const { role, roleKey, user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
<<<<<<< HEAD
  const { user, roleKey, role } = useAuth();
  const { users, branches } = useData();
  const { scopeBranches, ids } = useScope();
  const { shifts, staffProfiles, employeeUpdates, previewEmployees, hiddenEmployeeIds, attendanceOverrides, setAttendanceOverrides } = useOperationsPreview();
=======
  const { branches } = useData();
  const { scopeBranches } = useScope();
>>>>>>> 6ec5001 (Updated project files)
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
<<<<<<< HEAD
  const [reportOpen, setReportOpen] = useState(false);
  const handledMarkParam = useRef(false);

  const roster = useMemo(() => [
    ...buildStaffRoster(users, branches).map((employee) => ({ ...employee, ...staffProfiles[employee.id], ...employeeUpdates[employee.id] })),
    ...previewEmployees
  ].filter((employee) => ids.includes(employee.branchId) && !hiddenEmployeeIds.includes(employee.id))
    .filter((employee) => roleKey !== 'staff' || employee.email === user.email), [users, branches, ids, roleKey, user.email, staffProfiles, employeeUpdates, previewEmployees, hiddenEmployeeIds]);

  const recordsFor = (date) => {
    const branchRoster = roster.filter((employee) => (branchFilter === 'All' || employee.branchId === branchFilter)
      && `${employee.name} ${employee.employeeId}`.toLowerCase().includes(query.toLowerCase()));
    const overrides = {};
    branchRoster.forEach((employee) => { overrides[employee.id] = attendanceOverrides[`${date}:${employee.id}`]?.status; });
    return attendanceForDate(branchRoster, date, overrides, shifts);
  };
  const records = recordsFor(selectedDate);
  const summary = summarize(records);
  const visibleRecords = records.filter((record) => (
    (branchFilter === 'All' || record.branchId === branchFilter)
    && (statusFilter === 'All' || record.status === statusFilter)
    && `${record.name} ${record.employeeId}`.toLowerCase().includes(query.toLowerCase())
  ));
  const week = getWeek(selectedDate).map((date) => ({ date, ...summarize(recordsFor(date)) }));
  const monthStart = new Date(`${selectedDate.slice(0, 7)}-01T00:00:00`);
  const monthLength = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate();
  const monthOffset = (monthStart.getDay() + 6) % 7;
  const monthCells = [
    ...Array.from({ length: monthOffset }, (_, index) => ({ id: `blank-${index}` })),
    ...Array.from({ length: monthLength }, (_, index) => {
      const date = new Date(monthStart.getFullYear(), monthStart.getMonth(), index + 1);
      const value = localDate(date);
      return { id: value, date: value, ...summarize(recordsFor(value)) };
    })
  ];

  const saveStatus = () => {
    if (!editing) return;
    setAttendanceOverrides((current) => ({ ...current, [`${selectedDate}:${editing.id}`]: { status: editing.status } }));
    toast.info('Attendance updated in this preview; it is not saved to the server.');
    setEditing(null);
=======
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
>>>>>>> 6ec5001 (Updated project files)
  };
  const branchName = (id) => branches.find((branch) => branch.id === id)?.name || '—';

  const loadHistory = useCallback(async () => {
    try {
      setError('');
      const records = await api(`/attendance/history?startDate=${rangeStart}&endDate=${rangeEnd}`);
      setHistory(records);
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
<<<<<<< HEAD
  const reportRows = view === 'weekly' ? week : monthCells.filter((cell) => cell.date);
  const reportSummary = summarize(reportRows.flatMap((row) => recordsFor(row.date)));
  const canEdit = role.canManageAttendance;
  const isSelectedDayToday = selectedDate === localDate(new Date());

  useEffect(() => {
    if (searchParams.get('mark') !== '1') {
      handledMarkParam.current = false;
      return;
    }
    if (!canEdit || !records.length || handledMarkParam.current) return;
    handledMarkParam.current = true;
    setEditing({ ...records[0] });
    const next = new URLSearchParams(searchParams);
    next.delete('mark');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, canEdit, records]);

  return (
    <>
      <PageHeader title={roleKey === 'staff' ? 'My Attendance' : 'Attendance'} subtitle={roleKey === 'staff' ? 'Your attendance preview for the assigned branch' : 'Monitor daily attendance and workforce coverage'}
        actions={<button className="btn-ghost" onClick={() => setReportOpen(true)}><ClipboardList size={15} /> Attendance report</button>} />
=======

  const selectedBranch = branchFilter === 'All' ? 'All authorized branches' : branchName(branchFilter);
  const reportRows = todays.filter((record) => record.status !== 'Not marked');

  return (
    <>
      <PageHeader title={roleKey === 'staff' ? 'My Attendance' : 'Attendance'}
        subtitle="Daily records, check-in times and retained correction history"
        actions={<><PrintButton targetId="daily-attendance-report" /><button className="btn-ghost" onClick={loadHistory}>Attendance history</button></>} />
>>>>>>> 6ec5001 (Updated project files)

      {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-100 bg-brand-50/70 px-4 py-3">
<<<<<<< HEAD
        <p className="text-sm text-brand-900">Sample attendance preview. Updates are temporary and are not saved to the backend.</p>
        <div className="flex items-center gap-2">
          <button className="icon-btn" aria-label="Previous date" onClick={() => changeDate(view === 'monthly' ? -30 : view === 'weekly' ? -7 : -1)}><ChevronLeft size={17} /></button>
=======
        <p className="text-sm text-brand-900">Attendance is stored by employee and date; repeated saves update the same record and append its change history.</p>
        <div className="flex items-center gap-2"><button className="icon-btn" aria-label="Previous day" onClick={() => changeDate(-1)}><span aria-hidden="true">‹</span></button>
>>>>>>> 6ec5001 (Updated project files)
          <input aria-label="Attendance date" className="input w-40 bg-white" type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)} />
          <button className="icon-btn" aria-label="Next day" onClick={() => changeDate(1)}><span aria-hidden="true">›</span></button></div>
      </div>

<<<<<<< HEAD
      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard icon={Users} label="Total staff" value={summary.total} tone="brand" />
        <StatCard icon={UserCheck} label={isSelectedDayToday ? 'Present today' : 'Present · selected day'} value={summary.present} tone="emerald" />
        <StatCard icon={UserRoundX} label={isSelectedDayToday ? 'Absent today' : 'Absent · selected day'} value={summary.absent} tone="amber" />
        <StatCard icon={Clock3} label="Late arrivals" value={summary.late} tone="sky" />
        <div className="card p-5"><p className="text-sm text-slate-500">On leave</p><p className="mt-2 text-2xl font-semibold text-slate-900">{summary.leave}</p><p className="mt-1 text-xs text-slate-500">Attendance rate <span className="font-semibold text-brand-800">{summary.percentage}%</span></p><div className="mt-3 h-1.5 rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-600" style={{ width: `${summary.percentage}%` }} /></div></div>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">{[['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']].map(([key, label]) => <button key={key} onClick={() => setView(key)} className={`rounded-lg px-3 py-2 text-sm font-medium ${view === key ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>{label}</button>)}</div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9 sm:w-56" placeholder="Search employee or ID" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
          {roleKey !== 'staff' && <select aria-label="Filter by branch" className="input sm:w-48" value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}><option value="All">All branches</option>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select>}
          {view === 'daily' && <select className="input sm:w-40" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="All">All statuses</option>{STATUSES.map((status) => <option key={status}>{status}</option>)}</select>}
        </div>
      </div>

      {view === 'daily' && (
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4"><div><h2 className="font-semibold">Daily attendance</h2><p className="mt-0.5 text-xs text-slate-500">{new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-IN', { dateStyle: 'full' })} · {summary.percentage}% attendance</p></div><CalendarDays size={18} className="text-brand-700" /></div>
          {visibleRecords.length ? <div className="overflow-x-auto"><table className="w-full min-w-[1050px]"><thead><tr><th className="th">Employee</th><th className="th">Employee ID</th><th className="th">Branch</th><th className="th">Shift</th><th className="th">Scheduled</th><th className="th">Check-in</th><th className="th">Check-out</th><th className="th">Hours</th><th className="th">Status</th>{canEdit && <th className="th">Action</th>}</tr></thead>
            <tbody className="divide-y divide-slate-100">{visibleRecords.map((record) => <tr key={record.id} className="hover:bg-slate-50/70">
              <td className="td"><div className="flex items-center gap-2.5"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-50 text-[11px] font-semibold text-brand-800">{record.name.split(' ').map((part) => part[0]).join('').slice(0, 2)}</span><span className="font-medium">{record.name}</span></div></td>
              <td className="td font-mono text-xs">{record.employeeId}</td><td className="td text-slate-600">{record.branchName}</td><td className="td">{record.shiftName}</td><td className="td text-xs">{record.scheduledStart}</td>
              <td className="td">{record.status === 'Late' ? <span className="font-semibold text-amber-700">{record.checkIn} · Late</span> : record.checkIn}</td><td className="td">{record.checkOut}</td><td className="td">{record.workingHours}</td><td className="td"><StatusBadge status={record.status} /></td>
              {canEdit && <td className="td"><button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => setEditing({ ...record })}>Update</button></td>}
            </tr>)}</tbody></table></div> : <EmptyState title="No attendance records" text="Try changing your search or filters." />}
        </div>
      )}

      {view === 'weekly' && (
        <div className="card overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold">Weekly attendance</h2><p className="mt-0.5 text-xs text-slate-500">Week of {shortDate(week[0].date)}</p></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[780px]"><thead><tr><th className="th">Day</th><th className="th">Present</th><th className="th">Late</th><th className="th">Half-day</th><th className="th">Absent</th><th className="th">On leave</th><th className="th">Attendance</th></tr></thead><tbody className="divide-y divide-slate-100">{week.map((day) => <tr key={day.date} className={day.date === selectedDate ? 'bg-brand-50/50' : ''}><td className="td font-medium">{new Date(`${day.date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })}</td><td className="td">{day.present}</td><td className="td">{day.late}</td><td className="td">{day.halfDay}</td><td className="td">{day.absent}</td><td className="td">{day.leave}</td><td className="td"><div className="flex items-center gap-2"><div className="h-1.5 w-20 rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-600" style={{ width: `${day.percentage}%` }} /></div><span className="text-xs font-medium">{day.percentage}%</span></div></td></tr>)}</tbody></table></div>
        </div>
      )}

      {view === 'monthly' && (
        <div className="card p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between"><div><h2 className="font-semibold">Attendance calendar</h2><p className="mt-0.5 text-xs text-slate-500">{monthStart.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })} · select a date to view daily records</p></div><CalendarDays size={18} className="text-brand-700" /></div>
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {WEEKDAYS.map((day) => <div key={day} className="py-2 text-center text-xs font-semibold text-slate-500">{day}</div>)}
            {monthCells.map((cell) => cell.date ? <button key={cell.id} onClick={() => { setSelectedDate(cell.date); setView('daily'); }} className={`min-h-20 rounded-lg border p-2 text-left transition hover:border-brand-300 sm:min-h-24 ${cell.date === selectedDate ? 'border-brand-500 bg-brand-50' : 'border-slate-100 bg-white'}`}>
              <span className="text-xs font-semibold">{Number(cell.date.slice(-2))}</span><span className="mt-1 block text-[9px] text-slate-500 sm:text-[10px]">{cell.present} P · {cell.late} L · {cell.absent} A</span><span className="mt-1 block"><StatusBadge status={cell.absent ? 'Absent' : cell.late ? 'Late' : cell.leave ? 'On leave' : cell.halfDay ? 'Half-day' : 'Present'} /></span>
            </button> : <div key={cell.id} />)}
          </div>
        </div>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} size="sm" title={`Update ${editing?.name || 'attendance'}`} subtitle={`${editing?.employeeId || ''} · ${shortDate(selectedDate)} · preview only`}
        footer={<><button className="btn-ghost" onClick={() => setEditing(null)}>Cancel</button><button className="btn-primary" onClick={saveStatus}>Save preview</button></>}>
        {editing && <div className="space-y-4"><Field label="Attendance status"><select className="input" value={editing.status} onChange={(event) => setEditing({ ...editing, status: event.target.value })}>{STATUSES.map((status) => <option key={status}>{status}</option>)}</select></Field><p className="text-xs text-slate-500">The sample record is updated for this view only. It will reset when the page is refreshed.</p></div>}
      </Modal>

      <Modal open={reportOpen} onClose={() => setReportOpen(false)} size="md" title="Attendance report" subtitle={`${view[0].toUpperCase()}${view.slice(1)} view · preview data`}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[['Staff records', reportSummary.total], ['Present', reportSummary.present], ['Late', reportSummary.late], ['Half-day', reportSummary.halfDay], ['Absent', reportSummary.absent], ['On leave', reportSummary.leave], ['Attendance rate', `${reportSummary.percentage}%`]].map(([label, value]) => <div key={label} className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-lg font-semibold text-slate-900">{value}</p></div>)}
        </div>
        <p className="mt-4 text-xs text-slate-500">Report values are computed from the current sample preview and are not an exported or stored attendance record.</p>
      </Modal>
=======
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
        {historyMode && !history.length && <EmptyState title="No attendance changes" text="No saved attendance corrections exist in this date range." />}
        {!historyMode && !todays.length && <EmptyState title="No staff to show" text="No active employees match these filters." />}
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
>>>>>>> 6ec5001 (Updated project files)
    </>
  );
}

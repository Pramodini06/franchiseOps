import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CalendarDays, Clock3, MessageSquareText, UserRoundX } from 'lucide-react';
import { api } from '../api';
import { DOMAINS, readBusinessRecords, writeBusinessRecords } from '../data/businessRecords';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { useScope } from '../hooks';
import { attendanceRate, formatHours, localDate } from '../people';
import Modal from '../components/ui/Modal';
import StatCard from '../components/ui/StatCard';
import { EmptyState, Field, PageHeader } from '../components/ui/misc';
import { PrintButton, PrintReport } from '../components/ui/PrintReport';

const daysInclusive = (start, end) => Math.max(0, Math.round((new Date(`${end}T00:00:00`) - new Date(`${start}T00:00:00`)) / 86400000) + 1);
const REMARKS_KEY = 'fops_performance_remarks_preview';

function readRemarks() {
  try {
    const saved = readBusinessRecords(DOMAINS.performance).remarks || {};
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch (error) {
    console.warn('Could not read browser-only performance remarks:', error);
    return {};
  }
}

export default function StaffPerformance() {
  const { role, roleKey, user } = useAuth();
  const { branches } = useData();
  const { scopeBranches } = useScope();
  const toast = useToast();
  const today = localDate();
  const [startDate, setStartDate] = useState(`${today.slice(0, 7)}-01`);
  const [endDate, setEndDate] = useState(today);
  const [branchFilter, setBranchFilter] = useState('All');
  const [staff, setStaff] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [remarks, setRemarks] = useState(readRemarks);
  const [remarkTarget, setRemarkTarget] = useState(null);
  const [remarkText, setRemarkText] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setError('');
      const params = new URLSearchParams({ startDate, endDate });
      if (branchFilter !== 'All') params.set('branchId', branchFilter);
      const [staffRows, records, leaveRows] = await Promise.all([
        api('/staff'),
        api(`/attendance?${params.toString()}`),
        api('/leaves')
      ]);
      setStaff(staffRows.filter((employee) => branchFilter === 'All' || employee.branchId === branchFilter));
      setAttendance(records);
      setLeaves(leaveRows);
    } catch (requestError) {
      setError(requestError.message || 'Could not load staff performance data.');
    }
  }, [startDate, endDate, branchFilter]);
  useEffect(() => { load(); }, [load]);

  const summaries = useMemo(() => staff.map((employee) => {
    const records = attendance.filter((record) => record.employeeId === employee.id);
    const present = records.filter((record) => record.status === 'Present').length;
    const late = records.filter((record) => record.status === 'Late').length;
    const absent = records.filter((record) => record.status === 'Absent').length;
    const rate = attendanceRate(records);
    const punctuality = present + late ? Math.round((present / (present + late)) * 100) : null;
    const approvedLeaves = leaves.filter((leave) => leave.employeeId === employee.id && leave.status === 'Approved'
      && leave.startDate <= endDate && leave.endDate >= startDate);
    const leaveDays = approvedLeaves.reduce((sum, leave) => {
      const clippedStart = leave.startDate < startDate ? startDate : leave.startDate;
      const clippedEnd = leave.endDate > endDate ? endDate : leave.endDate;
      return sum + daysInclusive(clippedStart, clippedEnd);
    }, 0);
    const workingMinutes = records.reduce((sum, record) => sum + (Number(record.workingMinutes) || 0), 0);
    return { ...employee, records, present, late, absent, rate, punctuality, approvedLeaves, leaveDays, workingMinutes };
  }), [staff, attendance, leaves, startDate, endDate]);
  const visible = summaries;
  const totals = {
    hours: visible.reduce((sum, employee) => sum + employee.workingMinutes, 0),
    late: visible.reduce((sum, employee) => sum + employee.late, 0),
    absent: visible.reduce((sum, employee) => sum + employee.absent, 0),
    leaveDays: visible.reduce((sum, employee) => sum + employee.leaveDays, 0)
  };
  const chartData = visible.slice(0, 12).map((employee) => ({
    name: employee.name.length > 16 ? `${employee.name.slice(0, 14)}…` : employee.name,
    attendance: employee.rate,
    punctuality: employee.punctuality,
    hours: Math.round(employee.workingMinutes / 60 * 10) / 10
  }));
  const branchName = (id) => branches.find((branch) => branch.id === id)?.name || '—';
  const reportBranch = branchFilter === 'All' ? 'All authorized branches' : branchName(branchFilter);
  const saveRemark = () => {
    const text = remarkText.trim();
    if (!remarkTarget || text.length < 3) {
      toast.error('Enter a performance remark of at least 3 characters.');
      return;
    }
    const next = {
      ...remarks,
      [remarkTarget.id]: [...(remarks[remarkTarget.id] || []), {
        id: `${Date.now()}`,
        date: localDate(),
        author: user.name,
        text, branchId: remarkTarget.branchId
      }]
    };
    try {
      writeBusinessRecords(DOMAINS.performance, { remarks: next });
      setRemarks(next);
      setRemarkTarget(null);
      setRemarkText('');
      toast.info('Performance remark saved.');
    } catch (storageError) {
      toast.error(storageError.message || 'Could not save this performance remark.');
    }
  };

  return (
    <>
      <PageHeader title="Staff Performance" subtitle="Measurable attendance, punctuality, hours, late arrivals, absences and approved leave"
        actions={<PrintButton targetId="staff-performance-report" className="btn-primary" label="Print / Save PDF" />} />
      <p className="mb-4 text-xs text-slate-500">Task completion is not shown because task tracking is not configured. Manager remarks are saved to shared records.</p>
      {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      <div className="card mb-5 grid gap-3 p-4 sm:grid-cols-3">
        <label className="label">From<input className="input mt-1" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
        <label className="label">To<input className="input mt-1" type="date" min={startDate} value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label>
        {roleKey !== 'staff' && <label className="label">Branch<select className="input mt-1" value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}><option value="All">All authorized branches</option>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>}
      </div>
      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Clock3} label="Recorded working time" value={formatHours(totals.hours)} tone="brand" />
        <StatCard icon={Clock3} label="Late arrivals" value={totals.late} tone="amber" />
        <StatCard icon={UserRoundX} label="Recorded absences" value={totals.absent} tone="violet" />
        <StatCard icon={CalendarDays} label="Approved leave days" value={totals.leaveDays} tone="sky" />
      </div>

      <div className="mb-5 grid gap-4 xl:grid-cols-2">
        <section className="card p-5"><h2 className="font-semibold">Attendance and punctuality</h2><p className="mt-1 text-xs text-slate-500">Percentages use saved attendance records; leave days are excluded.</p>
          {chartData.length ? <div className="mt-4 h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 40 }}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" angle={-25} textAnchor="end" interval={0} tick={{ fontSize: 10 }} /><YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} /><Tooltip formatter={(value) => value === null ? 'No data' : `${value}%`} /><Legend /><Bar dataKey="attendance" name="Attendance" fill="#287c56" radius={[4, 4, 0, 0]} /><Bar dataKey="punctuality" name="Punctuality" fill="#4a9cc7" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div> : <EmptyState title="No attendance data" text="Charts appear when attendance records exist in the selected range." />}
        </section>
        <section className="card p-5"><h2 className="font-semibold">Recorded working hours</h2><p className="mt-1 text-xs text-slate-500">Calculated from check-in and check-out, less assigned shift break.</p>
          {chartData.length ? <div className="mt-4 h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 40 }}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" angle={-25} textAnchor="end" interval={0} tick={{ fontSize: 10 }} /><YAxis unit="h" tick={{ fontSize: 11 }} /><Tooltip formatter={(value) => `${value} h`} /><Bar dataKey="hours" name="Hours worked" fill="#d58b23" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div> : <EmptyState title="No working-hour data" text="Completed attendance records with check-in and check-out appear here." />}
        </section>
      </div>

      <section className="card overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold">Employee summaries</h2><p className="mt-1 text-xs text-slate-500">{startDate} – {endDate} · no composite or unsupported performance scores</p></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[1150px]"><thead><tr><th className="th">Employee</th><th className="th">Branch</th><th className="th">Attendance</th><th className="th">Punctuality</th><th className="th">Working hours</th><th className="th">Late</th><th className="th">Absent</th><th className="th">Approved leave</th><th className="th">Manager remarks</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{visible.map((employee) => <tr key={employee.id}>
            <td className="td"><p className="font-medium">{employee.name}</p><p className="text-xs text-slate-500">{employee.employeeId || 'Employee ID not assigned'}</p></td>
            <td className="td">{employee.branchName || branchName(employee.branchId)}</td><td className="td">{employee.rate === null ? '—' : `${employee.rate}%`}</td>
            <td className="td">{employee.punctuality === null ? '—' : `${employee.punctuality}%`}</td><td className="td">{formatHours(employee.workingMinutes)}</td>
            <td className="td">{employee.late}</td><td className="td">{employee.absent}</td>
            <td className="td">{employee.leaveDays ? `${employee.leaveDays} day(s) · ${employee.approvedLeaves.map((leave) => leave.leaveType).join(', ')}` : '—'}</td>
            <td className="td"><div className="flex items-center gap-2">{remarks[employee.id]?.length ? <span className="max-w-56 truncate text-xs" title={remarks[employee.id][remarks[employee.id].length - 1].text}>{remarks[employee.id][remarks[employee.id].length - 1].text}</span> : <span className="text-xs text-slate-400">No remarks</span>}{role.canManageStaff && <button type="button" className="icon-btn" title="Add performance remark" onClick={() => { setRemarkTarget(employee); setRemarkText(''); }}><MessageSquareText size={15} /></button>}</div></td>
          </tr>)}</tbody>
        </table></div>
        {!visible.length && <EmptyState title="No staff records" text="No employees are available for this role or branch scope." />}
      </section>

      <PrintReport id="staff-performance-report" title="Staff performance summary" subtitle={`Date range: ${startDate} – ${endDate} · metrics from recorded information only`} branch={reportBranch}>
        <table><thead><tr><th>Employee</th><th>Branch</th><th>Attendance</th><th>Punctuality</th><th>Working hours</th><th>Late</th><th>Absent</th><th>Approved leave</th></tr></thead>
          <tbody>{visible.map((employee) => <tr key={employee.id}><td>{employee.name} · {employee.employeeId || 'No ID'}</td><td>{employee.branchName || branchName(employee.branchId)}</td><td>{employee.rate === null ? '—' : `${employee.rate}%`}</td><td>{employee.punctuality === null ? '—' : `${employee.punctuality}%`}</td><td>{formatHours(employee.workingMinutes)}</td><td>{employee.late}</td><td>{employee.absent}</td><td>{employee.leaveDays} day(s) · {employee.approvedLeaves.map((leave) => leave.leaveType).join(', ') || '—'}</td></tr>)}</tbody></table>
      </PrintReport>
      <Modal open={!!remarkTarget} onClose={() => setRemarkTarget(null)} title="Add performance remark" subtitle={remarkTarget?.name}
        footer={<><button className="btn-ghost" onClick={() => setRemarkTarget(null)}>Cancel</button><button className="btn-primary" onClick={saveRemark}>Save remark</button></>}>
        <Field label="Manager remark"><textarea className="input min-h-28" maxLength={1000} value={remarkText} onChange={(event) => setRemarkText(event.target.value)} /></Field>
      </Modal>
      {((new Date(`${endDate}T00:00:00`) - new Date(`${startDate}T00:00:00`)) / 86400000 > 370) && <p className="mt-3 text-sm text-amber-700">Select a date range of 370 days or less.</p>}
    </>
  );
}

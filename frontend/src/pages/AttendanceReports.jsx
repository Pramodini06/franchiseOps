import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Clock3, UserCheck, UserRoundX } from 'lucide-react';
import { api } from '../api';
import { useData } from '../context/DataContext';
import { useScope } from '../hooks';
import { attendanceRate, daysBefore, formatHours, localDate } from '../people';
import StatCard from '../components/ui/StatCard';
import { EmptyState, PageHeader } from '../components/ui/misc';
import { PrintButton, PrintReport } from '../components/ui/PrintReport';

const startOfMonth = (date) => `${date.slice(0, 7)}-01`;
const presetRange = (mode, today) => {
  if (mode === 'daily') return [today, today];
  if (mode === 'weekly') return [daysBefore(today, 6), today];
  if (mode === 'monthly') {
    const [year, month] = today.split('-').map(Number);
    return [startOfMonth(today), localDate(new Date(year, month, 0))];
  }
  return [today, today];
};
const isLeave = (status) => status === 'On Leave' || status === 'On leave';

export default function AttendanceReports() {
  const { branches } = useData();
  const { scopeBranches } = useScope();
  const today = localDate();
  const initialRange = presetRange('monthly', today);
  const [period, setPeriod] = useState('monthly');
  const [startDate, setStartDate] = useState(initialRange[0]);
  const [endDate, setEndDate] = useState(initialRange[1]);
  const [branchFilter, setBranchFilter] = useState('All');
  const [employeeQuery, setEmployeeQuery] = useState('');
  const [groupBy, setGroupBy] = useState('employee');
  const [records, setRecords] = useState([]);
  const [loadingError, setLoadingError] = useState('');

  const load = useCallback(async () => {
    try {
      setLoadingError('');
      const params = new URLSearchParams({ startDate, endDate });
      if (branchFilter !== 'All') params.set('branchId', branchFilter);
      setRecords(await api(`/attendance?${params.toString()}`));
    } catch (error) {
      setLoadingError(error.message || 'Could not load attendance report.');
    }
  }, [startDate, endDate, branchFilter]);
  useEffect(() => { load(); }, [load]);

  const visible = records.filter((record) => `${record.name} ${record.employeeCode || ''}`.toLowerCase().includes(employeeQuery.toLowerCase()));
  const totals = {
    present: visible.filter((record) => record.status === 'Present').length,
    absent: visible.filter((record) => record.status === 'Absent').length,
    late: visible.filter((record) => record.status === 'Late').length,
    leave: visible.filter((record) => isLeave(record.status)).length,
    minutes: visible.reduce((sum, record) => sum + (Number(record.workingMinutes) || 0), 0)
  };
  const grouped = useMemo(() => {
    const keyOf = (record) => groupBy === 'branch' ? record.branchId : record.employeeId;
    const groups = new Map();
    for (const record of visible) {
      const key = keyOf(record);
      if (!groups.has(key)) groups.set(key, { key, name: groupBy === 'branch' ? record.branchName : record.name, employeeCode: record.employeeCode, branch: record.branchName, items: [] });
      groups.get(key).items.push(record);
    }
    return [...groups.values()].map((group) => {
      const count = (status) => group.items.filter((item) => item.status === status).length;
      const percentage = attendanceRate(group.items);
      return { ...group, present: count('Present'), absent: count('Absent'), late: count('Late'), leave: group.items.filter((item) => isLeave(item.status)).length, percentage, minutes: group.items.reduce((sum, item) => sum + (Number(item.workingMinutes) || 0), 0) };
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [visible, groupBy]);
  const branchName = (id) => branches.find((branch) => branch.id === id)?.name || '—';
  const branchLabel = branchFilter === 'All' ? 'All authorized branches' : branchName(branchFilter);

  const setPeriodRange = (value) => {
    setPeriod(value);
    if (value !== 'custom') {
      const range = presetRange(value, localDate());
      setStartDate(range[0]); setEndDate(range[1]);
    }
  };

  const reportTitle = `${period === 'custom' ? 'Custom' : period[0].toUpperCase() + period.slice(1)} attendance report`;
  const dateRange = `${startDate} – ${endDate}`;

  return (
    <>
      <PageHeader title="Attendance Reports" subtitle="Daily, weekly, monthly, employee-wise and branch-wise attendance"
        actions={<PrintButton targetId="attendance-summary-print" className="btn-primary" label="Print / Save PDF" />} />
      {loadingError && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{loadingError}</div>}
      <div className="card mb-5 grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-5">
        <label className="label">Report period<select className="input mt-1" value={period} onChange={(event) => setPeriodRange(event.target.value)}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="custom">Custom range</option></select></label>
        <label className="label">Start date<input className="input mt-1" type="date" value={startDate} onChange={(event) => { setPeriod('custom'); setStartDate(event.target.value); }} /></label>
        <label className="label">End date<input className="input mt-1" type="date" min={startDate} value={endDate} onChange={(event) => { setPeriod('custom'); setEndDate(event.target.value); }} /></label>
        <label className="label">Branch<select className="input mt-1" value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}><option value="All">All authorized branches</option>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>
        <label className="label">Group report by<select className="input mt-1" value={groupBy} onChange={(event) => setGroupBy(event.target.value)}><option value="employee">Employee</option><option value="branch">Branch</option></select></label>
        <label className="label sm:col-span-2 xl:col-span-5">Search employee<input className="input mt-1" placeholder="Name or employee ID" value={employeeQuery} onChange={(event) => setEmployeeQuery(event.target.value)} /></label>
      </div>

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard icon={UserCheck} label="Present" value={totals.present} tone="emerald" />
        <StatCard icon={UserRoundX} label="Absent" value={totals.absent} tone="amber" />
        <StatCard icon={Clock3} label="Late arrivals" value={totals.late} tone="amber" />
        <StatCard icon={CalendarDays} label="Leave days" value={totals.leave} tone="sky" />
        <StatCard icon={Clock3} label="Total working hours" value={formatHours(totals.minutes)} tone="brand" />
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold">{groupBy === 'employee' ? 'Employee attendance summary' : 'Branch attendance summary'}</h2><p className="mt-1 text-xs text-slate-500">{dateRange} · {visible.length} saved attendance records · unmarked days are not included</p></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[850px]">
          <thead><tr><th className="th">{groupBy === 'employee' ? 'Employee' : 'Branch'}</th>{groupBy === 'employee' && <th className="th">Branch</th>}<th className="th">Present</th><th className="th">Absent</th><th className="th">Late</th><th className="th">Leave</th><th className="th">Attendance</th><th className="th">Working hours</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{grouped.map((group) => <tr key={group.key}>
            <td className="td font-medium">{group.name}{groupBy === 'employee' && <span className="ml-2 font-mono text-xs text-slate-500">{group.employeeCode || ''}</span>}</td>
            {groupBy === 'employee' && <td className="td">{group.branch || '—'}</td>}
            <td className="td">{group.present}</td><td className="td">{group.absent}</td><td className="td">{group.late}</td><td className="td">{group.leave}</td>
            <td className="td">{group.percentage === null ? '—' : `${group.percentage}%`}</td><td className="td">{formatHours(group.minutes)}</td>
          </tr>)}</tbody>
        </table></div>
        {!grouped.length && <EmptyState title="No attendance data for this period" text="Attendance reports include only records saved in the selected date range." />}
      </div>

      <PrintReport id="attendance-summary-print" title={reportTitle} subtitle={`Date range: ${dateRange} · ${visible.length} saved records`} branch={branchLabel}>
        <table><thead><tr><th>{groupBy === 'employee' ? 'Employee' : 'Branch'}</th>{groupBy === 'employee' && <th>Branch</th>}<th>Present</th><th>Absent</th><th>Late</th><th>Leave</th><th>Attendance %</th><th>Working hours</th></tr></thead>
          <tbody>{grouped.map((group) => <tr key={group.key}><td>{group.name}{groupBy === 'employee' && group.employeeCode ? ` · ${group.employeeCode}` : ''}</td>{groupBy === 'employee' && <td>{group.branch || '—'}</td>}<td>{group.present}</td><td>{group.absent}</td><td>{group.late}</td><td>{group.leave}</td><td>{group.percentage === null ? '—' : `${group.percentage}%`}</td><td>{formatHours(group.minutes)}</td></tr>)}</tbody></table>
      </PrintReport>
      {startDate && endDate && (new Date(`${endDate}T00:00:00`) - new Date(`${startDate}T00:00:00`)) / 86400000 > 370 && <p className="mt-3 text-sm text-amber-700">Select a date range of 370 days or less.</p>}
    </>
  );
}

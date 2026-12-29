import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { attendanceRate, daysBefore, localDate } from '../people';

export default function StaffInsights({ roleKey, role, employees, branches }) {
  const [attendance, setAttendance] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [error, setError] = useState('');
  const today = localDate();
  const start = daysBefore(today, 29);
  const employeeKey = employees.map(employee => employee.id).join('|');
  useEffect(() => {
    let active = true;
    Promise.all([api(`/attendance?startDate=${start}&endDate=${today}`), api('/leaves')])
      .then(([records, requests]) => {
        if (active) { setAttendance(records); setLeaves(requests); setError(''); }
      }).catch(() => { if (active) setError('Insights could not be loaded.'); });
    return () => { active = false; };
  }, [start, today, employeeKey, roleKey]);

  const isStaff = roleKey === 'staff';
  const isManager = roleKey === 'branch_manager';
  const rate = attendanceRate(attendance);
  const pending = leaves.filter(item => item.status === 'Pending').length;
  const present = attendance.filter(item => ['Present', 'Late', 'Half-day'].includes(item.status)).length;
  const links = [
    ['attendance', '/attendance', isStaff ? 'My attendance' : 'Attendance'],
    ['leaves', '/leaves', isStaff ? 'My leave requests' : 'Leave requests'],
    ['attendance-reports', '/attendance-reports', 'Attendance reports'],
    ['staff-performance', '/staff-performance', 'Staff performance'],
    ['payroll', '/payroll', 'Payroll']
  ].filter(([key]) => role.nav.includes(key));
  const branchName = id => branches.find(branch => branch.id === id)?.name || 'Assigned branch';
  const people = employees.map(employee => {
    const records = attendance.filter(record => record.employeeId === employee.id);
    return { ...employee, days: records.length, rate: attendanceRate(records) };
  }).sort((a, b) => b.days - a.days || a.name.localeCompare(b.name));

  return <section className="card mb-5 p-5">
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-lg font-semibold">{isStaff ? 'My work insights' : isManager ? 'Branch staff insights' : roleKey === 'franchise_owner' ? 'Franchise staff insights' : 'Network staff insights'}</h2>
        <p className="text-sm text-slate-500">Last 30 days · {isStaff ? 'Your records' : isManager ? 'Assigned branch' : 'Authorized branches'}</p></div>
      <div className="flex flex-wrap gap-2">{links.map(([, path, label]) => <Link className="btn-ghost" key={path} to={path}>{label}</Link>)}</div>
    </div>
    {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[[isStaff ? 'Attendance days' : 'People in directory', isStaff ? attendance.length : employees.length],
        ['Attendance rate', rate === null ? '—' : `${rate}%`],
        ['Days attended', present], ['Pending leave requests', pending]].map(([label, value]) =>
        <div className="rounded-xl bg-slate-50 p-3" key={label}><p className="text-xl font-semibold">{value}</p><p className="text-xs text-slate-600">{label}</p></div>)}
    </div>
    {!isStaff && people.length > 0 && <div className="mt-4 overflow-x-auto"><table className="w-full">
      <thead><tr><th className="th">Employee</th>{!isManager && <th className="th">Branch</th>}<th className="th">Recorded days</th><th className="th">Attendance</th></tr></thead>
      <tbody className="divide-y divide-slate-100">{people.map(person => <tr key={person.id}>
        <td className="td font-medium">{person.name}</td>{!isManager && <td className="td">{branchName(person.branchId)}</td>}
        <td className="td">{person.days}</td><td className="td">{person.rate === null ? '—' : `${person.rate}%`}</td>
      </tr>)}</tbody></table></div>}
  </section>;
}

import { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Clock } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useScope } from '../hooks';
import { localDateKey } from '../data/restaurantOperations';
import { EmptyState, PageHeader } from '../components/ui/misc';
import { PrintButton, PrintReport } from '../components/ui/PrintReport';

const minutesBetween = (start, end) => Math.max(0, (new Date(end).getTime() - new Date(start).getTime()) / 60000);
const durationLabel = (minutes) => `${Math.round(minutes)} min`;
const rangeStart = (range) => {
  const date = new Date();
  if (range === 'daily') return localDateKey(date);
  if (range === 'weekly') date.setDate(date.getDate() - 6);
  else date.setDate(1);
  return localDateKey(date);
};

export default function FoodPreparation() {
  const { orders, branches } = useData();
  const { ids, scopeBranches } = useScope();
  const [range, setRange] = useState('daily');
  const [branchFilter, setBranchFilter] = useState('All');
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const start = rangeStart(range);
  const completedRows = useMemo(() => orders.flatMap((order) => {
    if (!ids.includes(order.branchId) || (branchFilter !== 'All' && order.branchId !== branchFilter)) return [];
    const record = { startedAt: order.prep_started_at, readyAt: order.prep_ready_at };
    if (!record?.startedAt) return [];
    const endedAt = record.readyAt || record.completedAt;
    if (!endedAt || localDateKey(new Date(endedAt)) < start) return [];
    const duration = minutesBetween(record.startedAt, endedAt);
    if (!Number.isFinite(duration)) return [];
    return [{
      order,
      record,
      duration,
      date: localDateKey(new Date(endedAt)),
      branchName: branches.find((branch) => branch.id === order.branchId)?.name || 'Unknown branch'
    }];
  }), [orders, ids, branchFilter, start, branches]);
  const current = orders.filter((order) => ids.includes(order.branchId)
    && (branchFilter === 'All' || order.branchId === branchFilter)
    && order.status === 'Preparing');
  const average = completedRows.length ? completedRows.reduce((sum, row) => sum + row.duration, 0) / completedRows.length : 0;
  const delayed = current.filter((order) => {
    const startedAt = order.prep_started_at;
    return startedAt && minutesBetween(startedAt, new Date(now)) > 15;
  }).length;
  const itemRows = useMemo(() => {
    const stats = new Map();
    completedRows.forEach(({ order, duration }) => order.lines.forEach((line) => {
      const currentItem = stats.get(line.name) || { name: line.name, total: 0, count: 0 };
      currentItem.total += duration;
      currentItem.count += 1;
      stats.set(line.name, currentItem);
    }));
    return [...stats.values()].map((item) => ({ name: item.name, average: Math.round(item.total / item.count) }))
      .sort((a, b) => b.average - a.average).slice(0, 10);
  }, [completedRows]);
  const branchRows = useMemo(() => {
    const stats = new Map();
    completedRows.forEach((row) => {
      const currentBranch = stats.get(row.order.branchId) || { name: row.branchName, total: 0, count: 0 };
      currentBranch.total += row.duration;
      currentBranch.count += 1;
      stats.set(row.order.branchId, currentBranch);
    });
    return [...stats.values()].map((item) => ({ name: item.name, average: Math.round(item.total / item.count), orders: item.count }));
  }, [completedRows]);
  const trendRows = useMemo(() => {
    const stats = new Map();
    completedRows.forEach(({ date, duration }) => {
      const day = new Date(`${date}T00:00:00`);
      const key = range === 'monthly' ? `Week ${Math.floor((day.getDate() - 1) / 7) + 1}` : date;
      const currentBucket = stats.get(key) || { name: key, total: 0, count: 0 };
      currentBucket.total += duration;
      currentBucket.count += 1;
      stats.set(key, currentBucket);
    });
    return [...stats.values()].map((item) => ({ name: item.name, average: Math.round(item.total / item.count), orders: item.count }));
  }, [completedRows, range]);
  const reportRows = completedRows.map(({ order, duration, date, branchName }) => ({
    Order: order.id,
    Branch: branchName,
    Date: date,
    Items: order.lines.map((line) => `${line.qty}× ${line.name}`).join(', '),
    'Actual prep time': durationLabel(duration)
  }));
  const reportAverage = completedRows.length ? durationLabel(average) : 'No captured measurements';

  return <>
    <PageHeader title="Food Preparation Time" subtitle="Preparation times recorded when orders move to Preparing and Ready" actions={<PrintButton targetId="preparation-print-report" label="Print / PDF" />} />
    <section className="card mb-5 p-4"><div className="grid gap-3 md:grid-cols-2"><select className="input" value={range} onChange={(event) => setRange(event.target.value)}><option value="daily">Daily · today</option><option value="weekly">Weekly · last 7 days</option><option value="monthly">Monthly · this month</option></select>{scopeBranches.length > 1 && <select className="input" value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}><option value="All">All authorized branches</option>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select>}</div></section>
    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[['Orders with timing', completedRows.length], ['Average actual time', completedRows.length ? durationLabel(average) : '—'], ['Currently preparing', current.length], ['Over 15-minute estimate', delayed]].map(([label, value]) => <div key={label} className="card p-4"><p className="text-2xl font-bold">{value}</p><p className="text-sm text-slate-500">{label}</p></div>)}
    </div>
    {completedRows.length ? <>
      <div className="mb-5 grid gap-5 xl:grid-cols-3">
        <section className="card p-4"><h2 className="font-semibold">Preparation time trend</h2><p className="mb-3 text-xs text-slate-500">{range === 'monthly' ? 'Weekly averages this month' : `${range} actual averages`}</p><div className="h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={trendRows} margin={{ left: 0, right: 12, bottom: 8 }}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis unit=" min" /><Tooltip formatter={(value) => [`${value} min`, 'Average']} /><Bar dataKey="average" fill="#3977a8" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div></section>
        <section className="card p-4"><h2 className="font-semibold">Average preparation time by menu item</h2><p className="mb-3 text-xs text-slate-500">Order duration is attributed to each item in that order; this is not item-level stopwatch data.</p><div className="h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={itemRows} layout="vertical" margin={{ left: 18, right: 18 }}><CartesianGrid strokeDasharray="3 3" /><XAxis type="number" unit=" min" /><YAxis type="category" dataKey="name" width={110} /><Tooltip formatter={(value) => [`${value} min`, 'Average']} /><Bar dataKey="average" fill="#1e6b45" radius={[0, 5, 5, 0]} /></BarChart></ResponsiveContainer></div></section>
        <section className="card p-4"><h2 className="font-semibold">Branch performance</h2><p className="mb-3 text-xs text-slate-500">Average captured duration for completed preparations in the selected period.</p><div className="h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={branchRows} margin={{ left: 4, right: 18 }}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis unit=" min" /><Tooltip formatter={(value) => [`${value} min`, 'Average']} /><Bar dataKey="average" fill="#2b8a5a" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div></section>
      </div>
      <section className="card overflow-hidden"><div className="flex items-center gap-2 border-b border-slate-100 p-4"><Clock size={17} className="text-brand-700" /><h2 className="font-semibold">Captured preparation records</h2></div><div className="overflow-x-auto"><table className="w-full min-w-[780px]"><thead><tr><th className="th">Order</th><th className="th">Branch</th><th className="th">Items</th><th className="th">Started</th><th className="th">Ready</th><th className="th">Actual</th></tr></thead><tbody className="divide-y divide-slate-100">{completedRows.map(({ order, record, duration, branchName }) => <tr key={order.id}><td className="td font-semibold">{order.id} {order.isSample && <span className="text-xs text-amber-700">Sample</span>}</td><td className="td">{branchName}</td><td className="td">{order.lines.map((line) => `${line.qty}× ${line.name}`).join(', ')}</td><td className="td">{new Date(record.startedAt).toLocaleString('en-IN')}</td><td className="td">{new Date(record.readyAt || record.completedAt).toLocaleString('en-IN')}</td><td className="td font-semibold">{durationLabel(duration)}</td></tr>)}</tbody></table></div></section>
    </> : <section className="card"><EmptyState title="No completed timing records" text="Move an order to Preparing and then Ready in Order Management to record its duration." /></section>}
    {current.length > 0 && <section className="card mt-5 overflow-hidden"><h2 className="border-b border-slate-100 p-4 font-semibold">In-progress preparations</h2><div className="divide-y divide-slate-100">{current.map((order) => {
      const startedAt = order.prep_started_at;
      return <div key={order.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm"><span>{order.id} · {order.lines.map((line) => line.name).join(', ')}</span><span className="font-medium">{startedAt ? `${Math.round(minutesBetween(startedAt, new Date(now)))} min elapsed · Estimated 15 min` : 'Start time not captured · no actual duration available'}</span></div>;
    })}</div></section>}
    {orders.some(o => ids.includes(o.branchId) && (branchFilter === 'All' || o.branchId === branchFilter) && o.status === 'Completed' && !o.prep_started_at) && <section className="card mt-5 p-4">
      <h2 className="font-semibold">Earlier orders without timing</h2>
      <p className="mb-3 text-sm text-slate-500">These orders were completed before timing was recorded.</p>
      {orders.filter(o => ids.includes(o.branchId) && (branchFilter === 'All' || o.branchId === branchFilter) && o.status === 'Completed' && !o.prep_started_at).slice(0, 10).map(o =>
        <p className="border-t py-2 text-sm" key={o.id}>{o.id} · {o.lines.map(l => l.name).join(', ')} · {localDateKey(new Date(o.date))}</p>)}
    </section>}
    <PrintReport id="preparation-print-report" title="Food preparation report" subtitle={`${range} · ${reportRows.length} timed order(s) · average ${reportAverage}`} branch={branchFilter === 'All' ? 'All authorized branches' : branches.find((item) => item.id === branchFilter)?.name || 'Selected branch'}>
      <table><thead><tr><th>Order</th><th>Branch</th><th>Date</th><th>Items</th><th>Actual prep time</th></tr></thead><tbody>{reportRows.map((row) => <tr key={row.Order}><td>{row.Order}</td><td>{row.Branch}</td><td>{row.Date}</td><td>{row.Items}</td><td>{row['Actual prep time']}</td></tr>)}</tbody></table>
    </PrintReport>
  </>;
}

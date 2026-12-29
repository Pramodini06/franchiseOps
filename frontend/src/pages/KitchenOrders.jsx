import { useEffect, useMemo, useState } from 'react';
import { Clock, Search } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { useScope } from '../hooks';
import { readRestaurantOperations, writeRestaurantOperations } from '../data/restaurantOperations';
import StatusBadge from '../components/ui/StatusBadge';
import { EmptyState, PageHeader } from '../components/ui/misc';
import { PrintButton, PrintReport } from '../components/ui/PrintReport';

const STAGES = [
  ['New', (order) => order.status === 'Placed'],
  ['Preparing', (order) => order.status === 'Preparing'],
  ['Ready', (order) => order.status === 'Ready'],
  ['Completed', (order) => order.status === 'Completed']
];
const minutesSince = (date, now) => Math.max(0, Math.floor((now - new Date(date).getTime()) / 60000));
const estimateFor = () => 15;

export default function KitchenOrders() {
  const { orders, branches, setOrderStatus, hasLiveData } = useData();
  const { ids, scopeBranches } = useScope();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState('All');
  const [stage, setStage] = useState('New');
  const [stored, setStored] = useState(readRestaurantOperations);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const list = useMemo(() => {
    const predicate = STAGES.find(([name]) => name === stage)?.[1];
    return orders.filter((order) => ids.includes(order.branchId)
      && (branchFilter === 'All' || order.branchId === branchFilter)
      && predicate(order)
      && `${order.id} ${order.customer} ${order.lines.map((line) => line.name).join(' ')}`.toLowerCase().includes(query.toLowerCase()))
      .sort((a, b) => new Date(a.date) - new Date(b.date));
  }, [orders, ids, branchFilter, stage, query]);
  const counts = STAGES.map(([name, predicate]) => [name, orders.filter((order) => ids.includes(order.branchId)
    && (branchFilter === 'All' || order.branchId === branchFilter) && predicate(order)).length]);
  const branchName = (id) => branches.find((branch) => branch.id === id)?.name || 'Unknown branch';

  const transition = async (order, status) => {
    try {
      await setOrderStatus(order.id, status);
      const current = stored.preparation[order.id] || {};
      const now = new Date().toISOString();
      const nextRecord = {
        ...current,
        ...(status === 'Preparing' ? { acceptedAt: current.acceptedAt || now, startedAt: current.startedAt || now } : {}),
        ...(status === 'Ready' ? { readyAt: now } : {}),
        ...(status === 'Completed' ? { completedAt: now } : {})
      };
      const next = { ...stored, preparation: { ...stored.preparation, [order.id]: nextRecord } };
      toast.success(`${order.id} marked ${status.toLowerCase()}.`);
      try {
        writeRestaurantOperations(next);
        setStored(next);
      } catch (storageError) {
        console.error('Order status saved, but its preparation timestamp could not be stored:', storageError);
        toast.error('Order status updated, but preparation timing could not be saved in this browser.');
      }
    } catch (error) {
      console.error(`Could not update kitchen order ${order.id}:`, error);
      toast.error(error.message || `Could not update ${order.id}.`);
    }
  };
  const getEstimate = (order) => estimateFor(order, stored.preparation);
  const isDelayed = (order) => {
    const prep = stored.preparation[order.id];
    if (order.status === 'Preparing' && prep?.startedAt) return minutesSince(prep.startedAt, now) > getEstimate(order);
    if (order.status === 'Placed') return minutesSince(order.date, now) > 10;
    return false;
  };

  return <>
    <PageHeader title="Kitchen Order Management" subtitle="Live kitchen board using the existing order records and status API" actions={<PrintButton targetId="kitchen-orders-print-report" label="Print / PDF" />} />
    <div className="mb-4 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
      Orders stay shared with Order Management. The existing API has no separate “Accepted” stage, table number or special-instructions fields; Accept &amp; start moves an order to Preparing.
    </div>
    <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">{counts.map(([name, count]) => <button key={name} onClick={() => setStage(name)} className={`card p-4 text-left ${stage === name ? 'ring-2 ring-brand-500' : ''}`}><p className="text-2xl font-bold">{count}</p><p className="text-sm text-slate-500">{name} orders</p></button>)}</div>
    <section className="card mb-5 p-4"><div className="grid gap-3 md:grid-cols-2"><div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Search order, customer or menu item…" value={query} onChange={(event) => setQuery(event.target.value)} /></div>{scopeBranches.length > 1 && <select className="input" value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}><option value="All">All authorized branches</option>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select>}</div><div className="mt-4 flex flex-wrap gap-2">{STAGES.map(([name]) => <button key={name} className={`rounded-lg px-3 py-2 text-sm font-medium ${stage === name ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600'}`} onClick={() => setStage(name)}>{name}</button>)}</div></section>
    {list.length ? <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{list.map((order) => {
      const preparation = stored.preparation[order.id] || {};
      const delay = isDelayed(order);
      return <article key={order.id} className={`card p-4 ${delay ? 'border-amber-300 ring-1 ring-amber-200' : ''}`}>
        <div className="flex items-start justify-between gap-3"><div><p className="font-bold">{order.id}</p><p className="mt-0.5 text-xs text-slate-500">{branchName(order.branchId)} · {order.type}</p></div><StatusBadge status={order.status === 'Placed' ? 'New' : order.status} /></div>
        <div className="mt-3 flex items-center justify-between border-b border-slate-100 pb-3"><p className="text-sm font-medium">{order.customer}</p><p className="text-xs text-slate-500">{new Date(order.date).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</p></div>
        <ul className="mt-3 space-y-1.5">{order.lines.map((line) => <li key={`${line.itemId}-${line.name}`} className="flex justify-between gap-3 text-sm"><span>{line.qty} × {line.name}</span><span className="text-slate-500">{line.qty} pcs</span></li>)}</ul>
        {preparation.startedAt && <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500"><Clock size={13} /> Started {new Date(preparation.startedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}{order.status === 'Preparing' && ` · ${minutesSince(preparation.startedAt, now)} min elapsed · ${getEstimate(order)} min estimate`}</p>}
        {delay && <p className="mt-3 rounded bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800">{order.status === 'Placed' ? 'New order waiting over 10 minutes' : 'Preparation time exceeds the 15-minute default estimate'}</p>}
        <div className="mt-4 flex justify-end">{order.status === 'Placed' && <button className="btn-primary" onClick={() => transition(order, 'Preparing')}>Accept &amp; start</button>}{order.status === 'Preparing' && <button className="btn-primary" onClick={() => transition(order, 'Ready')}>Mark ready</button>}{order.status === 'Ready' && <button className="btn-primary" onClick={() => transition(order, 'Completed')}>Complete order</button>}</div>
      </article>;
    })}</section> : <section className="card"><EmptyState title={`No ${stage.toLowerCase()} orders`} text="New orders from the existing Order Management module will appear here." /></section>}
    <p className="mt-4 text-xs text-slate-500">Preparation timing is captured in this browser when this board updates an order. Orders changed elsewhere may not have a recorded start/end time.</p>
    <PrintReport id="kitchen-orders-print-report" title="Kitchen order report" subtitle={`${list.length} ${stage.toLowerCase()} order(s)`} branch={branchFilter === 'All' ? 'All authorized branches' : branchName(branchFilter)}>
      {!hasLiveData && <p className="mb-3 text-xs">Backend unavailable — this report reflects the currently displayed sample orders.</p>}
      <table><thead><tr><th>Order</th><th>Branch</th><th>Customer</th><th>Type</th><th>Items</th><th>Status</th><th>Placed</th><th>Prep start</th></tr></thead><tbody>{list.map((order) => <tr key={order.id}><td>{order.id}</td><td>{branchName(order.branchId)}</td><td>{order.customer}</td><td>{order.type}</td><td>{order.lines.map((line) => `${line.qty}× ${line.name}`).join(', ')}</td><td>{order.status}</td><td>{new Date(order.date).toLocaleString('en-IN')}</td><td>{stored.preparation[order.id]?.startedAt ? new Date(stored.preparation[order.id].startedAt).toLocaleString('en-IN') : 'Not captured'}</td></tr>)}</tbody></table>
    </PrintReport>
  </>;
}

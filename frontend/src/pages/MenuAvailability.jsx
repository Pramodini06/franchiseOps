import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useScope } from '../hooks';
import { EmptyState, PageHeader } from '../components/ui/misc';
import { fmtINR } from '../utils/format';

export default function MenuAvailability() {
  const { menu, refresh } = useData();
  const { role } = useAuth();
  const { scopeBranches, ids } = useScope();
  const toast = useToast();
  const [branch, setBranch] = useState('All');
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const loadHistory = useCallback(() => {
    api('/menu-availability/history').then(setHistory).catch(e => setError(e.message));
  }, []);
  useEffect(loadHistory, [loadHistory]);
  const rows = menu.flatMap(item => item.branches.filter(id => ids.includes(id) && (branch === 'All' || branch === id))
    .filter(() => item.name.toLowerCase().includes(query.toLowerCase()))
    .map(id => ({ item, id, available: item.branchAvailability?.[id] ?? item.available })));
  const change = async ({ item, id, available }) => {
    setBusy(item.id + id);
    try {
      await api('/menu-availability/' + item.id + '/' + id, { method: 'PUT', body: JSON.stringify({ available: !available }) });
      await refresh();
      loadHistory();
      toast.success('Branch availability updated.');
    } catch (e) { toast.error(e.message); } finally { setBusy(''); }
  };
  return <>
    <PageHeader title="Menu Availability" subtitle="Manage availability separately for each branch" />
    <div className="card mb-4 grid gap-3 p-4 md:grid-cols-2">
      <input className="input" placeholder="Search menu items" value={query} onChange={e => setQuery(e.target.value)} />
      <select className="input" value={branch} onChange={e => setBranch(e.target.value)}>
        <option value="All">All authorized branches</option>
        {scopeBranches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
    </div>
    <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {scopeBranches.filter(b => branch === 'All' || branch === b.id).map(b => {
        const items = rows.filter(r => r.id === b.id);
        return <div className="card p-3" key={b.id}><p className="font-semibold">{b.name}</p>
          <p className="text-sm text-slate-500">{items.length} items · {items.filter(r => r.available).length} available</p>
        </div>;
      })}
    </div>
    <section className="card overflow-x-auto">
      {rows.length ? <table className="w-full"><thead><tr>{['Menu item','Branch','Price','Availability'].map(h => <th key={h} className="th">{h}</th>)}</tr></thead>
        <tbody>{rows.map(row => <tr key={row.item.id + row.id}>
          <td className="td font-semibold">{row.item.name}</td>
          <td className="td">{scopeBranches.find(b => b.id === row.id)?.name}</td>
          <td className="td">{fmtINR(row.item.price)}</td>
          <td className="td">{role.canEditMenu ? <button className={row.available ? 'btn-ghost' : 'btn-primary'} disabled={!!busy} onClick={() => change(row)}>{row.available ? 'Available · mark sold out' : 'Sold out · mark available'}</button> : row.available ? 'Available' : 'Sold out'}</td>
        </tr>)}</tbody></table> : <EmptyState title="No menu items found" text="Change your filters or assign menu items to this branch in Menu Management." />}
    </section>
    {role.canEditMenu && <Link className="btn-ghost mt-3" to="/menu">Open Menu Management</Link>}
    <section className="card mt-5 p-4"><h2 className="mb-3 font-semibold">Availability history</h2>
      {error && <p className="text-red-700">{error}</p>}
      {history.length ? history.filter(r => branch === 'All' || r.branch_id === branch).slice(0, 20).map(r => <p className="border-b py-2 text-sm" key={r.id}>{r.name} · {scopeBranches.find(b => b.id === r.branch_id)?.name} · {r.available ? 'Available' : 'Sold out'} · {new Date(r.changed_at).toLocaleString('en-IN')}</p>) : <p className="text-sm text-slate-500">No availability changes recorded yet.</p>}
    </section>
  </>;
}

import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { useToast } from '../context/ToastContext';

export default function MonthlyBranchBudgets({ month, branches, canEdit }) {
  const [rows, setRows] = useState([]);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const load = useCallback(async () => {
    try { setRows(await api('/targets?month=' + month)); setError(''); }
    catch (e) { setError(e.message); }
  }, [month]);
  useEffect(() => { load(); setEditing(null); }, [load]);
  const save = async () => {
    if (!editing || editing.revenueTarget === '' || editing.expenseBudget === '' ||
      ![editing.revenueTarget, editing.expenseBudget].every(v => Number.isFinite(Number(v)) && Number(v) >= 0)) {
      toast.error('Enter valid non-negative amounts.'); return;
    }
    setBusy(true);
    try {
      await api('/targets/' + editing.branchId + '/' + month, { method: 'PUT', body: JSON.stringify({
        revenueTarget: Number(editing.revenueTarget), expenseBudget: Number(editing.expenseBudget)
      }) });
      setEditing(null); await load(); toast.success('Monthly budget saved.');
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  const money = n => '₹' + Number(n || 0).toLocaleString('en-IN');
  return <section className="card mb-5 p-4">
    <h2 className="font-semibold">Monthly revenue targets and expense budgets</h2>
    <p className="mb-3 text-sm text-slate-500">{month} · Existing database budgets</p>
    {error && <p className="text-red-700">{error}</p>}
    <div className="overflow-x-auto"><table className="w-full"><thead><tr>{['Branch','Revenue target','Expense budget','Action'].map(h => <th className="th" key={h}>{h}</th>)}</tr></thead>
      <tbody>{branches.map(b => {
        const r = rows.find(x => x.branchId === b.id);
        const active = editing?.branchId === b.id;
        return <tr key={b.id}><td className="td">{b.name}</td>
          <td className="td">{active ? <input className="input" type="number" min="0" value={editing.revenueTarget} onChange={e => setEditing({...editing, revenueTarget:e.target.value})} /> : r ? money(r.revenueTarget) : 'Not set'}</td>
          <td className="td">{active ? <input className="input" type="number" min="0" value={editing.expenseBudget} onChange={e => setEditing({...editing, expenseBudget:e.target.value})} /> : r ? money(r.expenseBudget) : 'Not set'}</td>
          <td className="td">{canEdit && (active ? <div className="flex gap-2"><button className="btn-primary" disabled={busy} onClick={save}>Save</button><button className="btn-ghost" onClick={() => setEditing(null)}>Cancel</button></div>
            : <button className="btn-ghost" onClick={() => setEditing({branchId:b.id, revenueTarget:r?.revenueTarget ?? '', expenseBudget:r?.expenseBudget ?? ''})}>{r ? 'Edit' : 'Set budget'}</button>)}</td>
        </tr>;
      })}</tbody></table></div>
  </section>;
}

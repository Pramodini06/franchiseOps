import { useState } from 'react';
import { api } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';

export default function OrderClassificationNotice() {
  const { orders, branches, refresh, hasLiveData } = useData();
  const { roleKey } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const unknown = orders.filter((order) => typeof order.isSample !== 'boolean');
  const canClassify = ['super_admin', 'franchise_owner'].includes(roleKey);
  if (!hasLiveData || !unknown.length) return null;
  const choose = (id) => setSelected((old) => old.includes(id) ? old.filter((x) => x !== id) : [...old, id]);
  const classify = async (isSample) => {
    if (!selected.length) return;
    setBusy(true);
    try {
      const result = await api('/orders/classify-unmarked', { method: 'PATCH', body: JSON.stringify({ ids: selected, isSample }) });
      setSelected([]); await refresh(); toast.success(`${result.updated} order(s) classified.`);
    } catch (error) { toast.error(error.message); } finally { setBusy(false); }
  };
  return <details className="mb-4 text-sm text-slate-600"><summary className="cursor-pointer">Review older order labels</summary><div className="mt-2">
    <p>{unknown.length} older order(s) have no sample label. Reports currently include them until reviewed.</p>
    {canClassify ? <>
      <button className="mt-2 font-semibold underline" onClick={() => setOpen(!open)}>{open ? 'Close review' : 'Review orders'}</button>
      {open && <div className="mt-3 space-y-3">
        <label className="flex items-center gap-2"><input type="checkbox" checked={selected.length === unknown.length} onChange={(e) => setSelected(e.target.checked ? unknown.map((o) => o.id) : [])} /> Select all {unknown.length} unmarked orders</label>
        <div className="max-h-72 overflow-auto rounded bg-white p-2">
          {unknown.map((order) => <label key={order.id} className="flex items-center gap-2 border-b border-slate-100 py-2">
            <input type="checkbox" checked={selected.includes(order.id)} onChange={() => choose(order.id)} />
            <span>{order.id} · {branches.find((b) => b.id === order.branchId)?.name || order.branchId} · {String(order.date).slice(0, 10)}</span>
          </label>)}
        </div>
        <div className="flex flex-wrap gap-2"><button className="btn-primary" disabled={busy || !selected.length} onClick={() => classify(false)}>Mark as real</button>
          <button className="btn-ghost" disabled={busy || !selected.length} onClick={() => classify(true)}>Mark as demo</button></div>
      </div>}
    </> : <p className="mt-1">Ask a super admin or franchise owner to review these orders.</p>}
  </div></details>;
}

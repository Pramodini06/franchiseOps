import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api';
import { useData } from '../../context/DataContext';
import { useScope } from '../../hooks';
import { useToast } from '../../context/ToastContext';
import { EmptyState, Field, PageHeader } from '../ui/misc';
import StockTransfersPanel from './StockTransfersPanel';
import { LedgerPanel, WastagePanel } from './StockOps';
import ExpiryTracking from '../../pages/ExpiryTracking';

const titles = { transfers: 'Stock transfers', wastage: 'Food wastage', history: 'Stock history',
  adjustments: 'Stock adjustments', valuation: 'Inventory valuation' };

function AdjustmentPanel() {
  const { inventory, refresh } = useData();
  const { ids, scopeBranches } = useScope();
  const toast = useToast();
  const [form, setForm] = useState({ item: '', direction: 'Increase', quantity: '', reason: '', expiry: '' });
  const [busy, setBusy] = useState(false);
  const items = inventory.filter((item) => ids.includes(item.branchId));
  const save = async () => {
    if (!form.item || !(Number(form.quantity) > 0) || form.reason.trim().length < 2) {
      toast.error('Choose an item, quantity and reason.'); return;
    }
    setBusy(true);
    try {
      await api(`/inventory/${form.item}/adjustments`, { method: 'POST', body: JSON.stringify({
        delta: Number(form.quantity) * (form.direction === 'Increase' ? 1 : -1),
        reason: form.reason.trim(), expiryDate: form.direction === 'Increase' ? form.expiry || null : null,
      }) });
      await refresh();
      setForm({ item: '', direction: 'Increase', quantity: '', reason: '', expiry: '' });
      toast.success('Stock adjustment saved to the shared ledger.');
    } catch (error) { toast.error(error.message); } finally { setBusy(false); }
  };
  return <div className="card space-y-4 p-4">
    <Field label="Inventory item"><select className="input" value={form.item} onChange={(e) => setForm({ ...form, item: e.target.value })}>
      <option value="">Choose item</option>{items.map((item) => <option key={item.id} value={item.id}>
        {item.name} · {scopeBranches.find((b) => b.id === item.branchId)?.name} · {item.quantity} {item.unit}
      </option>)}</select></Field>
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Direction"><select className="input" value={form.direction} onChange={(e) => setForm({ ...form, direction: e.target.value })}><option>Increase</option><option>Decrease</option></select></Field>
      <Field label="Quantity"><input className="input" type="number" min="0.0001" step="any" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></Field>
    </div>
    <Field label="Reason"><input className="input" maxLength={120} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
    {form.direction === 'Increase' && <Field label="Expiry date (optional)"><input className="input" type="date" value={form.expiry} onChange={(e) => setForm({ ...form, expiry: e.target.value })} /></Field>}
    <button className="btn-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save adjustment'}</button>
  </div>;
}

function ValuationPanel() {
  const { scopeBranches } = useScope();
  const [branch, setBranch] = useState('All');
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    setError('');
    api(`/stock-valuation${branch === 'All' ? '' : `?branchId=${encodeURIComponent(branch)}`}`)
      .then(setRows).catch((e) => setError(e.message));
  }, [branch]);
  useEffect(load, [load]);
  const money = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  return <div className="card p-4">
    <select className="input mb-4" value={branch} onChange={(e) => setBranch(e.target.value)}><option value="All">All outlets</option>{scopeBranches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
    <p className="mb-3 font-semibold">Recorded batch value · {money(rows.reduce((sum, r) => sum + r.value, 0))}</p>
    {error && <p className="text-red-600">{error}</p>}
    {rows.length ? <div className="overflow-x-auto"><table className="w-full"><thead><tr>{['Item', 'Outlet', 'Available', 'Value', 'Unpriced quantity'].map((h) => <th className="th" key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r.id}>
      <td className="td">{r.name}</td><td className="td">{scopeBranches.find((b) => b.id === r.branchId)?.name || r.branchId}</td><td className="td">{r.quantity} {r.unit}</td><td className="td">{money(r.value)}</td><td className="td">{r.unpricedQuantity} {r.unit}</td>
    </tr>)}</tbody></table></div> : <EmptyState title="No inventory records" />}
  </div>;
}

export default function SharedStockWorkspace({ tab }) {
  if (tab === 'expiry') return <ExpiryTracking />;
  return <>
    <PageHeader title={titles[tab]} subtitle="Records from the shared inventory ledger" />
    {tab === 'transfers' && <StockTransfersPanel />}
    {tab === 'wastage' && <WastagePanel />}
    {tab === 'history' && <LedgerPanel />}
    {tab === 'adjustments' && <AdjustmentPanel />}
    {tab === 'valuation' && <ValuationPanel />}
  </>;
}

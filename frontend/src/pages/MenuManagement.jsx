import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Pencil, Plus, Search, Trash2, Store } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { useFakeLoad, usePagination, useScope } from '../hooks';
import { CATEGORIES, CATEGORY_STYLE } from '../data/menu';
import { readRestaurantOperations, writeRestaurantOperations } from '../data/restaurantOperations';
import { fmtINR } from '../utils/format';
import MenuFormModal from '../components/menu/MenuFormModal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Pagination from '../components/ui/Pagination';
import { CardSkeleton, EmptyState, PageHeader, Switch } from '../components/ui/misc';

function FoodImage({ item }) {
  const [bad, setBad] = useState(false);
  if (item.image && !bad) return <img src={item.image} alt={item.name} onError={() => setBad(true)} className="h-full w-full object-cover" />;
  return <div className={`flex h-full w-full items-center justify-center bg-gradient-to-br text-6xl ${CATEGORY_STYLE[item.category]}`}>{item.emoji}</div>;
}

export default function MenuManagement() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { role } = useAuth();
<<<<<<< HEAD
  const { menu, branches, addMenuItem, updateMenuItem, deleteMenuItem } = useData();
=======
  const { menu, addMenuItem, updateMenuItem, deleteMenuItem, hasLiveData, inventory } = useData();
  const { scopeBranches: myBranches, ids } = useScope();
>>>>>>> 6ec5001 (Updated project files)
  const toast = useToast();
  const loading = useFakeLoad();
  const can = role.canEditMenu;
  const [q, setQ] = useState(''); const [cat, setCat] = useState('All'); const [branch, setBranch] = useState('All');
  const [form, setForm] = useState({ open: false, item: null });
  const [del, setDel] = useState(null);
  const [availabilityFilter, setAvailabilityFilter] = useState('All');
  const [recipeRows, setRecipeRows] = useState([]);
  const [stored, setStored] = useState(readRestaurantOperations);
  const availabilityView = searchParams.get('view') === 'availability';

  useEffect(() => {
    if (searchParams.get('new') !== '1' || !can) return;
    setForm({ open: true, item: null });
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('new');
      return next;
    }, { replace: true });
  }, [searchParams, setSearchParams, can]);

  useEffect(() => {
    if (!role.canManageInventory) return;
    let active = true;
    api('/recipes').then((rows) => { if (active) setRecipeRows(rows); })
      .catch((error) => { console.error('Could not load recipes for menu availability:', error.message); });
    return () => { active = false; };
  }, [role.canManageInventory]);

  const hasStockRisk = (item) => {
    if (!role.canManageInventory || !inventory.length || !recipeRows.length) return false;
    const branchIds = item.branches.filter((id) => ids.includes(id) && (branch === 'All' || branch === id));
    return branchIds.some((branchId) => {
      const recipe = recipeRows.find((row) => row.menuItemId === item.id && row.branchId === branchId);
      return recipe?.ingredients.some((line) => {
        const stock = inventory.find((record) => record.branchId === branchId
          && record.name.toLowerCase() === line.ingredientName.toLowerCase()
          && record.unit.toLowerCase() === line.unit.toLowerCase());
        return !stock || Number(stock.quantity) < Number(line.quantityPerServing);
      });
    });
  };
  const canChangeAvailability = (item) => can && item.branches.every((id) => ids.includes(id));
  const list = menu.filter((m) => (cat === 'All' || m.category === cat)
    && (branch === 'All' || m.branches.includes(branch))
    && `${m.name} ${m.description}`.toLowerCase().includes(q.toLowerCase())
    && (!availabilityView
      || availabilityFilter === 'All'
      || (availabilityFilter === 'Available' && m.available)
      || (availabilityFilter === 'Unavailable' && !m.available)
      || (availabilityFilter === 'At risk' && hasStockRisk(m))));
  const pg = usePagination(list, 8);

  const save = (data) => {
    if (form.item) { updateMenuItem(form.item.id, data); toast.success(`${data.name} updated.`); }
    else { addMenuItem(data); toast.success(`${data.name} added to the menu.`); }
    setForm({ open: false, item: null });
  };
  const toggle = async (m, v) => {
    try {
      await updateMenuItem(m.id, { available: v });
      const event = { id: `${Date.now()}-${m.id}`, itemId: m.id, itemName: m.name, available: v, branchIds: m.branches, date: new Date().toISOString() };
      const next = { ...stored, menuAvailabilityHistory: [event, ...stored.menuAvailabilityHistory] };
      try {
        writeRestaurantOperations(next);
        setStored(next);
        toast.success(`${m.name} marked ${v ? 'available' : 'unavailable'}.`);
      } catch (error) {
        console.error('Menu availability updated, but history could not be stored locally:', error);
        toast.error('Availability updated, but its history could not be saved in this browser.');
      }
    } catch (error) { toast.error(error.message || `Could not update ${m.name}.`); }
  };

  return (
    <>
<<<<<<< HEAD
      <PageHeader title="Menu Management" subtitle={`${menu.length} items across ${CATEGORIES.length} categories${can ? '' : ' · view only'}`} actions={can && <button className="btn-primary" onClick={() => setForm({ open: true, item: null })}><Plus size={16} /> Add food item</button>} />
=======
      <PageHeader title={availabilityView ? 'Menu Availability' : 'Menu Management'} subtitle={`${menu.length} items across ${CATEGORIES.length} categories${can ? '' : ' · view only'}`} actions={<><PrintButton targetId="menu-print-report" />{can && <button className="btn-primary" onClick={() => setForm({ open: true, item: null })}><Plus size={16} /> Add food item</button>}</>} />
      {availabilityView && <div className="mb-4 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">Availability reuses the existing menu flag. The API stores one availability value per menu item, not per branch; changes affect every branch listed for that item. Stock warnings use exact recipe/inventory name and unit matches.</div>}
>>>>>>> 6ec5001 (Updated project files)
      <div className="card mb-6 p-4">
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Search food items…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className="input md:w-64" value={branch} onChange={(e) => setBranch(e.target.value)}><option value="All">All branches</option>{myBranches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
          {availabilityView && <select className="input md:w-48" value={availabilityFilter} onChange={(e) => setAvailabilityFilter(e.target.value)}><option>All</option><option>Available</option><option>Unavailable</option><option>At risk</option></select>}
        </div>
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">{['All', ...CATEGORIES].map((c) => <button key={c} onClick={() => setCat(c)} className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition ${cat === c ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{c}</button>)}</div>
      </div>

      {loading ? <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <CardSkeleton key={i} className="h-72" />)}</div>
        : list.length === 0 ? <div className="card"><EmptyState /></div> : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">{pg.slice.map((m) => (
          <div key={m.id} className={`card group overflow-hidden transition hover:shadow-lg ${m.available ? '' : 'opacity-75'}`}>
            <div className="relative h-36 overflow-hidden"><FoodImage item={m} />
              <span className={`absolute left-3 top-3 flex h-5 w-5 items-center justify-center rounded border-2 bg-white ${m.veg ? 'border-emerald-600' : 'border-red-600'}`}><span className={`h-2 w-2 rounded-full ${m.veg ? 'bg-emerald-600' : 'bg-red-600'}`} /></span>
              <span className="absolute right-3 top-3 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-slate-700">{m.category}</span>
            </div>
            <div className="p-4">
              <div className="flex items-start justify-between gap-2"><h3 className="font-semibold leading-tight">{m.name}</h3><span className="font-bold text-brand-700">{fmtINR(m.price)}</span></div>
              <p className="mt-1 line-clamp-2 h-10 text-xs text-slate-500">{m.description}</p>
              <p className="mt-2 flex items-center gap-1 text-xs text-slate-500"><Store size={12} /> {m.branches.length} branch{m.branches.length !== 1 && 'es'}</p>
              {availabilityView && hasStockRisk(m) && <p className="mt-2 rounded bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800">Insufficient or untracked recipe stock</p>}
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-600"><Switch checked={m.available} onChange={(v) => toggle(m, v)} disabled={!canChangeAvailability(m)} />{m.available ? 'Available' : 'Sold out'}</label>
                {can && <div className="flex"><button className="icon-btn" onClick={() => setForm({ open: true, item: m })}><Pencil size={15} /></button><button className="icon-btn hover:!bg-red-50 hover:!text-red-600" onClick={() => setDel(m)}><Trash2 size={15} /></button></div>}
              </div>
              {can && !canChangeAvailability(m) && <p className="mt-2 text-[11px] text-slate-500">This menu item is shared outside your branch scope and cannot be changed here.</p>}
            </div>
          </div>))}</div>)}
      {!loading && list.length > 0 && <div className="card mt-6"><Pagination {...pg} onChange={pg.setPage} /></div>}
      {availabilityView && <section className="card mt-5 overflow-hidden"><h2 className="border-b border-slate-100 p-4 font-semibold">Recent availability history · browser-local</h2>{stored.menuAvailabilityHistory.length ? <div className="divide-y divide-slate-100">{stored.menuAvailabilityHistory.filter((event) => event.branchIds.some((id) => ids.includes(id))).slice(0, 8).map((event) => <div key={event.id} className="flex flex-wrap justify-between gap-2 p-3 text-sm"><span>{event.itemName} marked {event.available ? 'available' : 'unavailable'}</span><span className="text-xs text-slate-500">{new Date(event.date).toLocaleString('en-IN')}</span></div>)}</div> : <p className="p-4 text-sm text-slate-500">No availability changes have been recorded in this browser.</p>}</section>}

      <MenuFormModal open={form.open} item={form.item} onClose={() => setForm({ open: false, item: null })} onSave={save} />
      <ConfirmDialog open={!!del} title="Delete food item?" message={`“${del?.name}” will be removed from every branch menu.`} onCancel={() => setDel(null)} onConfirm={() => { deleteMenuItem(del.id); toast.success(`${del.name} deleted.`); setDel(null); }} />
    </>
  );
}

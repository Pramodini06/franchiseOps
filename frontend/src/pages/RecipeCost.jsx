import { Link } from 'react-router-dom';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, RefreshCw } from 'lucide-react';
import { api } from '../api';
import { useData } from '../context/DataContext';
import { useScope } from '../hooks';
import { fmtINR } from '../utils/format';
import { EmptyState, PageHeader } from '../components/ui/misc';
import { PrintButton, PrintReport } from '../components/ui/PrintReport';

const csv = (rows) => {
  if (!rows.length) return;
  const quote = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const content = [Object.keys(rows[0]), ...rows.map((row) => Object.values(row))]
    .map((row) => row.map(quote).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([`\uFEFF${content}`,], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'recipe-cost-report.csv';
  anchor.click();
  URL.revokeObjectURL(url);
};

export default function RecipeCost() {
  const { menu, inventory, branches } = useData();
  const { ids, scopeBranches } = useScope();
  const [recipes, setRecipes] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [branchFilter, setBranchFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [recipeRows, purchaseRows] = await Promise.all([api('/recipes'), api('/purchases')]);
      setRecipes(recipeRows);
      setPurchases(purchaseRows);
    } catch (error) { setLoadError(error.message || 'Could not load recipe costs.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const latestCosts = useMemo(() => {
    const costs = new Map();
    purchases.filter((purchase) => ids.includes(purchase.branchId) && purchase.status === 'Received').forEach((purchase) => {
      (purchase.lines || []).forEach((line) => {
        const name = line.itemName || inventory.find((item) => item.id === (line.inventory_id || line.inventoryId))?.name;
        const item = inventory.find((stock) => stock.branchId === purchase.branchId
          && stock.name.toLowerCase() === String(name || '').toLowerCase());
        const unit = line.unit || item?.unit || '';
        const cost = Number(line.unit_cost ?? line.unitCost);
        if (!name || !unit || !Number.isFinite(cost) || cost <= 0) return;
        const key = `${purchase.branchId}:${name.toLowerCase()}:${unit.toLowerCase()}`;
        const current = costs.get(key);
        const date = purchase.received_at || purchase.created_at || purchase.createdAt || '';
        if (!current || date > current.date) costs.set(key, { cost, date });
      });
    });
    return costs;
  }, [purchases, inventory, ids]);

  const allRecipes = useMemo(() => menu.flatMap(item => item.branches.filter(id => ids.includes(id)).map(branchId =>
    recipes.find(r => r.menuItemId === item.id && r.branchId === branchId) || {
      menuItemId: item.id, menuName: item.name, branchId,
      branchName: branches.find(b => b.id === branchId)?.name || '', ingredients: []
    }
  )), [menu, recipes, ids, branches]);
  const rows = useMemo(() => allRecipes.filter((recipe) => ids.includes(recipe.branchId)
    && (branchFilter === 'All' || recipe.branchId === branchFilter)
    && menu.some((item) => item.id === recipe.menuItemId && (categoryFilter === 'All' || item.category === categoryFilter))
    && `${recipe.menuName} ${recipe.branchName} ${recipe.ingredients.map((line) => line.ingredientName).join(' ')}`.toLowerCase().includes(query.toLowerCase()))
    .map((recipe) => {
      const menuItem = menu.find((item) => item.id === recipe.menuItemId);
      const ingredients = recipe.ingredients.map((line) => {
        const key = `${recipe.branchId}:${line.ingredientName.toLowerCase()}:${line.unit.toLowerCase()}`;
        const unitCost = latestCosts.get(key)?.cost;
        const cost = unitCost === undefined ? null : Number(line.quantityPerServing) * unitCost;
        return { ...line, unitCost, cost };
      });
      const missing = ingredients.filter((line) => line.cost === null);
      const knownCost = ingredients.reduce((sum, line) => sum + (line.cost || 0), 0);
      return {
        ...recipe,
        category: menuItem?.category || 'Uncategorized',
        sellingPrice: Number(menuItem?.price) || 0,
        ingredients,
        missing,
        knownCost,
        complete: ingredients.length > 0 && missing.length === 0,
        profit: ingredients.length > 0 && missing.length === 0 ? (Number(menuItem?.price) || 0) - knownCost : null
      };
    }), [allRecipes, ids, branchFilter, menu, categoryFilter, query, latestCosts]);
  const chartRows = rows.filter((row) => row.complete).map((row) => ({
    name: `${row.menuName} · ${branches.find((branch) => branch.id === row.branchId)?.short || row.branchName}`,
    cost: Number(row.knownCost.toFixed(2)),
    profit: Number(row.profit.toFixed(2))
  })).sort((a, b) => b.cost - a.cost).slice(0, 12);
  const missingCount = rows.filter((row) => !row.complete).length;
  const averageCost = rows.filter((row) => row.complete).length
    ? rows.filter((row) => row.complete).reduce((sum, row) => sum + row.knownCost, 0) / rows.filter((row) => row.complete).length
    : null;
  const reportRows = rows.map((row) => ({
    'Menu item': row.menuName,
    Branch: row.branchName,
    Category: row.category,
    'Selling price': fmtINR(row.sellingPrice),
    'Estimated cost / serving': row.complete ? fmtINR(row.knownCost) : `Incomplete (${row.missing.map((line) => line.ingredientName).join(', ')})`,
    'Estimated profit / serving': row.complete ? fmtINR(row.profit) : 'Unavailable'
  }));
  const categories = [...new Set(menu.filter((item) => item.branches.some((id) => ids.includes(id))).map((item) => item.category))];

  return <>
    <PageHeader title="Recipe Cost Calculation" subtitle="Estimated per-serving ingredient costs from received purchases" actions={<><button className="btn-ghost" onClick={() => csv(reportRows)}><Download size={15} /> Export CSV</button><PrintButton targetId="recipe-cost-print-report" label="Print / PDF" /><button className="btn-ghost" disabled={loading} onClick={load}><RefreshCw size={15} /> Refresh</button></>} />
    <section className="card mb-5 p-4"><div className="grid gap-3 md:grid-cols-3"><input className="input" placeholder="Search menu item or ingredient…" value={query} onChange={(event) => setQuery(event.target.value)} /><select className="input" value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}><option value="All">All authorized branches</option>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select><select className="input" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="All">All categories</option>{categories.map((category) => <option key={category}>{category}</option>)}</select></div></section>
    {loadError && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{loadError}</div>}
    <div className="mb-5 grid gap-3 sm:grid-cols-3"><div className="card p-4"><p className="text-2xl font-bold">{rows.length}</p><p className="text-sm text-slate-500">Menu item / branch entries</p></div><div className="card p-4"><p className="text-2xl font-bold">{averageCost === null ? '—' : fmtINR(averageCost)}</p><p className="text-sm text-slate-500">Average estimated cost / serving</p></div><div className="card p-4"><p className="text-2xl font-bold">{missingCount}</p><p className="text-sm text-slate-500">Recipes missing cost data</p></div></div>
    {chartRows.length > 0 && <section className="card mb-5 p-4"><h2 className="font-semibold">Estimated cost and margin by menu item</h2><p className="mb-3 text-xs text-slate-500">Only recipes with complete ingredient prices are charted.</p><div className="h-80"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartRows} margin={{ left: 8, right: 12, bottom: 58 }}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" angle={-30} textAnchor="end" interval={0} height={72} /><YAxis /><Tooltip formatter={(value) => [fmtINR(value), '']} /><Bar dataKey="cost" name="Cost" fill="#1e6b45" radius={[4, 4, 0, 0]} /><Bar dataKey="profit" name="Profit" fill="#f3a43b" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></section>}
    <section className="card overflow-hidden">{loading ? <div className="p-8 text-center text-sm text-slate-500">Loading recipe cost data…</div> : rows.length ? <div className="overflow-x-auto"><table className="w-full min-w-[1050px]"><thead><tr><th className="th">Menu item / branch</th><th className="th">Ingredients · unit cost</th><th className="th">Estimated cost</th><th className="th">Selling price</th><th className="th">Profit / serving</th></tr></thead><tbody className="divide-y divide-slate-100">{rows.map((row) => <tr key={`${row.menuItemId}:${row.branchId}`}><td className="td"><p className="font-semibold">{row.menuName}</p><p className="text-xs text-slate-500">{row.branchName} · {row.category}</p></td><td className="td">{!row.ingredients.length && <Link className="text-brand-700 underline" to="/supply?tab=recipes">Set up recipe</Link>}{row.ingredients.map((line, index) => <p key={`${line.ingredientName}-${index}`} className={line.cost === null ? 'text-amber-700' : 'text-slate-600'}>{line.ingredientName}: {line.quantityPerServing} {line.unit} × {line.unitCost === undefined ? 'cost unavailable' : fmtINR(line.unitCost)}</p>)}</td><td className="td font-semibold">{row.complete ? fmtINR(row.knownCost) : <span className="text-amber-700">Incomplete · {row.ingredients.length ? row.missing.map((line) => line.ingredientName).join(', ') : 'Recipe not configured'}</span>}</td><td className="td">{fmtINR(row.sellingPrice)}</td><td className="td font-semibold">{row.complete ? fmtINR(row.profit) : 'Unavailable'}</td></tr>)}</tbody></table></div> : <EmptyState title="No recipes to cost" text={loadError ? 'Recipe data could not be loaded.' : 'Create branch recipes in Recipe Management to calculate costs.'} />}</section>
    <PrintReport id="recipe-cost-print-report" title="Recipe cost report" subtitle={`${rows.length} recipe(s) · ${missingCount} with missing cost data`} branch={branchFilter === 'All' ? 'All authorized branches' : branches.find((branch) => branch.id === branchFilter)?.name || 'Selected branch'}>
      <table><thead><tr><th>Menu item</th><th>Branch</th><th>Category</th><th>Selling price</th><th>Estimated cost</th><th>Estimated profit</th></tr></thead><tbody>{reportRows.map((row, index) => <tr key={`${row['Menu item']}-${index}`}><td>{row['Menu item']}</td><td>{row.Branch}</td><td>{row.Category}</td><td>{row['Selling price']}</td><td>{row['Estimated cost / serving']}</td><td>{row['Estimated profit / serving']}</td></tr>)}</tbody></table>
    </PrintReport>
  </>;
}

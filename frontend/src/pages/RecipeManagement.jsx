import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { useScope } from '../hooks';
import { readRestaurantOperations, writeRestaurantOperations } from '../data/restaurantOperations';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Modal from '../components/ui/Modal';
import { EmptyState, Field, PageHeader } from '../components/ui/misc';

const recipeKey = (menuItemId, branchId) => `${menuItemId}:${branchId}`;
const newIngredient = () => ({ ingredientName: '', quantityPerServing: '1', unit: 'pcs' });

export default function RecipeManagement() {
  const { roleKey } = useAuth();
  const { branches, menu, inventory } = useData();
  const { scopeBranches, ids } = useScope();
  const toast = useToast();
  const navigate = useNavigate();
  const [recipes, setRecipes] = useState([]);
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('All');
  const [form, setForm] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [stored, setStored] = useState(readRestaurantOperations);
  const readOnly = roleKey === 'staff';

  const load = useCallback(async () => {
    setLoadError('');
    try { setRecipes(await api('/recipes')); }
    catch (error) { setLoadError(error.message || 'Could not load recipes.'); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const branchName = (id) => branches.find((branch) => branch.id === id)?.name || 'Unknown branch';
  const scopedMenu = menu.filter((item) => item.branches.some((branchId) => ids.includes(branchId)));
  const visible = useMemo(() => recipes.filter((recipe) => ids.includes(recipe.branchId)
    && (branchFilter === 'All' || recipe.branchId === branchFilter)
    && `${recipe.menuName} ${branchName(recipe.branchId)} ${recipe.ingredients.map((item) => item.ingredientName).join(' ')}`.toLowerCase().includes(search.toLowerCase())), [recipes, ids, branchFilter, search, branches]);

  const openNew = (branchId = scopeBranches[0]?.id || '', menuItemId = '') => {
    const item = menuItemId
      ? menu.find((entry) => entry.id === menuItemId && entry.branches.includes(branchId))
      : menu.find((entry) => entry.branches.includes(branchId)
        && !recipes.some((recipe) => recipe.menuItemId === entry.id && recipe.branchId === branchId));
    if (!item) { toast.error('There are no menu items available for this branch.'); return; }
    const existing = recipes.find((recipe) => recipe.menuItemId === item.id && recipe.branchId === branchId);
    if (existing) { openEdit(existing); return; }
    const metadata = readRestaurantOperations().recipeMeta[recipeKey(item.id, branchId)] || {};
    setForm({
      menuItemId: item.id,
      branchId,
      name: metadata.name || `${item.name} Recipe`,
      description: metadata.description || '',
      instructions: metadata.instructions || '',
      ingredients: [{ ...newIngredient() }]
    });
  };
  const openEdit = (recipe) => {
    const metadata = stored.recipeMeta[recipeKey(recipe.menuItemId, recipe.branchId)] || {};
    setForm({
      menuItemId: recipe.menuItemId,
      branchId: recipe.branchId,
      name: metadata.name || `${recipe.menuName} Recipe`,
      description: metadata.description || '',
      instructions: metadata.instructions || '',
      ingredients: recipe.ingredients.map((ingredient) => ({ ...ingredient, quantityPerServing: String(ingredient.quantityPerServing) }))
    });
  };
  const changeFormContext = (branchId, menuItemId) => {
    const recipe = recipes.find((item) => item.branchId === branchId && item.menuItemId === menuItemId);
    const metadata = readRestaurantOperations().recipeMeta[recipeKey(menuItemId, branchId)] || {};
    const item = menu.find((entry) => entry.id === menuItemId);
    setForm({
      ...form,
      branchId,
      menuItemId,
      name: metadata.name || `${item?.name || 'Menu item'} Recipe`,
      description: metadata.description || '',
      instructions: metadata.instructions || '',
      ingredients: recipe?.ingredients.map((line) => ({ ...line, quantityPerServing: String(line.quantityPerServing) })) || [{ ...newIngredient() }]
    });
  };
  const updateIngredient = (index, patch) => setForm((current) => ({
    ...current,
    ingredients: current.ingredients.map((ingredient, row) => row === index ? { ...ingredient, ...patch } : ingredient)
  }));
  const save = async () => {
    if (!form.name.trim() || !form.menuItemId || !form.branchId || !form.ingredients.length
      || form.ingredients.some((line) => !line.ingredientName.trim() || !line.unit.trim() || !Number.isFinite(Number(line.quantityPerServing)) || Number(line.quantityPerServing) <= 0)) {
      toast.error('Enter a recipe name and valid ingredient quantities.');
      return;
    }
    if (form.ingredients.length > 40) { toast.error('A recipe can contain at most 40 ingredients.'); return; }
    setBusy(true);
    try {
      await api(`/recipes/${form.menuItemId}/${form.branchId}`, {
        method: 'PUT',
        body: JSON.stringify({
          menuItemId: form.menuItemId,
          ingredients: form.ingredients.map((line) => ({
            ingredientName: line.ingredientName.trim(),
            quantityPerServing: Number(line.quantityPerServing),
            unit: line.unit.trim()
          }))
        })
      });
      const key = recipeKey(form.menuItemId, form.branchId);
      const next = {
        ...stored,
        recipeMeta: {
          ...stored.recipeMeta,
          [key]: { name: form.name.trim(), description: form.description.trim(), instructions: form.instructions.trim() }
        }
      };
      let metadataSaved = false;
      try {
        writeRestaurantOperations(next);
        setStored(next);
        metadataSaved = true;
      } catch (storageError) {
        console.error('Recipe ingredients saved, but recipe details could not be stored locally:', storageError);
        toast.error('Recipe ingredients were saved, but name, description and instructions could not be saved in this browser.');
      }
      setForm(null);
      await load();
      if (metadataSaved) toast.success('Recipe saved.');
    } catch (error) { toast.error(error.message || 'Could not save this recipe.'); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    const target = deleteTarget;
    if (!target) return;
    setBusy(true);
    try {
      await api(`/recipes/${target.menuItemId}/${target.branchId}`, { method: 'DELETE' });
      const nextMeta = { ...stored.recipeMeta };
      delete nextMeta[recipeKey(target.menuItemId, target.branchId)];
      const next = { ...stored, recipeMeta: nextMeta };
      let metadataCleared = false;
      try {
        writeRestaurantOperations(next);
        setStored(next);
        metadataCleared = true;
      } catch (storageError) {
        console.error('Recipe deleted from the recipe API, but local recipe details could not be cleared:', storageError);
        toast.error('Recipe was deleted, but its local details could not be cleared from this browser.');
      }
      setDeleteTarget(null);
      await load();
      if (metadataCleared) toast.success(`${target.menuName} recipe deleted.`);
    } catch (error) { toast.error(error.message || 'Could not delete this recipe.'); }
    finally { setBusy(false); }
  };
  const metadataFor = (recipe) => stored.recipeMeta[recipeKey(recipe.menuItemId, recipe.branchId)] || {};

  return <>
    <PageHeader title="Recipe Management" subtitle={readOnly ? 'View recipes and preparation instructions for your assigned branch' : 'Maintain ingredient recipes linked to existing menu items and stock deduction'} actions={!readOnly && <><button className="btn-ghost" onClick={() => navigate('/supply?tab=expenses')}>Other supply operations</button><button className="btn-primary" onClick={() => openNew()}><Plus size={16} /> Add recipe</button></>} />
    <div className="mb-4 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">Ingredient quantities are saved to the existing branch recipe API. Recipe names, descriptions and instructions are stored only in this browser because the API has no fields for them. Ingredient names and units must exactly match branch inventory for order stock deductions.</div>
    <section className="card mb-5 p-4"><div className="grid gap-3 md:grid-cols-2"><div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Search menu item or ingredient…" value={search} onChange={(event) => setSearch(event.target.value)} /></div><select className="input" value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}><option value="All">All authorized branches</option>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></div></section>
    {loadError && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{loadError}</div>}
    {visible.length ? <section className="grid gap-4 lg:grid-cols-2">{visible.map((recipe) => {
      const metadata = metadataFor(recipe);
      return <article className="card p-4" key={`${recipe.menuItemId}:${recipe.branchId}`}>
        <div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold">{metadata.name || `${recipe.menuName} Recipe`}</h2><p className="text-xs text-slate-500">{recipe.menuName} · {branchName(recipe.branchId)}</p></div>{!readOnly && <div className="flex"><button className="icon-btn" title="Edit recipe" onClick={() => openEdit(recipe)}><Pencil size={15} /></button><button className="icon-btn hover:!bg-red-50 hover:!text-red-600" title="Delete recipe" onClick={() => setDeleteTarget(recipe)}><Trash2 size={15} /></button></div>}</div>
        {metadata.description && <p className="mt-3 text-sm text-slate-600">{metadata.description}</p>}
        <h3 className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Ingredients per serving</h3>
        <ul className="mt-2 space-y-1 text-sm">{recipe.ingredients.map((line, index) => <li key={`${line.ingredientName}-${index}`} className="flex justify-between gap-3"><span>{line.ingredientName}</span><span className="text-slate-600">{line.quantityPerServing} {line.unit}</span></li>)}</ul>
        {metadata.instructions && <details className="mt-3 text-sm"><summary className="cursor-pointer font-medium text-brand-700">Preparation instructions</summary><p className="mt-2 whitespace-pre-wrap text-slate-600">{metadata.instructions}</p></details>}
      </article>;
    })}</section> : <section className="card"><EmptyState title={loadError ? 'Recipes unavailable' : 'No recipes configured'} text={loadError ? 'Resolve the API error, then retry.' : 'Add a recipe to an existing menu item to enable ingredient costing and stock deduction.'} /></section>}
    {!readOnly && <section className="card mt-5 p-4"><div className="flex items-start gap-3"><BookOpen size={18} className="mt-0.5 text-brand-700" /><div><h2 className="font-semibold">Menu items without a recipe</h2><p className="mb-3 text-sm text-slate-500">Create branch-specific recipes using the existing menu and inventory records.</p><div className="flex flex-wrap gap-2">{scopedMenu.filter((item) => scopeBranches.some((branch) => item.branches.includes(branch.id) && !recipes.some((recipe) => recipe.menuItemId === item.id && recipe.branchId === branch.id))).slice(0, 20).map((item) => <button key={item.id} className="btn-ghost text-xs" onClick={() => openNew(item.branches.find((id) => ids.includes(id)), item.id)}>{item.name}</button>)}</div></div></div></section>}
    <Modal open={!!form} onClose={() => setForm(null)} size="lg" title={form?.name || 'Recipe editor'} subtitle="One recipe is stored per menu item and branch" footer={<><button className="btn-ghost" onClick={() => setForm(null)}>Cancel</button><button className="btn-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save recipe'}</button></>}>
      {form && <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Branch"><select className="input" value={form.branchId} onChange={(event) => changeFormContext(event.target.value, menu.find((item) => item.branches.includes(event.target.value))?.id || '')}>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field>
          <Field label="Menu item"><select className="input" value={form.menuItemId} onChange={(event) => changeFormContext(form.branchId, event.target.value)}>{menu.filter((item) => item.branches.includes(form.branchId)).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
          <Field label="Recipe name"><input className="input" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
          <Field label="Description"><input className="input" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></Field>
          <Field label="Preparation instructions" className="sm:col-span-2"><textarea className="input min-h-20" value={form.instructions} onChange={(event) => setForm({ ...form, instructions: event.target.value })} /></Field>
        </div>
        <div><div className="mb-2 flex items-center justify-between"><h3 className="font-semibold">Ingredients</h3><button className="btn-ghost text-xs" onClick={() => setForm({ ...form, ingredients: [...form.ingredients, { ...newIngredient() }] })}><Plus size={14} /> Add ingredient</button></div>
          <div className="space-y-2">{form.ingredients.map((line, index) => {
            const options = inventory.filter((item) => item.branchId === form.branchId);
            const selectedInventory = options.find((item) => item.name.toLowerCase() === line.ingredientName.toLowerCase());
            return <div key={index} className="grid gap-2 rounded-lg border border-slate-100 p-2 sm:grid-cols-[1fr_130px_100px_auto]">
              <Field label="Ingredient"><input className="input" list={`ingredient-options-${index}`} value={line.ingredientName} onChange={(event) => {
                const stock = options.find((item) => item.name.toLowerCase() === event.target.value.toLowerCase());
                updateIngredient(index, { ingredientName: event.target.value, unit: stock?.unit || line.unit });
              }} /><datalist id={`ingredient-options-${index}`}>{options.map((item) => <option key={item.id} value={item.name} />)}</datalist></Field>
              <Field label="Qty / serving"><input className="input" type="number" step="0.01" min="0.01" value={line.quantityPerServing} onChange={(event) => updateIngredient(index, { quantityPerServing: event.target.value })} /></Field>
              <Field label="Unit"><input className="input" value={line.unit} onChange={(event) => updateIngredient(index, { unit: event.target.value })} placeholder={selectedInventory?.unit || 'kg'} /></Field>
              <button className="icon-btn mt-6 hover:!bg-red-50 hover:!text-red-600" disabled={form.ingredients.length === 1} aria-label="Remove ingredient" onClick={() => setForm({ ...form, ingredients: form.ingredients.filter((_, row) => row !== index) })}><Trash2 size={15} /></button>
            </div>;
          })}</div>
          <p className="mt-2 text-xs text-slate-500">Use the same ingredient name and unit as inventory so completed orders can deduct stock correctly.</p>
        </div>
      </div>}
    </Modal>
    <ConfirmDialog open={!!deleteTarget} title="Delete this recipe?" message={`Remove the branch recipe for ${deleteTarget?.menuName}? This also disables recipe-based ingredient cost and stock deduction for this item at that branch.`} onCancel={() => setDeleteTarget(null)} onConfirm={remove} />
  </>;
}

import { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import Modal from './ui/Modal';
import { EmptyState, Field } from './ui/misc';

export default function FranchiseManagerProfiles({ profiles, branches, canEdit, onSave }) {
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const open = (profile = null) => {
    setError('');
    setForm(profile ? { ...profile } : {
      id: '', name: '', email: '', phone: '', branchId: branches[0]?.id || '', status: 'Active'
    });
  };
  const save = () => {
    if (!form.name.trim() || !/^\S+@\S+\.\S+$/.test(form.email.trim()) || !form.branchId) {
      setError('Enter a name, valid email and branch.');
      return;
    }
    const next = { ...form, name: form.name.trim(), email: form.email.trim().toLowerCase(),
      id: form.id || `manager-profile-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` };
    if (profiles.some(item => item.id !== next.id && item.email.toLowerCase() === next.email)) {
      setError('A profile with this email already exists.');
      return;
    }
    const updated = form.id ? profiles.map(item => item.id === form.id ? next : item) : [...profiles, next];
    if (onSave(updated)) setForm(null);
  };
  const visible = profiles.filter(item => branches.some(branch => branch.id === item.branchId));
  return <section className="card my-5 overflow-hidden">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
      <div><h2 className="font-semibold">Franchise manager profiles</h2><p className="text-sm text-slate-500">Contact details and branch assignments</p></div>
      {canEdit && <button className="btn-primary" disabled={!branches.length} onClick={() => open()}><Plus size={16} /> Add manager profile</button>}
    </div>
    {visible.length ? <div className="overflow-x-auto"><table className="w-full min-w-[600px]">
      <thead><tr>{['Manager', 'Email', 'Phone', 'Branch', 'Status', 'Actions'].map(label => <th className="th" key={label}>{label}</th>)}</tr></thead>
      <tbody className="divide-y divide-slate-100">{visible.map(item => <tr key={item.id}>
        <td className="td font-medium">{item.name}</td><td className="td">{item.email}</td><td className="td">{item.phone || '—'}</td>
        <td className="td">{branches.find(branch => branch.id === item.branchId)?.name}</td><td className="td">{item.status}</td>
        <td className="td">{canEdit && <button className="icon-btn" title="Edit manager profile" onClick={() => open(item)}><Pencil size={15} /></button>}</td>
      </tr>)}</tbody></table></div> : <EmptyState title="No manager profiles" text="Add a profile to record a manager’s contact details and branch." />}
    <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Edit manager profile' : 'Add manager profile'}
      footer={<><button className="btn-ghost" onClick={() => setForm(null)}>Cancel</button><button className="btn-primary" onClick={save}>Save profile</button></>}>
      {form && <div className="grid gap-4 sm:grid-cols-2">
        {['name', 'email', 'phone'].map(key => <Field key={key} label={key[0].toUpperCase() + key.slice(1)}>
          <input className="input" type={key === 'email' ? 'email' : 'text'} value={form[key]} onChange={event => setForm({ ...form, [key]: event.target.value })} />
        </Field>)}
        <Field label="Branch"><select className="input" value={form.branchId} onChange={event => setForm({ ...form, branchId: event.target.value })}>
          {branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
        </select></Field>
        <Field label="Status"><select className="input" value={form.status} onChange={event => setForm({ ...form, status: event.target.value })}><option>Active</option><option>Inactive</option></select></Field>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </div>}
    </Modal>
  </section>;
}

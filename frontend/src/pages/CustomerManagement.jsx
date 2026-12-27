import { useEffect, useMemo, useState } from 'react';
import { Award, CalendarDays, Check, Clock3, Crown, Eye, Gift, MapPin, MessageSquareWarning, Pencil, Phone, Plus, Search, Send, ShoppingBag, Star, Users } from 'lucide-react';
import { api } from '../api';
import { createCustomerEvent, readCustomerManagement, writeCustomerManagement } from '../data/customerManagement';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { useScope } from '../hooks';
import Modal from '../components/ui/Modal';
import { EmptyState, Field, PageHeader } from '../components/ui/misc';
import { fmtDate, fmtINR } from '../utils/format';

const SECTIONS = {
  profiles: { title: 'Customer Profiles', subtitle: 'Customer records connected to order and payment history' },
  feedback: { title: 'Feedback & Reviews', subtitle: 'Review customer ratings and respond to feedback' },
  loyalty: { title: 'Loyalty Program', subtitle: 'Track purchase rewards, redemptions and point activity' },
  memberships: { title: 'Customer Memberships', subtitle: 'Manage membership plans, status and renewal dates' },
  complaints: { title: 'Complaint Management', subtitle: 'Track customer issues through resolution' }
};
const CATEGORIES = ['Food quality', 'Delivery', 'Payment', 'Order issues', 'Staff service'];
const COMPLAINT_STATUSES = ['New', 'In Progress', 'Resolved', 'Rejected'];
const money = (value) => fmtINR(Number(value) || 0);
const fullName = (name) => String(name || '').trim();
const customerKeyFor = (phone, name) => fullName(name).toLowerCase().replace(/\s+/g, ' ') || String(phone || '').replace(/\D/g, '');
const daysFromNow = (days) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString();
};
const daysUntil = (date) => Math.ceil((new Date(date).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000);
const sampleFeedback = (branchId) => [{
  id: 'preview-feedback-1',
  branchId,
  customer: 'Sneha Hegde',
  rating: 4,
  comment: 'Friendly service and a fresh meal. Delivery updates could be clearer.',
  created_at: '2026-11-18T12:15:00.000Z',
  status: 'New'
}];

function Stars({ value }) {
  return <span aria-label={`${value} out of 5 stars`} className="inline-flex items-center gap-0.5 text-amber-500">{Array.from({ length: 5 }, (_, index) => <Star key={index} size={14} fill={index < value ? 'currentColor' : 'none'} />)}</span>;
}

function Metric({ label, value, detail, icon: Icon, tone = 'brand' }) {
  const colors = { brand: 'bg-brand-50 text-brand-700', amber: 'bg-amber-50 text-amber-700', green: 'bg-emerald-50 text-emerald-700', violet: 'bg-violet-50 text-violet-700' };
  return <div className="card flex items-center gap-3 p-4"><div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${colors[tone]}`}><Icon size={19} /></div><div className="min-w-0"><p className="text-xl font-bold text-slate-900">{value}</p><p className="text-xs text-slate-500">{label}{detail && <span className="ml-1">{detail}</span>}</p></div></div>;
}

function StatusPill({ status }) {
  const colors = {
    New: 'bg-sky-50 text-sky-700',
    'In Progress': 'bg-amber-50 text-amber-700',
    Resolved: 'bg-emerald-50 text-emerald-700',
    Rejected: 'bg-slate-100 text-slate-600',
    Active: 'bg-emerald-50 text-emerald-700',
    Expired: 'bg-slate-100 text-slate-600',
    Cancelled: 'bg-red-50 text-red-700'
  };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${colors[status] || 'bg-slate-100 text-slate-600'}`}>{status}</span>;
}

export default function CustomerManagement({ section }) {
  const { orders, branches, menu, hasLiveData } = useData();
  const { scopeBranches, ids } = useScope();
  const { user } = useAuth();
  const toast = useToast();
  const [stored, setStored] = useState(readCustomerManagement);
  const [query, setQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState('All');

  const customers = useMemo(() => {
    const groups = new Map();
    orders.filter((order) => ids.includes(order.branchId)).forEach((order) => {
      const key = customerKeyFor(order.phone, order.customer);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(order);
    });
    return [...groups.entries()].map(([key, customerOrders]) => {
      const ordered = [...customerOrders].sort((a, b) => new Date(a.date) - new Date(b.date));
      const latest = [...ordered].sort((a, b) => new Date(b.date) - new Date(a.date))[0];
      const firstBranch = branches.find((branch) => branch.id === ordered[0]?.branchId);
      const base = {
        key,
        name: fullName(latest.customer),
        phone: latest.phone || '',
        email: `${fullName(latest.customer).toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') || 'customer'}@example.com`,
        address: firstBranch?.address || 'Address not provided',
        registeredAt: ordered[0]?.date || '',
        orderCount: customerOrders.filter((order) => order.status !== 'Cancelled').length,
        spend: customerOrders.filter((order) => order.status !== 'Cancelled').reduce((total, order) => total + Number(order.total || 0), 0),
        orders: [...customerOrders].sort((a, b) => new Date(b.date) - new Date(a.date)),
        branchIds: [...new Set(customerOrders.map((order) => order.branchId))]
      };
      return { ...base, ...(stored.profiles[key] || {}) };
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [orders, ids, branches, stored.profiles]);

  const persist = (next) => {
    try {
      writeCustomerManagement(next);
      setStored(next);
      return true;
    } catch (error) {
      console.error('Could not save customer management data:', error);
      toast.error('Could not save this change in this browser. Check available storage and try again.');
      return false;
    }
  };
  const branchName = (branchId) => branches.find((branch) => branch.id === branchId)?.short || branches.find((branch) => branch.id === branchId)?.name || '—';
  const header = SECTIONS[section] || SECTIONS.profiles;

  return (
    <>
      <PageHeader title={header.title} subtitle={header.subtitle} />
      {section === 'profiles' && <Profiles customers={customers} scopeBranches={scopeBranches} branchName={branchName} query={query} setQuery={setQuery} branchFilter={branchFilter} setBranchFilter={setBranchFilter} stored={stored} persist={persist} user={user} toast={toast} />}
      {section === 'feedback' && <Feedback branches={scopeBranches} menu={menu} branchesById={branches} hasLiveData={hasLiveData} stored={stored} persist={persist} user={user} toast={toast} />}
      {section === 'loyalty' && <Loyalty customers={customers} stored={stored} persist={persist} branchName={branchName} />}
      {section === 'memberships' && <Memberships customers={customers} stored={stored} persist={persist} toast={toast} />}
      {section === 'complaints' && <Complaints customers={customers} branches={scopeBranches} branchName={branchName} stored={stored} persist={persist} user={user} toast={toast} />}
      {section === 'profiles' && <p className="mt-4 text-xs text-slate-500">The current backend stores order names and phone numbers but not customer email, address or registration date. Missing profile fields are demo values stored locally; registration is estimated from the first recorded order.{!hasLiveData ? ' Order history is sample data while the backend is unavailable.' : ''}</p>}
      {section === 'loyalty' && <p className="mt-4 text-xs text-slate-500">Points are calculated as 1 point per ₹100 of non-cancelled order value. Redemptions are stored in this browser and are not applied to payment transactions.</p>}
      {section === 'memberships' && <p className="mt-4 text-xs text-slate-500">Membership plans, assignments and status changes are stored in this browser; no membership billing or payment is processed.</p>}
      {section === 'complaints' && !hasLiveData && <p className="mt-4 text-xs text-slate-500">Complaint records are local sample data because the current backend has no complaint API.</p>}
      {section === 'feedback' && <p className="mt-4 text-xs text-slate-500">Feedback submission uses the existing branch-scoped feedback API. Admin responses and menu-item links are kept in this browser because the API does not currently store them.</p>}
    </>
  );
}

function Profiles({ customers, scopeBranches, branchName, query, setQuery, branchFilter, setBranchFilter, stored, persist, user, toast }) {
  const [sort, setSort] = useState('name');
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(null);
  const filtered = customers.filter((customer) => (
    (branchFilter === 'All' || customer.branchIds.includes(branchFilter))
    && `${customer.name} ${customer.email} ${customer.phone}`.toLowerCase().includes(query.toLowerCase())
  )).sort((a, b) => sort === 'spend' ? b.spend - a.spend : sort === 'orders' ? b.orderCount - a.orderCount : a.name.localeCompare(b.name));
  const totalSpend = customers.reduce((sum, customer) => sum + customer.spend, 0);

  const save = () => {
    if (!form.name.trim() || !form.phone.trim() || !form.email.trim() || !form.address.trim()) {
      toast.error('Complete the name, email, phone and address fields.');
      return;
    }
    const event = createCustomerEvent(`Profile updated for ${form.name.trim()}`, user.name);
    event.customerKey = form.key;
    const next = {
      ...stored,
      profiles: { ...stored.profiles, [form.key]: { name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(), address: form.address.trim() } },
      profileHistory: [event, ...stored.profileHistory]
    };
    if (persist(next)) {
      toast.success('Customer profile updated in this browser.');
      setForm(null);
      setSelected(null);
    }
  };
  const showDetails = selected && customers.find((customer) => customer.key === selected.key);
  const profileEvents = showDetails ? stored.profileHistory.filter((event) => event.customerKey === showDetails.key) : [];
  const orderEvents = showDetails ? showDetails.orders.map((order) => ({ id: order.id, action: `Order ${order.status.toLowerCase()} · ${money(order.total)}`, at: order.date, by: branchName(order.branchId) })) : [];

  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Metric label="Customers" value={customers.length} icon={Users} />
        <Metric label="Orders" value={customers.reduce((sum, customer) => sum + customer.orderCount, 0)} icon={ShoppingBag} tone="violet" />
        <Metric label="Total spending" value={money(totalSpend)} icon={Gift} tone="green" />
        <Metric label="Average spend" value={money(customers.length ? totalSpend / customers.length : 0)} icon={Award} tone="amber" />
      </div>
      <div className="card">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row">
          <div className="relative flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Search customer, email or phone…" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
          <select className="input lg:w-52" value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}><option value="All">All authorized branches</option>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select>
          <select className="input lg:w-44" value={sort} onChange={(event) => setSort(event.target.value)}><option value="name">Sort: name</option><option value="orders">Sort: orders</option><option value="spend">Sort: spending</option></select>
        </div>
        {filtered.length ? <div className="overflow-x-auto"><table className="w-full min-w-[900px]">
          <thead><tr><th className="th">Customer</th><th className="th">Contact</th><th className="th">Registered / first order</th><th className="th">Orders</th><th className="th">Total spending</th><th className="th"></th></tr></thead>
          <tbody className="divide-y divide-slate-100">{filtered.map((customer) => <tr key={customer.key} className="hover:bg-slate-50">
            <td className="td"><p className="font-semibold text-slate-900">{customer.name}</p><p className="mt-0.5 text-xs text-slate-500">{customer.branchIds.map(branchName).join(', ')}</p></td>
            <td className="td"><p>{customer.email}</p><p className="mt-0.5 text-xs text-slate-500">{customer.phone}</p></td>
            <td className="td text-slate-600">{customer.registeredAt ? fmtDate(customer.registeredAt) : '—'}</td>
            <td className="td font-medium">{customer.orderCount}</td>
            <td className="td font-semibold">{money(customer.spend)}</td>
            <td className="td"><div className="flex justify-end gap-1"><button className="icon-btn" title="View profile and order history" onClick={() => setSelected(customer)}><Eye size={16} /></button><button className="icon-btn" title="Edit customer profile" onClick={() => setForm({ key: customer.key, name: customer.name, email: customer.email, phone: customer.phone, address: customer.address })}><Pencil size={16} /></button></div></td>
          </tr>)}</tbody>
        </table></div> : <EmptyState title="No customers found" />}
      </div>
      <Modal open={!!showDetails} onClose={() => setSelected(null)} title={showDetails?.name || 'Customer profile'} subtitle="Profile, order history and recent activity" size="lg">
        {showDetails && <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-4"><p className="flex items-center gap-2 text-sm"><Phone size={15} className="text-slate-400" />{showDetails.phone}</p><p className="mt-3 text-sm">{showDetails.email}</p><p className="mt-3 flex items-start gap-2 text-sm"><MapPin size={15} className="mt-0.5 shrink-0 text-slate-400" />{showDetails.address}</p><p className="mt-3 text-xs text-slate-500">First recorded order: {fmtDate(showDetails.registeredAt)}</p></div>
            <div><h4 className="mb-2 text-sm font-semibold">Activity history</h4><div className="max-h-64 space-y-3 overflow-y-auto">{[...profileEvents, ...orderEvents].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 12).map((event) => <div key={event.id || `${event.action}-${event.at}`} className="flex gap-2 text-xs"><Clock3 size={14} className="mt-0.5 shrink-0 text-slate-400" /><div><p className="font-medium text-slate-700">{event.action}</p><p className="mt-0.5 text-slate-400">{fmtDate(event.at)} · {event.by || 'Order history'}</p></div></div>)}</div></div>
          </div>
          <div><h4 className="mb-2 text-sm font-semibold">Order history · {showDetails.orders.length} orders</h4><div className="max-h-[27rem] space-y-2 overflow-y-auto">{showDetails.orders.map((order) => <div key={order.id} className="rounded-lg border border-slate-100 p-3"><div className="flex items-center justify-between gap-2"><p className="text-xs font-semibold">{order.id}</p><span className="text-xs text-slate-500">{fmtDate(order.date)}</span></div><p className="mt-1 text-xs text-slate-500">{branchName(order.branchId)} · {order.payment} · {order.status}</p><p className="mt-1 text-sm font-semibold">{money(order.total)}</p></div>)}</div></div>
        </div>}
      </Modal>
      <Modal open={!!form} onClose={() => setForm(null)} title="Edit customer profile" subtitle="Updates are saved in this browser">
        {form && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Customer name"><input className="input" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
          <Field label="Email"><input className="input" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></Field>
          <Field label="Phone number"><input className="input" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></Field>
          <Field label="Address"><input className="input" value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></Field>
        </div>}
        <div className="mt-5 flex justify-end gap-2"><button className="btn-ghost" onClick={() => setForm(null)}>Cancel</button><button className="btn-primary" onClick={save}><Check size={15} /> Save profile</button></div>
      </Modal>
    </>
  );
}

function Feedback({ branches, menu, branchesById, hasLiveData, stored, persist, user, toast }) {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [ratingFilter, setRatingFilter] = useState('All');
  const [branchFilter, setBranchFilter] = useState('All');
  const [form, setForm] = useState(null);
  const [reply, setReply] = useState(null);
  const [replyText, setReplyText] = useState('');

  useEffect(() => {
    let active = true;
    if (!hasLiveData) {
      setReviews([]);
      setLoading(false);
      return () => { active = false; };
    }
    setLoading(true);
    api('/feedback').then((result) => {
      if (active) { setReviews(result); setLoadError(''); }
    }).catch((error) => {
      if (active) { setLoadError(error.message || 'Feedback could not be loaded.'); toast.error(error.message || 'Feedback could not be loaded.'); }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [hasLiveData, toast]);

  const visibleReviews = hasLiveData ? reviews.filter((review) => branches.some((branch) => branch.id === review.branchId)) : sampleFeedback(branches[0]?.id || '');
  const average = visibleReviews.length ? visibleReviews.reduce((sum, review) => sum + Number(review.rating), 0) / visibleReviews.length : 0;
  const itemRatings = menu.map((item) => {
    const matching = visibleReviews.filter((review) => stored.feedbackItems[review.id] === item.id);
    return { ...item, average: matching.length ? matching.reduce((sum, review) => sum + Number(review.rating), 0) / matching.length : null, count: matching.length };
  }).filter((item) => item.count);
  const filtered = visibleReviews.filter((review) => (
    (ratingFilter === 'All' || Number(review.rating) === Number(ratingFilter))
    && (branchFilter === 'All' || review.branchId === branchFilter)
  )).sort((a, b) => new Date(b.created_at || b.createdAt) - new Date(a.created_at || a.createdAt));

  const submitReview = async () => {
    if (!form?.customer.trim() || !form.comment.trim() || !form.branchId || !form.rating) {
      toast.error('Choose a branch and rating, then enter the customer name and comment.');
      return;
    }
    try {
      const saved = await api('/feedback', { method: 'POST', body: JSON.stringify({ branchId: form.branchId, customer: form.customer.trim(), rating: Number(form.rating), comment: form.comment.trim() }) });
      const next = { ...stored, feedbackItems: form.itemId ? { ...stored.feedbackItems, [saved.id]: form.itemId } : stored.feedbackItems };
      if (!persist(next)) return;
      setReviews((current) => [saved, ...current]);
      setForm(null);
      toast.success('Feedback recorded.');
    } catch (error) {
      toast.error(error.message || 'Could not submit feedback.');
    }
  };
  const saveReply = () => {
    if (!replyText.trim()) { toast.error('Enter a response before saving.'); return; }
    const next = { ...stored, feedbackResponses: { ...stored.feedbackResponses, [reply.id]: { text: replyText.trim(), by: user.name, at: new Date().toISOString() } } };
    if (persist(next)) { setReply(null); setReplyText(''); toast.success('Response saved in this browser.'); }
  };

  return (
    <>
      {!hasLiveData && <div role="status" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Backend feedback is unavailable; the review card below is sample data and cannot be submitted until the API is available.</div>}
      {loadError && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">Could not load live reviews: {loadError}</div>}
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Reviews" value={visibleReviews.length} icon={MessageSquareWarning} />
        <Metric label="Average branch rating" value={visibleReviews.length ? average.toFixed(1) : '—'} icon={Star} tone="amber" />
        <Metric label="5-star reviews" value={visibleReviews.filter((review) => Number(review.rating) === 5).length} icon={Award} tone="green" />
        <Metric label="Awaiting response" value={visibleReviews.filter((review) => !stored.feedbackResponses[review.id]).length} icon={Send} tone="violet" />
      </div>
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <div className="card p-4"><h3 className="text-sm font-semibold">Branch ratings</h3><div className="mt-3 grid gap-2 sm:grid-cols-2">{branches.map((branch) => {
          const branchReviews = visibleReviews.filter((review) => review.branchId === branch.id);
          const avg = branchReviews.length ? (branchReviews.reduce((sum, review) => sum + Number(review.rating), 0) / branchReviews.length).toFixed(1) : branch.rating || '—';
          return <div key={branch.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2"><span className="text-xs text-slate-600">{branch.short || branch.name}</span><span className="flex items-center gap-1 text-sm font-semibold"><Star size={13} className="fill-amber-400 text-amber-400" />{avg}</span></div>;
        })}</div></div>
        <div className="card p-4"><h3 className="text-sm font-semibold">Menu item ratings</h3>{itemRatings.length ? <div className="mt-3 space-y-2">{itemRatings.slice(0, 5).map((item) => <div key={item.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2"><span className="text-xs text-slate-600">{item.name}</span><span className="text-xs font-semibold text-slate-800">{item.average.toFixed(1)} / 5 · {item.count} review{item.count === 1 ? '' : 's'}</span></div>)}</div> : <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">No item-linked reviews yet. Select a menu item when recording feedback to start an item rating.</p>}</div>
      </div>
      <div className="card">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center"><div className="flex-1"><h3 className="font-semibold">Customer reviews</h3><p className="mt-0.5 text-xs text-slate-500">Branch and optional menu item ratings</p></div><select className="input sm:w-40" value={ratingFilter} onChange={(event) => setRatingFilter(event.target.value)}><option value="All">All ratings</option>{[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} stars</option>)}</select><select className="input sm:w-52" value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}><option value="All">All branches</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select><button className="btn-primary" disabled={!hasLiveData} onClick={() => setForm({ branchId: branches[0]?.id || '', customer: '', rating: 5, itemId: '', comment: '' })}><Plus size={15} /> Record feedback</button></div>
        {loading ? <div className="p-8 text-center text-sm text-slate-500">Loading reviews…</div> : filtered.length ? <div className="divide-y divide-slate-100">{filtered.map((review) => {
          const response = stored.feedbackResponses[review.id];
          const item = menu.find((entry) => entry.id === stored.feedbackItems[review.id]);
          return <article key={review.id} className="p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-slate-900">{review.customer}</p><Stars value={Number(review.rating)} /><span className="text-xs text-slate-500">{branchesById.find((branch) => branch.id === review.branchId)?.short || 'Branch'}</span>{item && <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-medium text-violet-700">{item.name}</span>}</div><p className="mt-2 text-sm text-slate-600">{review.comment}</p><p className="mt-2 text-xs text-slate-400">{fmtDate(review.created_at || review.createdAt)}</p></div><button className="btn-ghost !px-3 !py-1.5" onClick={() => { setReply(review); setReplyText(response?.text || ''); }}><Send size={14} /> {response ? 'Edit response' : 'Respond'}</button></div>{response && <div className="mt-3 rounded-lg border-l-2 border-brand-500 bg-brand-50/60 p-3"><p className="text-xs font-semibold text-brand-800">Response from {response.by}</p><p className="mt-1 text-sm text-slate-700">{response.text}</p></div>}</article>;
        })}</div> : <EmptyState title="No reviews match these filters" />}
      </div>
      <Modal open={!!form} onClose={() => setForm(null)} title="Record customer feedback" subtitle="Saved to the current branch feedback API">
        {form && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Customer name"><input className="input" value={form.customer} onChange={(event) => setForm({ ...form, customer: event.target.value })} /></Field>
          <Field label="Branch"><select className="input" value={form.branchId} onChange={(event) => setForm({ ...form, branchId: event.target.value })}>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field>
          <Field label="Rating"><select className="input" value={form.rating} onChange={(event) => setForm({ ...form, rating: event.target.value })}>{[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} star{rating === 1 ? '' : 's'}</option>)}</select></Field>
          <Field label="Menu item (optional)"><select className="input" value={form.itemId} onChange={(event) => setForm({ ...form, itemId: event.target.value })}><option value="">Not item-specific</option>{menu.filter((item) => item.branches.includes(form.branchId)).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
          <Field label="Comment" className="sm:col-span-2"><textarea className="input min-h-24" value={form.comment} onChange={(event) => setForm({ ...form, comment: event.target.value })} /></Field>
        </div>}
        <div className="mt-5 flex justify-end gap-2"><button className="btn-ghost" onClick={() => setForm(null)}>Cancel</button><button className="btn-primary" onClick={submitReview}><Check size={15} /> Submit feedback</button></div>
      </Modal>
      <Modal open={!!reply} onClose={() => setReply(null)} title="Respond to customer feedback" subtitle={reply ? `${reply.customer} · ${reply.rating}/5 stars` : ''}>
        <Field label="Response"><textarea className="input min-h-28" value={replyText} onChange={(event) => setReplyText(event.target.value)} placeholder="Write a helpful response…" /></Field>
        <div className="mt-5 flex justify-end gap-2"><button className="btn-ghost" onClick={() => setReply(null)}>Cancel</button><button className="btn-primary" onClick={saveReply}><Send size={15} /> Save response</button></div>
      </Modal>
    </>
  );
}

function Loyalty({ customers, stored, persist, branchName }) {
  const toast = useToast();
  const [target, setTarget] = useState(null);
  const [points, setPoints] = useState('200');
  const earnedFor = (customer) => Math.floor(customer.spend / 100);
  const redeemedFor = (customer) => stored.loyaltyTransactions.filter((transaction) => transaction.customerKey === customer.key && transaction.points < 0).reduce((sum, transaction) => sum + Math.abs(transaction.points), 0);
  const balanceFor = (customer) => Math.max(0, earnedFor(customer) - redeemedFor(customer));
  const totalEarned = customers.reduce((sum, customer) => sum + earnedFor(customer), 0);
  const totalRedeemed = stored.loyaltyTransactions.filter((transaction) => transaction.points < 0 && customers.some((customer) => customer.key === transaction.customerKey)).reduce((sum, transaction) => sum + Math.abs(transaction.points), 0);
  const transactions = stored.loyaltyTransactions.filter((transaction) => customers.some((customer) => customer.key === transaction.customerKey)).sort((a, b) => new Date(b.at) - new Date(a.at));

  const redeem = () => {
    const amount = Number(points);
    if (!target || !Number.isInteger(amount) || amount < 20 || amount % 20 !== 0 || amount > balanceFor(target)) {
      toast.error(`Redeem a multiple of 20 points, at least 20 and no more than ${target ? balanceFor(target) : 0}.`);
      return;
    }
    const next = {
      ...stored,
      loyaltyTransactions: [{ id: `loyalty-${Date.now()}`, customerKey: target.key, customer: target.name, points: -amount, value: amount / 2, at: new Date().toISOString(), description: `Redeemed ${amount} points for ${money(amount / 2)} discount` }, ...stored.loyaltyTransactions]
    };
    if (persist(next)) { setTarget(null); toast.success('Points redeemed and recorded locally.'); }
  };

  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4"><Metric label="Points awarded" value={totalEarned.toLocaleString('en-IN')} icon={Award} /><Metric label="Points redeemed" value={totalRedeemed.toLocaleString('en-IN')} icon={Gift} tone="amber" /><Metric label="Available points" value={Math.max(0, totalEarned - totalRedeemed).toLocaleString('en-IN')} icon={Users} tone="green" /><Metric label="Redemption value" value={money(totalRedeemed / 2)} icon={ShoppingBag} tone="violet" /></div>
      <div className="mb-4 rounded-xl border border-brand-100 bg-brand-50/70 p-4"><div className="flex items-start gap-3"><div className="rounded-lg bg-white p-2 text-brand-700"><Award size={18} /></div><div><h3 className="text-sm font-semibold text-brand-900">FoodOps Rewards</h3><p className="mt-1 text-xs text-brand-800">Earn 1 point for every ₹100 spent on non-cancelled orders. Redeem 20 points for ₹10 off; redemption changes are tracked locally and do not alter payment records.</p></div></div></div>
      <div className="card mb-4"><div className="border-b border-slate-100 p-4"><h3 className="font-semibold">Customer balances</h3></div>{customers.length ? <div className="overflow-x-auto"><table className="w-full min-w-[720px]"><thead><tr><th className="th">Customer</th><th className="th">Branches</th><th className="th">Spend</th><th className="th">Earned</th><th className="th">Redeemed</th><th className="th">Available</th><th className="th"></th></tr></thead><tbody className="divide-y divide-slate-100">{customers.map((customer) => <tr key={customer.key}><td className="td font-semibold">{customer.name}</td><td className="td text-slate-500">{customer.branchIds.map(branchName).join(', ')}</td><td className="td">{money(customer.spend)}</td><td className="td">{earnedFor(customer).toLocaleString('en-IN')}</td><td className="td">{redeemedFor(customer).toLocaleString('en-IN')}</td><td className="td font-semibold text-brand-700">{balanceFor(customer).toLocaleString('en-IN')}</td><td className="td"><button className="btn-ghost !px-3 !py-1.5" disabled={balanceFor(customer) < 20} onClick={() => { setTarget(customer); setPoints('20'); }}><Gift size={14} /> Redeem</button></td></tr>)}</tbody></table></div> : <EmptyState title="No customers with orders" />}</div>
      <div className="card"><div className="border-b border-slate-100 p-4"><h3 className="font-semibold">Points history</h3><p className="mt-0.5 text-xs text-slate-500">Earned totals are derived from order history; redemptions appear as saved transactions.</p></div>{transactions.length ? <div className="overflow-x-auto"><table className="w-full min-w-[600px]"><thead><tr><th className="th">Date</th><th className="th">Customer</th><th className="th">Activity</th><th className="th">Points</th><th className="th">Value</th></tr></thead><tbody className="divide-y divide-slate-100">{transactions.map((transaction) => <tr key={transaction.id}><td className="td text-slate-500">{fmtDate(transaction.at)}</td><td className="td">{transaction.customer}</td><td className="td">{transaction.description}</td><td className="td font-semibold text-red-600">{transaction.points}</td><td className="td">{money(transaction.value)}</td></tr>)}</tbody></table></div> : <EmptyState title="No points have been redeemed" text="Earned point totals are available in customer balances." />}</div>
      <Modal open={!!target} onClose={() => setTarget(null)} title="Redeem loyalty points" subtitle={target ? `${target.name} · ${balanceFor(target)} points available` : ''}>
        <Field label="Points to redeem"><input className="input" type="number" min="20" step="20" value={points} onChange={(event) => setPoints(event.target.value)} /></Field><p className="mt-2 text-xs text-slate-500">20 points = ₹10 discount · Minimum redemption 20 points.</p>
        <div className="mt-5 flex justify-end gap-2"><button className="btn-ghost" onClick={() => setTarget(null)}>Cancel</button><button className="btn-primary" onClick={redeem}><Gift size={15} /> Redeem points</button></div>
      </Modal>
    </>
  );
}

function Memberships({ customers, stored, persist, toast }) {
  const [planForm, setPlanForm] = useState(null);
  const [assignment, setAssignment] = useState(null);
  const now = new Date();
  const visibleCustomerKeys = new Set(customers.map((customer) => customer.key));
  const currentMemberships = stored.memberships.filter((membership) => visibleCustomerKeys.has(membership.customerKey)).map((membership) => {
    const expired = membership.status === 'Active' && new Date(membership.expiresAt) < now;
    return { ...membership, status: expired ? 'Expired' : membership.status };
  });
  const expiring = currentMemberships.filter((membership) => membership.status === 'Active' && daysUntil(membership.expiresAt) <= 30);
  const active = currentMemberships.filter((membership) => membership.status === 'Active').length;
  const savePlan = () => {
    if (!planForm.name.trim() || !Number.isFinite(Number(planForm.price)) || Number(planForm.price) < 0 || !Number.isInteger(Number(planForm.validityDays)) || Number(planForm.validityDays) < 1 || !planForm.benefits.trim()) {
      toast.error('Enter a plan name, non-negative price, validity and benefits.');
      return;
    }
    const plan = { ...planForm, price: Number(planForm.price), validityDays: Number(planForm.validityDays), benefits: planForm.benefits.trim() };
    const next = { ...stored, plans: plan.id ? stored.plans.map((item) => item.id === plan.id ? plan : item) : [...stored.plans, { ...plan, id: `plan-${Date.now()}` }] };
    if (persist(next)) { setPlanForm(null); toast.success('Membership plan saved in this browser.'); }
  };
  const assignPlan = () => {
    const customer = customers.find((item) => item.key === assignment.customerKey);
    const plan = stored.plans.find((item) => item.id === assignment.planId);
    if (!customer || !plan) { toast.error('Choose a customer and membership plan.'); return; }
    if (currentMemberships.some((membership) => membership.customerKey === customer.key && membership.status === 'Active')) {
      toast.error('This customer already has an active membership.');
      return;
    }
    const membership = { id: `membership-${Date.now()}`, customerKey: customer.key, customer: customer.name, planId: plan.id, planName: plan.name, status: 'Active', startedAt: new Date().toISOString(), expiresAt: daysFromNow(plan.validityDays) };
    if (persist({ ...stored, memberships: [membership, ...stored.memberships] })) { setAssignment(null); toast.success('Membership assigned.'); }
  };
  const updateMembership = (membership, action) => {
    const plan = stored.plans.find((item) => item.id === membership.planId);
    const updated = action === 'renew'
      ? { ...membership, status: 'Active', startedAt: new Date().toISOString(), expiresAt: daysFromNow(plan?.validityDays || 365) }
      : { ...membership, status: 'Cancelled' };
    if (persist({ ...stored, memberships: stored.memberships.map((item) => item.id === membership.id ? updated : item) })) toast.success(action === 'renew' ? 'Membership renewed.' : 'Membership cancelled.');
  };

  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4"><Metric label="Membership plans" value={stored.plans.length} icon={Crown} /><Metric label="Active memberships" value={active} icon={Users} tone="green" /><Metric label="Expiring in 30 days" value={expiring.length} icon={CalendarDays} tone="amber" /><Metric label="Expired / cancelled" value={currentMemberships.filter((item) => item.status !== 'Active').length} icon={Clock3} tone="violet" /></div>
      <div className="mb-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">{stored.plans.map((plan) => <article key={plan.id} className="card p-4"><div className="flex items-start justify-between gap-2"><div><p className="text-xs font-semibold uppercase tracking-wide text-brand-700">{plan.name}</p><p className="mt-2 text-2xl font-bold text-slate-900">{money(plan.price)}<span className="ml-1 text-xs font-normal text-slate-500">{plan.price ? '/ year' : '/ free'}</span></p></div><button className="icon-btn" title={`Edit ${plan.name} plan`} onClick={() => setPlanForm({ ...plan })}><Pencil size={15} /></button></div><p className="mt-3 text-xs text-slate-600">{plan.benefits}</p><p className="mt-2 text-[11px] text-slate-400">{plan.validityDays} days validity</p></article>)}</div>
      <div className="mb-4 flex flex-wrap justify-end gap-2"><button className="btn-ghost" onClick={() => setPlanForm({ id: '', name: '', price: 0, validityDays: 365, benefits: '' })}><Plus size={15} /> Add plan</button><button className="btn-primary" disabled={!customers.length || !stored.plans.length} onClick={() => setAssignment({ customerKey: customers[0]?.key || '', planId: stored.plans[0]?.id || '' })}><Plus size={15} /> Assign membership</button></div>
      {expiring.length > 0 && <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3"><p className="text-sm font-semibold text-amber-900">Renewal reminders</p><p className="mt-1 text-xs text-amber-800">{expiring.map((item) => `${item.customer} · ${item.planName} · ${fmtDate(item.expiresAt)}`).join('  |  ')}</p></div>}
      <div className="card"><div className="border-b border-slate-100 p-4"><h3 className="font-semibold">Customer memberships</h3></div>{currentMemberships.length ? <div className="overflow-x-auto"><table className="w-full min-w-[760px]"><thead><tr><th className="th">Customer</th><th className="th">Plan</th><th className="th">Started</th><th className="th">Expires</th><th className="th">Status</th><th className="th"></th></tr></thead><tbody className="divide-y divide-slate-100">{currentMemberships.map((membership) => <tr key={membership.id}><td className="td font-semibold">{membership.customer}</td><td className="td">{membership.planName}</td><td className="td text-slate-500">{fmtDate(membership.startedAt)}</td><td className="td text-slate-500">{fmtDate(membership.expiresAt)}</td><td className="td"><StatusPill status={membership.status} /></td><td className="td"><div className="flex justify-end gap-2">{membership.status !== 'Active' && <button className="btn-ghost !px-3 !py-1.5" onClick={() => updateMembership(membership, 'renew')}>Renew</button>}{membership.status === 'Active' && <button className="btn-ghost !px-3 !py-1.5 text-red-600" onClick={() => updateMembership(membership, 'cancel')}>Cancel</button>}</div></td></tr>)}</tbody></table></div> : <EmptyState title="No memberships assigned" text="Add a plan assignment to start tracking customer memberships." />}</div>
      <Modal open={!!planForm} onClose={() => setPlanForm(null)} title={planForm?.id ? 'Edit membership plan' : 'Create membership plan'}>
        {planForm && <div className="grid gap-4 sm:grid-cols-2"><Field label="Plan name"><input className="input" value={planForm.name} onChange={(event) => setPlanForm({ ...planForm, name: event.target.value })} /></Field><Field label="Price (₹)"><input className="input" type="number" min="0" value={planForm.price} onChange={(event) => setPlanForm({ ...planForm, price: event.target.value })} /></Field><Field label="Validity (days)"><input className="input" type="number" min="1" value={planForm.validityDays} onChange={(event) => setPlanForm({ ...planForm, validityDays: event.target.value })} /></Field><Field label="Benefits"><textarea className="input min-h-20" value={planForm.benefits} onChange={(event) => setPlanForm({ ...planForm, benefits: event.target.value })} /></Field></div>}
        <div className="mt-5 flex justify-end gap-2"><button className="btn-ghost" onClick={() => setPlanForm(null)}>Cancel</button><button className="btn-primary" onClick={savePlan}><Check size={15} /> Save plan</button></div>
      </Modal>
      <Modal open={!!assignment} onClose={() => setAssignment(null)} title="Assign membership">
        {assignment && <div className="grid gap-4 sm:grid-cols-2"><Field label="Customer"><select className="input" value={assignment.customerKey} onChange={(event) => setAssignment({ ...assignment, customerKey: event.target.value })}>{customers.map((customer) => <option key={customer.key} value={customer.key}>{customer.name}</option>)}</select></Field><Field label="Plan"><select className="input" value={assignment.planId} onChange={(event) => setAssignment({ ...assignment, planId: event.target.value })}>{stored.plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name} · {money(plan.price)}</option>)}</select></Field></div>}
        <div className="mt-5 flex justify-end gap-2"><button className="btn-ghost" onClick={() => setAssignment(null)}>Cancel</button><button className="btn-primary" onClick={assignPlan}><Crown size={15} /> Assign plan</button></div>
      </Modal>
    </>
  );
}

function Complaints({ customers, branches, branchName, stored, persist, user, toast }) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [form, setForm] = useState(null);
  const [details, setDetails] = useState(null);
  const visible = stored.complaints.filter((complaint) => (
    branches.some((branch) => branch.id === complaint.branchId)
    && (statusFilter === 'All' || complaint.status === statusFilter)
    && `${complaint.id} ${complaint.customer} ${complaint.subject} ${complaint.category}`.toLowerCase().includes(query.toLowerCase())
  )).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const update = (complaint, changes, action) => {
    if (changes.status === 'Resolved' && !String(changes.resolution || complaint.resolution || '').trim()) {
      toast.error('Add resolution remarks before marking this complaint resolved.');
      setDetails(complaint);
      return;
    }
    const at = new Date().toISOString();
    const updated = { ...complaint, ...changes, updatedAt: at, history: [...(complaint.history || []), { action, at, by: user.name }] };
    if (persist({ ...stored, complaints: stored.complaints.map((item) => item.id === complaint.id ? updated : item) })) {
      setDetails((current) => current?.id === complaint.id ? updated : current);
      toast.success('Complaint updated.');
    }
  };
  const create = () => {
    if (!form.customer.trim() || !form.phone.trim() || !form.subject.trim() || !form.details.trim() || !form.branchId) {
      toast.error('Complete customer, phone, branch, subject and complaint details.');
      return;
    }
    const at = new Date().toISOString();
    const complaint = { ...form, id: `CMP-${Date.now().toString().slice(-6)}`, status: 'New', assignee: '', response: '', resolution: '', createdAt: at, history: [{ action: 'Complaint received', at, by: user.name }] };
    if (persist({ ...stored, complaints: [complaint, ...stored.complaints] })) { setForm(null); toast.success('Complaint recorded.'); }
  };
  const statusCounts = COMPLAINT_STATUSES.map((status) => ({ status, count: stored.complaints.filter((complaint) => branches.some((branch) => branch.id === complaint.branchId) && complaint.status === status).length }));

  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">{statusCounts.map(({ status, count }) => <button key={status} className="card p-3 text-left transition hover:shadow-md" onClick={() => setStatusFilter(statusFilter === status ? 'All' : status)}><p className="text-xl font-bold">{count}</p><p className="mt-1 text-xs text-slate-500">{status}</p></button>)}</div>
      <div className="card">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row"><div className="relative flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Search complaints, customers or categories…" value={query} onChange={(event) => setQuery(event.target.value)} /></div><select className="input lg:w-44" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="All">All statuses</option>{COMPLAINT_STATUSES.map((status) => <option key={status}>{status}</option>)}</select><button className="btn-primary" onClick={() => setForm({ customer: '', phone: '', branchId: branches[0]?.id || '', category: CATEGORIES[0], subject: '', details: '' })}><Plus size={15} /> Log complaint</button></div>
        {visible.length ? <div className="overflow-x-auto"><table className="w-full min-w-[900px]"><thead><tr><th className="th">Complaint</th><th className="th">Customer / branch</th><th className="th">Category</th><th className="th">Submitted</th><th className="th">Assigned to</th><th className="th">Status</th><th className="th"></th></tr></thead><tbody className="divide-y divide-slate-100">{visible.map((complaint) => <tr key={complaint.id} className="hover:bg-slate-50"><td className="td"><p className="font-semibold">{complaint.subject}</p><p className="mt-0.5 text-xs text-slate-400">{complaint.id}</p></td><td className="td"><p>{complaint.customer}</p><p className="mt-0.5 text-xs text-slate-500">{branchName(complaint.branchId)}</p></td><td className="td text-slate-600">{complaint.category}</td><td className="td text-slate-500">{fmtDate(complaint.createdAt)}</td><td className="td text-slate-600">{complaint.assignee || 'Unassigned'}</td><td className="td"><select aria-label={`Status for ${complaint.id}`} className="rounded-full border-0 bg-slate-50 py-1 pl-2 pr-7 text-xs font-semibold outline-none" value={complaint.status} onChange={(event) => update(complaint, { status: event.target.value }, `Status changed to ${event.target.value}`)}>{COMPLAINT_STATUSES.map((status) => <option key={status}>{status}</option>)}</select></td><td className="td"><button className="icon-btn" title="View and manage complaint" onClick={() => setDetails(complaint)}><Eye size={16} /></button></td></tr>)}</tbody></table></div> : <EmptyState title="No complaints match these filters" />}
      </div>
      <Modal open={!!form} onClose={() => setForm(null)} title="Log a customer complaint" subtitle="Complaint is saved in this browser">
        {form && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Customer name"><input className="input" value={form.customer} onChange={(event) => setForm({ ...form, customer: event.target.value })} list="customer-list" /><datalist id="customer-list">{customers.map((customer) => <option key={customer.key} value={customer.name} />)}</datalist></Field>
          <Field label="Phone number"><input className="input" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></Field>
          <Field label="Branch"><select className="input" value={form.branchId} onChange={(event) => setForm({ ...form, branchId: event.target.value })}>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field>
          <Field label="Category"><select className="input" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>{CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select></Field>
          <Field label="Subject"><input className="input" value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} /></Field>
          <Field label="Complaint details"><textarea className="input min-h-20" value={form.details} onChange={(event) => setForm({ ...form, details: event.target.value })} /></Field>
        </div>}
        <div className="mt-5 flex justify-end gap-2"><button className="btn-ghost" onClick={() => setForm(null)}>Cancel</button><button className="btn-primary" onClick={create}><Plus size={15} /> Save complaint</button></div>
      </Modal>
      <Modal open={!!details} onClose={() => setDetails(null)} title={details?.subject || 'Complaint details'} subtitle={details ? `${details.id} · ${details.customer} · ${branchName(details.branchId)}` : ''} size="lg">
        {details && <ComplaintDetails complaint={details} onUpdate={(changes, action) => update(details, changes, action)} />}
      </Modal>
    </>
  );
}

function ComplaintDetails({ complaint, onUpdate }) {
  const [assignee, setAssignee] = useState(complaint.assignee || '');
  const [response, setResponse] = useState(complaint.response || '');
  const [resolution, setResolution] = useState(complaint.resolution || '');
  return <div className="grid gap-5 md:grid-cols-2">
    <div><div className="rounded-xl bg-slate-50 p-4"><div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold">{complaint.category}</p><StatusPill status={complaint.status} /></div><p className="mt-3 text-sm text-slate-700">{complaint.details}</p><p className="mt-3 text-xs text-slate-400">Submitted {fmtDate(complaint.createdAt)} · {complaint.phone}</p></div>
      <div className="mt-4"><h4 className="mb-2 text-sm font-semibold">Complaint history</h4><div className="space-y-3">{(complaint.history || []).slice().reverse().map((event, index) => <div key={`${event.at}-${index}`} className="flex gap-2 text-xs"><Clock3 size={14} className="mt-0.5 shrink-0 text-slate-400" /><div><p className="font-medium">{event.action}</p><p className="text-slate-400">{fmtDate(event.at)} · {event.by}</p></div></div>)}</div></div>
    </div>
    <div className="space-y-3">
      <Field label="Assign to"><input className="input" value={assignee} onChange={(event) => setAssignee(event.target.value)} placeholder="Staff member or team" /></Field>
      <button className="btn-ghost" onClick={() => onUpdate({ assignee }, `Assigned to ${assignee || 'Unassigned'}`)}>Save assignment</button>
      <Field label="Customer response"><textarea className="input min-h-20" value={response} onChange={(event) => setResponse(event.target.value)} placeholder="Response shared with the customer" /></Field>
      <Field label="Resolution remarks"><textarea className="input min-h-20" value={resolution} onChange={(event) => setResolution(event.target.value)} placeholder="Internal resolution notes" /></Field>
      <button className="btn-primary" onClick={() => onUpdate({ response, resolution }, 'Response and resolution remarks updated')}>Save response & resolution</button>
      {complaint.status !== 'Resolved' && <button className="btn-ghost" onClick={() => onUpdate({ response, resolution, status: 'Resolved' }, 'Complaint resolved with remarks')}>Save remarks & mark resolved</button>}
      {complaint.response && <div className="rounded-lg bg-brand-50 p-3 text-xs"><p className="font-semibold text-brand-800">Saved customer response</p><p className="mt-1 text-slate-700">{complaint.response}</p></div>}
      {complaint.resolution && <div className="rounded-lg bg-emerald-50 p-3 text-xs"><p className="font-semibold text-emerald-800">Resolution notes</p><p className="mt-1 text-slate-700">{complaint.resolution}</p></div>}
    </div>
  </div>;
}

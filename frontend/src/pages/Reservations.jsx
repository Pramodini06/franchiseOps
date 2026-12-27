import { useMemo, useState } from 'react';
import { CalendarDays, Download, Eye, Pencil, Plus, Search, Users } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useScope } from '../hooks';
import { makeLocalId, localDateKey, readRestaurantOperations, writeRestaurantOperations } from '../data/restaurantOperations';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Modal from '../components/ui/Modal';
import StatusBadge from '../components/ui/StatusBadge';
import { EmptyState, Field, PageHeader } from '../components/ui/misc';
import { PrintButton, PrintReport } from '../components/ui/PrintReport';

const STATUSES = ['Pending', 'Confirmed', 'Seated', 'Completed', 'Cancelled', 'No-show'];
const BLOCKING_STATUSES = new Set(['Pending', 'Confirmed', 'Seated']);
const TABLE_CAPACITIES = [2, 4, 4, 6, 6, 8];
const slotEnd = (date, time) => new Date(`${date}T${time}:00`).getTime() + 90 * 60 * 1000;
const overlaps = (a, b) => a.date === b.date
  && new Date(`${a.date}T${a.time}:00`).getTime() < slotEnd(b.date, b.time)
  && new Date(`${b.date}T${b.time}:00`).getTime() < slotEnd(a.date, a.time);
const makeSampleTables = (branches) => branches.flatMap((branch) => TABLE_CAPACITIES.map((capacity, index) => ({
  id: `${branch.id}-T${String(index + 1).padStart(2, '0')}`,
  branchId: branch.id,
  name: `Table ${index + 1}`,
  capacity,
  sample: true
})));
const csv = (rows) => {
  if (!rows.length) return;
  const quote = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const content = [Object.keys(rows[0]), ...rows.map((row) => Object.values(row))]
    .map((row) => row.map(quote).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'reservation-report.csv';
  anchor.click();
  URL.revokeObjectURL(url);
};

export default function Reservations() {
  const { branches, orders } = useData();
  const { roleKey, user } = useAuth();
  const { scopeBranches, ids } = useScope();
  const toast = useToast();
  const [stored, setStored] = useState(readRestaurantOperations);
  const [query, setQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('');
  const [slotTime, setSlotTime] = useState('19:00');
  const [view, setView] = useState('table');
  const [form, setForm] = useState(null);
  const [tableForm, setTableForm] = useState(null);
  const [details, setDetails] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [tableDeleteTarget, setTableDeleteTarget] = useState(null);
  const [monthOffset, setMonthOffset] = useState(0);

  const tableRows = useMemo(() => stored.tablesConfigured ? stored.tables : makeSampleTables(scopeBranches), [stored.tables, stored.tablesConfigured, scopeBranches]);
  const selectedBranchId = branchFilter === 'All' ? scopeBranches[0]?.id : branchFilter;
  const visible = stored.reservations.filter((reservation) => (
    ids.includes(reservation.branchId)
    && (branchFilter === 'All' || reservation.branchId === branchFilter)
    && (statusFilter === 'All' || reservation.status === statusFilter)
    && (!dateFilter || reservation.date === dateFilter)
    && `${reservation.id} ${reservation.customer} ${reservation.phone}`.toLowerCase().includes(query.toLowerCase())
  )).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  const blockedFor = (tableId, candidate, ignoreId) => stored.reservations.some((reservation) => (
    reservation.id !== ignoreId && reservation.tableId === tableId
    && BLOCKING_STATUSES.has(reservation.status) && overlaps(candidate, reservation)
  ));
  const availableFor = (candidate, ignoreId) => tableRows.filter((table) => (
    table.branchId === candidate.branchId && table.capacity >= Number(candidate.guests)
    && !blockedFor(table.id, candidate, ignoreId)
  )).sort((a, b) => a.capacity - b.capacity);
  const activeTableReservations = stored.reservations.filter((reservation) => (
    reservation.branchId === selectedBranchId && reservation.date === (dateFilter || localDateKey())
    && BLOCKING_STATUSES.has(reservation.status)
    && overlaps(reservation, { date: dateFilter || localDateKey(), time: slotTime })
  ));
  const activeTableIds = new Set(activeTableReservations.map((reservation) => reservation.tableId));

  const persist = (next) => {
    try {
      writeRestaurantOperations(next);
      setStored(next);
      return true;
    } catch (error) {
      console.error('Could not save restaurant operations data:', error);
      toast.error('Could not save this change in this browser. Check available storage and try again.');
      return false;
    }
  };
  const addHistory = (reservation, action, nextStatus = reservation.status) => ({
    id: makeLocalId('reservation-event'),
    reservationId: reservation.id,
    branchId: reservation.branchId,
    customer: reservation.customer,
    action,
    status: nextStatus,
    date: new Date().toISOString(),
    user: user.name
  });
  const openNew = () => setForm({
    id: '',
    branchId: scopeBranches[0]?.id || '',
    customer: '',
    phone: '',
    date: localDateKey(),
    time: '19:00',
    guests: 2,
    specialRequests: '',
    status: 'Pending',
    tableId: '',
    orderId: ''
  });
  const openEdit = (reservation) => setForm({ ...reservation });
  const saveReservation = () => {
    const errors = [];
    if (!form.customer.trim()) errors.push('Enter the customer name.');
    if (!/^\+?[\d\s()-]{7,16}$/.test(form.phone.trim())) errors.push('Enter a valid contact number.');
    if (!form.branchId || !ids.includes(form.branchId)) errors.push('Choose a branch in your access scope.');
    if (!form.date || !form.time || Number.isNaN(new Date(`${form.date}T${form.time}:00`).getTime())) errors.push('Choose a valid reservation date and time.');
    if (!Number.isInteger(Number(form.guests)) || Number(form.guests) < 1 || Number(form.guests) > 30) errors.push('Guest count must be between 1 and 30.');
    if (errors.length) { toast.error(errors[0]); return; }
    const candidate = { ...form, guests: Number(form.guests) };
    const options = availableFor(candidate, form.id || null);
    const table = candidate.tableId
      ? options.find((item) => item.id === candidate.tableId)
      : options[0];
    if (!table) {
      toast.error('No table with enough seats is available for that time. Choose another time or table.');
      return;
    }
    const now = new Date().toISOString();
    const existing = stored.reservations.find((item) => item.id === form.id);
    const reservation = {
      ...candidate,
      id: existing?.id || makeLocalId('reservation'),
      tableId: table.id,
      tableName: table.name,
      createdAt: existing?.createdAt || now,
      updatedAt: now
    };
    const next = {
      ...stored,
      reservations: existing
        ? stored.reservations.map((item) => item.id === existing.id ? reservation : item)
        : [reservation, ...stored.reservations],
      reservationHistory: [addHistory(reservation, existing ? 'Updated' : 'Created'), ...stored.reservationHistory]
    };
    if (persist(next)) {
      setForm(null);
      toast.success(existing ? 'Reservation updated.' : `Reservation booked at ${table.name}.`);
    }
  };
  const setStatus = (reservation, status) => {
    const updated = { ...reservation, status, updatedAt: new Date().toISOString() };
    if (persist({
      ...stored,
      reservations: stored.reservations.map((item) => item.id === reservation.id ? updated : item),
      reservationHistory: [addHistory(updated, `Status changed to ${status}`, status), ...stored.reservationHistory]
    })) toast.success(`${reservation.customer}'s reservation marked ${status.toLowerCase()}.`);
  };
  const saveTable = () => {
    if (!tableForm.name.trim() || !tableForm.branchId || Number(tableForm.capacity) < 1) {
      toast.error('Enter a table name and a valid seat capacity.');
      return;
    }
    const nameTaken = tableRows.some((table) => table.branchId === tableForm.branchId
      && table.name.trim().toLowerCase() === tableForm.name.trim().toLowerCase()
      && table.id !== tableForm.id);
    if (nameTaken) { toast.error('A table with that name already exists at this branch.'); return; }
    const id = tableForm.id || makeLocalId('table');
    const table = { ...tableForm, id, capacity: Number(tableForm.capacity), sample: false };
    const next = {
      ...stored,
      tablesConfigured: true,
      tables: tableForm.id
        ? tableRows.map((item) => item.id === tableForm.id ? table : { ...item, sample: false })
        : [...tableRows.map((item) => ({ ...item, sample: false })), table]
    };
    if (persist(next)) setTableForm(null);
  };
  const removeTable = (table) => {
    if (stored.reservations.some((reservation) => reservation.tableId === table.id && BLOCKING_STATUSES.has(reservation.status))) {
      toast.error('This table has an active reservation and cannot be removed.');
      return;
    }
    setTableDeleteTarget(table);
  };
  const confirmRemoveTable = () => {
    if (!tableDeleteTarget) return;
    if (persist({ ...stored, tablesConfigured: true, tables: tableRows.filter((item) => item.id !== tableDeleteTarget.id).map((item) => ({ ...item, sample: false })) })) {
      setTableDeleteTarget(null);
      setTableForm(null);
    }
  };
  const reportRows = visible.map((item) => ({
    Reservation: item.id,
    Customer: item.customer,
    Phone: item.phone,
    Branch: branches.find((branch) => branch.id === item.branchId)?.name || '—',
    Date: item.date,
    Time: item.time,
    Guests: item.guests,
    Table: item.tableName || '—',
    Status: item.status,
    Order: item.orderId || '—'
  }));
  const calendarStart = new Date();
  calendarStart.setDate(1);
  calendarStart.setMonth(calendarStart.getMonth() + monthOffset);
  const daysInMonth = new Date(calendarStart.getFullYear(), calendarStart.getMonth() + 1, 0).getDate();
  const calendarCells = Array.from({ length: daysInMonth }, (_, index) => {
    const day = new Date(calendarStart.getFullYear(), calendarStart.getMonth(), index + 1);
    const key = localDateKey(day);
    return { key, day: index + 1, items: visible.filter((item) => item.date === key) };
  });
  const history = stored.reservationHistory.filter((item) => ids.includes(item.branchId)).slice(0, 100);

  return <>
    <PageHeader title="Table Reservations" subtitle="Manage branch reservations, table capacity and customer history" actions={<><button className="btn-ghost" onClick={() => csv(reportRows)}><Download size={15} /> Export CSV</button><PrintButton targetId="reservations-print-report" label="Print / PDF" /><button className="btn-ghost" onClick={() => setTableForm({ id: '', branchId: selectedBranchId || '', name: '', capacity: 2 })}><Users size={15} /> Manage tables</button><button className="btn-primary" onClick={openNew}><Plus size={16} /> New reservation</button></>} />
    <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      Reservations and table layouts are saved only in this browser; they are not shared across devices. The API has no reservation/table endpoints.
      {!stored.tablesConfigured && <span className="ml-1">Starter table layout is sample data and can be replaced under Manage tables.</span>}
      {roleKey === 'staff' && <span className="ml-1">Access is limited to your assigned branch.</span>}
    </div>
    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[['Total', stored.reservations.filter((item) => ids.includes(item.branchId)).length], ['Pending', stored.reservations.filter((item) => ids.includes(item.branchId) && item.status === 'Pending').length], ['Confirmed', stored.reservations.filter((item) => ids.includes(item.branchId) && item.status === 'Confirmed').length], ['Tables available', tableRows.filter((item) => item.branchId === selectedBranchId && !activeTableIds.has(item.id)).length]].map(([label, count]) => <div key={label} className="card p-4"><p className="text-2xl font-bold text-slate-900">{count}</p><p className="text-sm text-slate-500">{label}</p></div>)}
    </div>
    <section className="card mb-5 p-4">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
        <div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Search customer, phone or reservation…" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
        <select className="input" value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}><option value="All">All authorized branches</option>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select>
        <select className="input" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="All">All statuses</option>{STATUSES.map((status) => <option key={status}>{status}</option>)}</select>
        <input aria-label="Filter reservations by date" className="input" type="date" value={dateFilter} onChange={(event) => setDateFilter(event.target.value)} />
        <input aria-label="Check table availability at" className="input" type="time" value={slotTime} onChange={(event) => setSlotTime(event.target.value)} />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {['table', 'calendar', 'history'].map((name) => <button key={name} onClick={() => setView(name)} className={`rounded-lg px-3 py-2 text-sm font-medium capitalize ${view === name ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{name === 'history' ? 'Reservation history' : `${name} view`}</button>)}
      </div>
    </section>

    {view === 'table' && <>
      <section className="card mb-5 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Table availability · {branches.find((branch) => branch.id === selectedBranchId)?.name || 'Select a branch'}</h2><p className="text-xs text-slate-500">90-minute reservation slots · {dateFilter || localDateKey()}</p></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">{tableRows.filter((table) => table.branchId === selectedBranchId).map((table) => {
          const reservation = activeTableReservations.find((item) => item.tableId === table.id);
          return <div key={table.id} className={`rounded-lg border p-3 ${reservation ? 'border-amber-200 bg-amber-50' : 'border-emerald-200 bg-emerald-50'}`}><div className="flex items-center justify-between"><p className="font-semibold">{table.name}</p><span className={`text-xs font-medium ${reservation ? 'text-amber-700' : 'text-emerald-700'}`}>{reservation ? 'Reserved' : 'Available'}</span></div><p className="mt-1 text-xs text-slate-600">Seats {table.capacity}{reservation ? ` · ${reservation.time} ${reservation.customer}` : ''}</p></div>;
        })}</div>
      </section>
      <section className="card overflow-hidden">
        {visible.length ? <div className="overflow-x-auto"><table className="w-full min-w-[980px]"><thead><tr><th className="th">Customer</th><th className="th">Date & time</th><th className="th">Branch / table</th><th className="th">Guests</th><th className="th">Status</th><th className="th">Order</th><th className="th">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{visible.map((reservation) => <tr key={reservation.id}><td className="td"><p className="font-semibold">{reservation.customer}</p><p className="text-xs text-slate-500">{reservation.phone}</p></td><td className="td">{reservation.date}<p className="text-xs text-slate-500">{reservation.time}</p></td><td className="td">{branches.find((branch) => branch.id === reservation.branchId)?.name || '—'}<p className="text-xs text-slate-500">{reservation.tableName}</p></td><td className="td">{reservation.guests}</td><td className="td"><StatusBadge status={reservation.status} /></td><td className="td">{reservation.orderId || '—'}</td><td className="td"><div className="flex gap-1"><button className="icon-btn" title="View details" onClick={() => setDetails(reservation)}><Eye size={15} /></button><button className="icon-btn" title="Edit reservation" onClick={() => openEdit(reservation)}><Pencil size={15} /></button>{reservation.status === 'Pending' && <button className="btn-ghost px-2 py-1 text-xs" onClick={() => setStatus(reservation, 'Confirmed')}>Confirm</button>}{reservation.status === 'Confirmed' && <><button className="btn-ghost px-2 py-1 text-xs" onClick={() => setStatus(reservation, 'Seated')}>Seat</button><button className="btn-ghost px-2 py-1 text-xs" onClick={() => setStatus(reservation, 'No-show')}>No-show</button></>}{reservation.status === 'Seated' && <button className="btn-ghost px-2 py-1 text-xs" onClick={() => setStatus(reservation, 'Completed')}>Complete</button>}{['Pending', 'Confirmed', 'Seated'].includes(reservation.status) && <button className="btn-ghost px-2 py-1 text-xs text-red-600" onClick={() => setCancelTarget(reservation)}>Cancel</button>}</div></td></tr>)}</tbody></table></div> : <EmptyState title="No reservations found" text="Try changing the filters or add a new reservation." />}
      </section>
    </>}

    {view === 'calendar' && <section className="card p-4">
      <div className="mb-4 flex items-center justify-between"><button className="btn-ghost" onClick={() => setMonthOffset((value) => value - 1)}>Previous</button><h2 className="font-semibold">{calendarStart.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h2><button className="btn-ghost" onClick={() => setMonthOffset((value) => value + 1)}>Next</button></div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => <div key={day} className="p-2">{day}</div>)}</div>
      <div className="grid grid-cols-7 gap-1">{Array.from({ length: (new Date(calendarStart.getFullYear(), calendarStart.getMonth(), 1).getDay() + 6) % 7 }, (_, index) => <div key={`blank-${index}`} />)}{calendarCells.map((cell) => <div key={cell.key} className="min-h-24 rounded border border-slate-100 p-1.5"><p className="text-xs font-semibold">{cell.day}</p>{cell.items.slice(0, 2).map((item) => <button key={item.id} className="mt-1 block w-full truncate rounded bg-brand-50 px-1 py-0.5 text-left text-[10px] text-brand-800" onClick={() => setDetails(item)}>{item.time} {item.customer}</button>)}{cell.items.length > 2 && <p className="text-[10px] text-slate-500">+{cell.items.length - 2} more</p>}</div>)}</div>
      {!visible.length && <EmptyState title="No reservations in this month" />}
    </section>}

    {view === 'history' && <section className="card overflow-hidden">{history.length ? <div className="overflow-x-auto"><table className="w-full min-w-[720px]"><thead><tr><th className="th">Date & time</th><th className="th">Reservation</th><th className="th">Customer</th><th className="th">Event</th><th className="th">Status</th><th className="th">User</th></tr></thead><tbody className="divide-y divide-slate-100">{history.map((event) => <tr key={event.id}><td className="td">{new Date(event.date).toLocaleString('en-IN')}</td><td className="td">{event.reservationId}</td><td className="td">{event.customer}</td><td className="td">{event.action}</td><td className="td"><StatusBadge status={event.status} /></td><td className="td">{event.user}</td></tr>)}</tbody></table></div> : <EmptyState title="No reservation history yet" text="Changes to reservations will appear here." />}</section>}

    <Modal open={!!form} onClose={() => setForm(null)} size="lg" title={form?.id ? 'Edit reservation' : 'New reservation'} subtitle="Table assignment checks capacity and overlapping 90-minute bookings" footer={<><button className="btn-ghost" onClick={() => setForm(null)}>Cancel</button><button className="btn-primary" onClick={saveReservation}>{form?.id ? 'Save changes' : 'Book reservation'}</button></>}>
      {form && <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Customer name *"><input className="input" value={form.customer} onChange={(event) => setForm({ ...form, customer: event.target.value })} /></Field>
        <Field label="Contact number *"><input className="input" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></Field>
        <Field label="Branch *"><select className="input" value={form.branchId} onChange={(event) => setForm({ ...form, branchId: event.target.value, tableId: '' })}>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field>
        <Field label="Guests *"><input className="input" type="number" min="1" max="30" value={form.guests} onChange={(event) => setForm({ ...form, guests: event.target.value, tableId: '' })} /></Field>
        <Field label="Date *"><input className="input" type="date" min={localDateKey()} value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value, tableId: '' })} /></Field>
        <Field label="Time *"><input className="input" type="time" value={form.time} onChange={(event) => setForm({ ...form, time: event.target.value, tableId: '' })} /></Field>
        <Field label="Available table"><select className="input" value={form.tableId} onChange={(event) => setForm({ ...form, tableId: event.target.value })}><option value="">Auto-assign best fit</option>{availableFor(form, form.id || null).map((table) => <option key={table.id} value={table.id}>{table.name} · {table.capacity} seats</option>)}</select></Field>
        <Field label="Related order (optional)"><select className="input" value={form.orderId || ''} onChange={(event) => setForm({ ...form, orderId: event.target.value })}><option value="">Not linked</option>{orders.filter((order) => order.branchId === form.branchId).map((order) => <option key={order.id} value={order.id}>{order.id} · {order.customer}</option>)}</select></Field>
        <Field label="Special requests" className="sm:col-span-2"><textarea className="input min-h-20" value={form.specialRequests} onChange={(event) => setForm({ ...form, specialRequests: event.target.value })} /></Field>
        {form.id && <Field label="Status"><select className="input" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>{STATUSES.map((status) => <option key={status}>{status}</option>)}</select></Field>}
      </div>}
    </Modal>
    <Modal open={!!tableForm} onClose={() => setTableForm(null)} size="md" title={tableForm?.id ? 'Edit table' : 'Manage tables'} subtitle="Table layout is browser-local; this does not change a backend table-management module." footer={<><button className="btn-ghost" onClick={() => setTableForm(null)}>Close</button><button className="btn-primary" onClick={saveTable}>{tableForm?.id ? 'Save table' : 'Add table'}</button></>}>
      {tableForm && <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3"><Field label="Branch"><select className="input" value={tableForm.branchId} onChange={(event) => setTableForm({ ...tableForm, branchId: event.target.value })}>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field><Field label="Table name"><input className="input" value={tableForm.name} onChange={(event) => setTableForm({ ...tableForm, name: event.target.value })} placeholder="Patio 1" /></Field><Field label="Seats"><input className="input" type="number" min="1" max="30" value={tableForm.capacity} onChange={(event) => setTableForm({ ...tableForm, capacity: event.target.value })} /></Field></div>
        <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-100">{tableRows.filter((table) => table.branchId === tableForm.branchId).map((table) => <div key={table.id} className="flex items-center justify-between border-b border-slate-100 px-3 py-2 text-sm last:border-0"><span>{table.name} · {table.capacity} seats{table.sample && <span className="ml-2 text-xs text-amber-700">Sample</span>}</span><span className="flex gap-2"><button className="text-brand-700" onClick={() => setTableForm({ ...table, id: table.id })}>Edit</button><button className="text-red-600" onClick={() => removeTable(table)}>Remove</button></span></div>)}</div>
      </div>}
    </Modal>
    <Modal open={!!details} onClose={() => setDetails(null)} size="md" title="Reservation details">
      {details && <div className="space-y-3 text-sm"><div className="flex items-center justify-between"><p className="text-lg font-semibold">{details.customer}</p><StatusBadge status={details.status} /></div><p>{details.phone}</p><p><CalendarDays className="mr-2 inline" size={15} />{details.date} · {details.time}</p><p><Users className="mr-2 inline" size={15} />{details.guests} guests · {details.tableName}</p><p>Branch: {branches.find((branch) => branch.id === details.branchId)?.name || '—'}</p><p>Related order: {details.orderId || 'None'}</p><p>Special requests: {details.specialRequests || 'None'}</p></div>}
    </Modal>
    <ConfirmDialog open={!!cancelTarget} title="Cancel this reservation?" confirmText="Cancel reservation" message={`Cancel ${cancelTarget?.customer}'s reservation at ${cancelTarget?.time}? This will keep it in reservation history.`} onCancel={() => setCancelTarget(null)} onConfirm={() => { setStatus(cancelTarget, 'Cancelled'); setCancelTarget(null); }} />
    <ConfirmDialog open={!!tableDeleteTarget} title="Remove this table?" confirmText="Remove table" message={`Remove ${tableDeleteTarget?.name} from the local table layout? Past reservations keep their table history.`} onCancel={() => setTableDeleteTarget(null)} onConfirm={confirmRemoveTable} />
    <PrintReport id="reservations-print-report" title="Reservation report" subtitle={`${visible.length} reservation(s) · ${dateFilter || 'All dates'}`} branch={branchFilter === 'All' ? 'All authorized branches' : branches.find((branch) => branch.id === branchFilter)?.name || 'Selected branch'}>
      <table><thead><tr><th>Customer</th><th>Contact</th><th>Date</th><th>Time</th><th>Guests</th><th>Table</th><th>Status</th><th>Order</th></tr></thead><tbody>{reportRows.map((row, index) => <tr key={`${row.Reservation}-${index}`}><td>{row.Customer}</td><td>{row.Phone}</td><td>{row.Date}</td><td>{row.Time}</td><td>{row.Guests}</td><td>{row.Table}</td><td>{row.Status}</td><td>{row.Order}</td></tr>)}</tbody></table>
    </PrintReport>
  </>;
}

import { useEffect, useState } from 'react';
import Modal from '../ui/Modal';
import { Field, Spinner } from '../ui/misc';
import { USER_ROLES } from '../../data/users';
import { useData } from '../../context/DataContext';
import { SHIFTS } from '../../data/operations';
import { localDate } from '../../people';

const EMPTY = { name: '', email: '', phone: '', role: 'Staff', branchId: '', status: 'Active', employeeId: '', designation: '', joiningDate: localDate(), shift: 'morning' };

export default function UserFormModal({ open, user, onClose, onSave, allowedRoles = USER_ROLES, fixedBranchId, shiftOptions = SHIFTS, entityLabel = 'employee', previewOnly = false }) {
  const { branches, users } = useData();
  const [f, setF] = useState(EMPTY);
  const [er, setEr] = useState({});
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (open) { setF(user ? { ...EMPTY, ...user, branchId: fixedBranchId || user.branchId, designation: user.designation || user.role, shift: user.shift || shiftOptions[0]?.id || 'morning' } : { ...EMPTY, branchId: fixedBranchId || branches[0]?.id || '', shift: shiftOptions[0]?.id || 'morning' }); setEr({}); setSaving(false); } }, [open, user, fixedBranchId, branches, shiftOptions]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const global = f.role === 'Super Admin' || f.role === 'Franchise Owner';
  const employeeRole = f.role === 'Staff' || f.role === 'Branch Manager';

  const submit = async () => {
    const e = {};
    if (!f.name.trim()) e.name = 'Full name is required';
    if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Enter a valid email';
    else if (users.some((u) => u.email.toLowerCase() === f.email.toLowerCase() && u.id !== user?.id)) e.email = 'Email already exists';
    if (!/^\d{10}$/.test(f.phone)) e.phone = 'Enter a 10-digit phone number';
    if (employeeRole && !/^[A-Za-z0-9][A-Za-z0-9-]{1,31}$/.test(f.employeeId)) e.employeeId = 'Enter a valid employee ID';
    if (employeeRole && !f.designation.trim()) e.designation = 'Designation is required';
    if (employeeRole && !f.joiningDate) e.joiningDate = 'Joining date is required';
    setEr(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    await onSave({ ...f, branchId: fixedBranchId || (global ? 'all' : f.branchId) });
    setSaving(false);
  };
  return (
<<<<<<< HEAD
    <Modal open={open} onClose={onClose} size="md" title={`${user ? 'Edit' : 'Add'} ${entityLabel}`} subtitle={previewOnly ? 'Branch staff changes are temporary and are not saved to the server.' : 'Account details use the existing API; designation and shifts are preview-only.'}
=======
    <Modal open={open} onClose={onClose} size="md" title={`${user ? 'Edit' : 'Add'} ${entityLabel}`} subtitle={previewOnly ? 'Preview changes persist only in this browser.' : 'Account and role assignments are saved to the server.'}
>>>>>>> 6ec5001 (Updated project files)
      footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={saving} onClick={submit}>{saving && <Spinner />}{user ? 'Save changes' : 'Create user'}</button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name *" error={er.name}><input className="input" value={f.name} onChange={set('name')} /></Field>
        <Field label="Email *" error={er.email}><input className="input" type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Phone *" error={er.phone}><input className="input" maxLength={10} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value.replace(/\D/g, '') })} /></Field>
        {employeeRole && <Field label="Employee ID *" error={er.employeeId}><input className="input" maxLength={32} value={f.employeeId} onChange={set('employeeId')} /></Field>}
        {employeeRole && <Field label="Designation *" error={er.designation}><input className="input" value={f.designation} onChange={set('designation')} /></Field>}
        <Field label="Role"><select className="input" value={f.role} onChange={(event) => { const nextRole = event.target.value; setF({ ...f, role: nextRole, status: ['Staff', 'Branch Manager'].includes(nextRole) && f.status === 'On leave' ? 'Active' : f.status, joiningDate: f.joiningDate || localDate() }); }}>{allowedRoles.map((r) => <option key={r}>{r}</option>)}</select></Field>
        <Field label="Assigned branch"><select className="input" disabled={global || !!fixedBranchId} value={fixedBranchId || (global ? 'all' : f.branchId)} onChange={set('branchId')}>{global && !fixedBranchId && <option value="all">All branches</option>}{branches.filter((b) => !fixedBranchId || b.id === fixedBranchId).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
        {employeeRole && <Field label="Joining date *" error={er.joiningDate}><input className="input" type="date" value={f.joiningDate} onChange={set('joiningDate')} /></Field>}
        {entityLabel !== 'user account' && <Field label="Shift"><select className="input" value={f.shift} onChange={set('shift')}>{shiftOptions.map((shift) => <option key={shift.id} value={shift.id}>{shift.name} · {shift.start}–{shift.end}</option>)}</select></Field>}
        <Field label={employeeRole ? 'Employee status' : 'Account status'}><select className="input" value={f.status} onChange={set('status')}><option>Active</option>{!employeeRole && <option>On leave</option>}<option>Inactive</option></select></Field>
      </div>
    </Modal>
  );
}

import { api } from '../api';

export const DOMAINS = {
  payroll: 'foodops.payroll.v1',
  performance: 'foodops.staff-performance.v1',
  branch: 'foodops.branch-management.v1',
  financial: 'foodops.financial-management.v1',
  operations: 'foodops.restaurant-operations.v1',
  customer: 'foodops.customer-management.v1',
  inventory: 'foodops.inventory-supplier-workflows.v1'
};
const cache = new Map();
let generation = 0;
const pending = new Map();

function unpack(records) {
  const result = {};
  Object.values(records).sort((a, b) => a.position - b.position).forEach(({ field, kind, itemKey, value }) => {
    if (kind === 'array') (result[field] ||= []).push(value);
    else if (kind === 'map') (result[field] ||= {})[itemKey] = value;
    else result[field] = value;
  });
  return result;
}
function pack(data) {
  const records = {};
  Object.entries(data).forEach(([field, values]) => {
    if (field === 'storageError') return;
    const add = (kind, itemKey, value, position) => {
      const key = JSON.stringify([field, kind, itemKey]);
      records[key] = { field, kind, itemKey, value, position, branchId: value?.branchId || (Array.isArray(value) ? value.find(v => v?.branchId)?.branchId : null) || null };
    };
    if (Array.isArray(values)) values.forEach((value, index) => add('array', String(value?.id != null ? (field.toLowerCase().includes('history') ? [value.id, value.archivedAt || value.changedAt || value.date || index].join(':') : value.id) : typeof value === 'object' ? JSON.stringify(value) : value), value, index));
    else if (values && typeof values === 'object') Object.entries(values).forEach(([key, value], index) => add('map', key, value, index));
    else add('value', '', values, 0);
  });
  return records;
}
export async function loadBusinessRecords(roleKey) {
  const current = ++generation;
  cache.clear();
  const domains = [DOMAINS.operations];
  if (roleKey !== 'staff') domains.push(DOMAINS.branch, DOMAINS.financial, DOMAINS.customer, DOMAINS.inventory);
  if (['super_admin', 'franchise_owner'].includes(roleKey)) domains.push(DOMAINS.payroll);
  if (roleKey !== 'staff') domains.push(DOMAINS.performance);
  const results = await Promise.all(domains.map(async domain => [domain, await api('/business-records/' + domain)]));
  if (current !== generation) return;
  results.forEach(([domain, records]) => cache.set(domain, records));
}
export function readBusinessRecords(domain) {
  return unpack(cache.get(domain) || {});
}
export function writeBusinessRecords(domain, data) {
  if (!cache.has(domain)) throw new Error('Shared records are not loaded. Reload and try again.');
  const before = cache.get(domain);
  const after = pack(data);
  const changes = Object.entries(after).filter(([key, value]) => JSON.stringify(before[key]) !== JSON.stringify(value))
    .map(([key, value]) => ({ key, value: { ...value, branchId: value.branchId } }));
  Object.keys(before).filter(key => !(key in after)).forEach(key => changes.push({ key, delete: true }));
  cache.set(domain, after);
  if (!changes.length) return;
  const previous = pending.get(domain) || Promise.resolve();
  const request = previous.catch(() => {}).then(() => api('/business-records/' + domain, {
    method: 'POST', body: JSON.stringify({ changes })
  }));
  pending.set(domain, request);
  request.catch(error => {
    window.dispatchEvent(new CustomEvent('foodops:save-error', { detail: error.message }));
  });
}

// Copy previous browser records without replacing records already on the server.
export async function importLegacyBusinessRecords() {
  const domains = [DOMAINS.branch, DOMAINS.financial, DOMAINS.operations, DOMAINS.customer, DOMAINS.inventory];
  let count = 0;
  for (const domain of domains) {
    const raw = localStorage.getItem(domain);
    if (!raw) continue;
    const data = JSON.parse(raw);
    if (domain === DOMAINS.customer && Array.isArray(data.complaints)) {
      data.complaints = data.complaints.filter(c => !['CMP-2048', 'CMP-2047'].includes(c.id));
    }
    const existing = cache.get(domain) || {};
    const entries = Object.entries(pack(data)).filter(([key]) => !(key in existing));
    if (!entries.length) continue;
    await api('/business-records/' + domain, {
      method: 'POST', body: JSON.stringify({ changes: entries.map(([key, value]) => ({ key, value })) })
    });
    cache.set(domain, { ...existing, ...Object.fromEntries(entries) });
    count += entries.length;
  }
  return count;
}

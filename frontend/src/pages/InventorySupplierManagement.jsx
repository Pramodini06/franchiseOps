import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Activity, AlertTriangle, ArrowLeftRight, BarChart3, BellRing, CalendarDays, ClipboardList, Clock, Download, Plus, Search, Truck, Wallet } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { usePagination, useScope } from '../hooks';
import { stockStatus } from '../data/operations';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Modal from '../components/ui/Modal';
import Pagination from '../components/ui/Pagination';
import StatCard from '../components/ui/StatCard';
import StatusBadge from '../components/ui/StatusBadge';
import { EmptyState, Field, PageHeader } from '../components/ui/misc';
import { PrintButton, PrintReport } from '../components/ui/PrintReport';

const STORAGE_KEY = 'foodops.inventory-supplier-workflows.v1';
const CATEGORIES = ['Produce', 'Dairy', 'Protein', 'Grains', 'Pantry', 'Beverages', 'Packaging'];
const ORDER_STATUSES = ['Draft', 'Pending Approval', 'Approved', 'Ordered', 'Partially Received', 'Received', 'Cancelled'];
const REASONS = ['Damaged Items', 'Missing Stock', 'Incorrect Stock Entry', 'Stock Correction', 'Other'];
const WASTE_REASONS = ['Expired Food', 'Spoiled Food', 'Over-preparation', 'Damaged Items', 'Customer Returns', 'Other'];
const PAYMENT_METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Card'];
const today = () => new Date().toISOString().slice(0, 10);
const makeId = (prefix) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const fmt = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const readStored = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      supplierProfiles: saved.supplierProfiles || {},
      supplierArchive: saved.supplierArchive || [],
      orderMeta: saved.orderMeta || {},
      adjustments: saved.adjustments || [],
      wastage: saved.wastage || [],
      payments: saved.payments || [],
      transfers: saved.transfers || [],
      expiryLots: saved.expiryLots || []
    };
  } catch (error) {
    console.error('Could not read inventory workflow records:', error);
    return { supplierProfiles: {}, supplierArchive: [], orderMeta: {}, adjustments: [], wastage: [], payments: [], transfers: [], expiryLots: [] };
  }
};

function downloadCsv(filename, rows) {
  if (!rows.length) return;
  const quote = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const csv = [Object.keys(rows[0]), ...rows.map((row) => Object.values(row))]
    .map((row) => row.map(quote).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

const TABS = [
  ['suppliers', 'Supplier Management', Truck],
  ['purchases', 'Purchase Orders', ClipboardList],
  ['low-stock', 'Low Stock Alerts', BellRing],
  ['adjustments', 'Stock Adjustments', Activity],
  ['wastage', 'Food Wastage', AlertTriangle],
  ['valuation', 'Inventory Valuation', BarChart3],
  ['payments', 'Supplier Payments', Wallet],
  ['transfers', 'Stock Transfer', ArrowLeftRight],
  ['expiry', 'Expiry Tracking', CalendarDays],
  ['history', 'Stock History', Clock]
];

export default function InventorySupplierManagement() {
  const { roleKey, user } = useAuth();
  const { branches, inventory, addInventoryItem, updateInventoryItem, refresh } = useData();
  const { scopeBranches, ids } = useScope();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.some(([key]) => key === searchParams.get('tab')) ? searchParams.get('tab') : 'suppliers';
  const [stored, setStored] = useState(readStored);
  const [suppliers, setSuppliers] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [branchFilter, setBranchFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [form, setForm] = useState(null);
  const [pendingAction, setPendingAction] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(stored)); }
    catch (error) { toast.error(`Could not save this browser's workflow history: ${error.message}`); }
  }, [stored, toast]);

  useEffect(() => {
    let active = true;
    Promise.all([api('/suppliers'), api('/purchases')])
      .then(([supplierRows, purchaseRows]) => {
        if (!active) return;
        setSuppliers(supplierRows);
        setPurchases(purchaseRows);
        setLoadError('');
      })
      .catch((error) => { if (active) setLoadError(error.message || 'Could not load suppliers and purchase orders.'); });
    return () => { active = false; };
  }, []);

  const scopedInventory = useMemo(() => inventory.filter((item) => ids.includes(item.branchId)), [inventory, ids]);
  const scopedSuppliers = useMemo(() => suppliers.filter((item) => ids.includes(item.branchId) && !stored.supplierArchive.includes(item.id)), [suppliers, ids, stored.supplierArchive]);
  const scopedPurchases = useMemo(() => purchases.filter((item) => ids.includes(item.branchId)), [purchases, ids]);
  const branchName = (id) => branches.find((branch) => branch.id === id)?.name || 'Unknown branch';
  const stockCost = (item) => {
    const candidates = scopedPurchases.flatMap((purchase) => purchase.lines
      .filter((line) => line.inventory_id === item.id || line.inventoryId === item.id)
      .map((line) => ({ cost: Number(line.unit_cost ?? line.unitCost), date: purchase.created_at || '' })))
      .filter((line) => Number.isFinite(line.cost) && line.cost > 0)
      .sort((a, b) => b.date.localeCompare(a.date));
    return candidates[0]?.cost ?? null;
  };
  const orders = scopedPurchases.map((purchase) => ({
    ...purchase,
    status: stored.orderMeta[purchase.id]?.status || purchase.status,
    expectedDeliveryDate: stored.orderMeta[purchase.id]?.expectedDeliveryDate || '',
    orderDate: purchase.created_at ? purchase.created_at.slice(0, 10) : ''
  }));
  const visibleBranches = branchFilter === 'All' ? scopeBranches : scopeBranches.filter((branch) => branch.id === branchFilter);
  const branchInventory = scopedInventory.filter((item) => visibleBranches.some((branch) => branch.id === item.branchId));
  const visibleSuppliers = scopedSuppliers.filter((supplier) => (
    (branchFilter === 'All' || supplier.branchId === branchFilter)
    && (statusFilter === 'All' || (stored.supplierProfiles[supplier.id]?.status || supplier.status) === statusFilter)
    && (categoryFilter === 'All' || (stored.supplierProfiles[supplier.id]?.categories || []).includes(categoryFilter))
    && `${supplier.name} ${supplier.id} ${supplier.contact} ${supplier.phone}`.toLowerCase().includes(query.toLowerCase())
  ));
  const visibleOrders = orders.filter((purchase) => (
    (branchFilter === 'All' || purchase.branchId === branchFilter)
    && (statusFilter === 'All' || purchase.status === statusFilter)
    && (!dateFrom || purchase.orderDate >= dateFrom)
    && (!dateTo || purchase.orderDate <= dateTo)
    && `${purchase.id} ${purchase.supplierName}`.toLowerCase().includes(query.toLowerCase())
  ));
  const lowStock = branchInventory.filter((item) => stockStatus(item) === 'Low stock');
  const outOfStock = branchInventory.filter((item) => stockStatus(item) === 'Out of stock');
  const totalValue = branchInventory.reduce((sum, item) => sum + (stockCost(item) ?? 0) * item.quantity, 0);
  const payments = stored.payments.filter((payment) => ids.includes(payment.branchId));
  const outstanding = orders.reduce((sum, purchase) => {
    const amount = purchase.lines.reduce((lineSum, line) => lineSum + Number(line.quantity) * Number(line.unit_cost ?? line.unitCost), 0);
    return sum + Math.max(0, amount - payments.filter((payment) => payment.purchaseId === purchase.id && payment.verified).reduce((paid, payment) => paid + Number(payment.amount), 0));
  }, 0);
  const page = usePagination(tab === 'suppliers' ? visibleSuppliers : tab === 'purchases' ? visibleOrders : branchInventory, 8);
  const canApprove = ['super_admin', 'franchise_owner'].includes(roleKey);
  const canPay = ['super_admin', 'franchise_owner'].includes(roleKey);
  const paymentRows = orders.map((purchase) => {
    const total = purchase.lines.reduce((sum, line) => sum + Number(line.quantity) * Number(line.unit_cost ?? line.unitCost), 0);
    const paid = payments.filter((payment) => payment.purchaseId === purchase.id && payment.verified).reduce((sum, payment) => sum + Number(payment.amount), 0);
    const balance = Math.max(0, total - paid);
    const status = balance <= 0 && total > 0 ? 'Paid'
      : paid > 0 ? 'Partially Paid'
        : purchase.expectedDeliveryDate && purchase.expectedDeliveryDate < today() ? 'Overdue' : 'Pending';
    return { purchase, total, paid, balance, status };
  });
  const filteredPayments = payments.filter((payment) => (
    (branchFilter === 'All' || payment.branchId === branchFilter)
    && (!dateFrom || payment.date >= dateFrom)
    && (!dateTo || payment.date <= dateTo)
  ));

  const saveSupplier = async () => {
    if (!form?.name?.trim() || !form?.phone?.trim() || !form?.contact?.trim() || !form.branchId) {
      toast.error('Enter a supplier name, contact, phone number and branch.');
      return;
    }
    setBusy(true);
    try {
      if (form.id) {
        setStored((current) => ({ ...current, supplierProfiles: { ...current.supplierProfiles, [form.id]: { ...form, name: form.name.trim(), contact: form.contact.trim(), phone: form.phone.trim() } } }));
        toast.success('Supplier profile updated in this browser.');
      } else {
        const created = await api('/suppliers', { method: 'POST', body: JSON.stringify({ ...form, name: form.name.trim(), contact: form.contact.trim(), phone: form.phone.trim(), email: form.email.trim() }) });
        setStored((current) => ({ ...current, supplierProfiles: { ...current.supplierProfiles, [created.id]: { ...form, ...created } } }));
        setSuppliers((current) => [created, ...current]);
        toast.success('Supplier added.');
      }
      setForm(null);
    } catch (error) { toast.error(error.message || 'Could not save supplier.'); }
    finally { setBusy(false); }
  };

  const startSupplier = (supplier = null) => {
    const profile = supplier ? { ...supplier, ...stored.supplierProfiles[supplier.id] } : {};
    setForm({ type: 'supplier', id: supplier?.id, name: profile.name || '', contact: profile.contact || '', phone: profile.phone || '', email: profile.email || '', address: profile.address || '', categories: profile.categories || [], status: profile.status || 'Active', branchId: profile.branchId || scopeBranches[0]?.id || '' });
  };

  const startPurchase = (item = null) => {
    const branchId = item?.branchId || scopeBranches[0]?.id || '';
    const availableItem = scopedInventory.find((stock) => stock.branchId === branchId);
    setForm({
      type: 'purchase',
      branchId,
      supplierId: scopedSuppliers.find((supplier) => supplier.branchId === branchId && (stored.supplierProfiles[supplier.id]?.status || supplier.status) === 'Active')?.id || '',
      orderDate: today(),
      expectedDeliveryDate: '',
      lines: [{ inventoryId: item?.id || availableItem?.id || '', quantity: '1', unitCost: String(stockCost(item || availableItem) || 0) }]
    });
  };

  const savePurchase = async () => {
    if (!form.supplierId || !form.branchId || !form.lines.length || form.lines.some((line) => !line.inventoryId || Number(line.quantity) <= 0 || Number(line.unitCost) < 0)) {
      toast.error('Choose a supplier, branch and valid products, quantities and unit prices.');
      return;
    }
    setBusy(true);
    try {
      const created = await api('/purchases', {
        method: 'POST',
        body: JSON.stringify({ supplierId: form.supplierId, branchId: form.branchId, lines: form.lines.map((line) => ({ inventoryId: line.inventoryId, quantity: Number(line.quantity), unitCost: Number(line.unitCost) })) })
      });
      setStored((current) => ({ ...current, orderMeta: { ...current.orderMeta, [created.id]: { status: 'Draft', orderDate: form.orderDate, expectedDeliveryDate: form.expectedDeliveryDate } } }));
      setPurchases((current) => [{ ...created, supplierName: scopedSuppliers.find((supplier) => supplier.id === created.supplierId)?.name || '', created_at: form.orderDate, lines: form.lines.map((line) => ({ inventory_id: line.inventoryId, quantity: Number(line.quantity), unit_cost: Number(line.unitCost), itemName: scopedInventory.find((stock) => stock.id === line.inventoryId)?.name || '', unit: scopedInventory.find((stock) => stock.id === line.inventoryId)?.unit || '' })) }, ...current]);
      setForm(null);
      setPendingAction(null);
      toast.success('Purchase order created as a draft.');
    } catch (error) { toast.error(error.message || 'Could not create purchase order.'); }
    finally { setBusy(false); }
  };

  const setOrderStatus = (purchase, status) => {
    setStored((current) => ({ ...current, orderMeta: { ...current.orderMeta, [purchase.id]: { ...current.orderMeta[purchase.id], status } } }));
    setPendingAction(null);
    toast.success(`${purchase.id} marked ${status.toLowerCase()}.`);
  };

  const receivePurchase = async (purchase) => {
    try {
      await api(`/purchases/${purchase.id}/receive`, { method: 'POST' });
      setStored((current) => ({ ...current, orderMeta: { ...current.orderMeta, [purchase.id]: { ...current.orderMeta[purchase.id], status: 'Received' } } }));
      await Promise.all([refresh(), reloadPurchases()]);
      toast.success('Purchase received and inventory updated.');
    } catch (error) { toast.error(error.message || 'Could not receive this purchase.'); }
    finally { setPendingAction(null); }
  };

  const reloadPurchases = async () => {
    const result = await api('/purchases');
    setPurchases(result);
  };

  const applyStockChange = async (kind) => {
    if (!form?.inventoryId || Number(form.quantity) <= 0) {
      toast.error('Choose an item and enter a quantity greater than zero.');
      return;
    }
    const item = scopedInventory.find((stock) => stock.id === form.inventoryId);
    if (!item) { toast.error('The selected item is not available in your branch scope.'); return; }
    const quantity = Number(form.quantity);
    const nextQuantity = kind === 'adjustment'
      ? form.direction === 'Increase' ? item.quantity + quantity : item.quantity - quantity
      : item.quantity - quantity;
    if (nextQuantity < 0) { toast.error('The quantity cannot exceed available stock.'); return; }
    if (kind === 'wastage' && !form.reason) { toast.error('Select a wastage reason.'); return; }
    if (kind === 'adjustment' && !form.reason) { toast.error('Select an adjustment reason.'); return; }
    setBusy(true);
    try {
      await updateInventoryItem(item.id, { ...item, quantity: nextQuantity });
      const record = {
        id: makeId(kind), inventoryId: item.id, itemName: item.name, branchId: item.branchId,
        unit: item.unit, quantity, previousQuantity: item.quantity, newQuantity: nextQuantity,
        reason: form.reason, date: form.date || today(), user: user.name, note: form.note || ''
      };
      setStored((current) => ({ ...current, [kind === 'adjustment' ? 'adjustments' : 'wastage']: [record, ...current[kind === 'adjustment' ? 'adjustments' : 'wastage']] }));
      await refresh();
      toast.success(kind === 'adjustment' ? 'Stock adjustment applied.' : 'Wastage recorded and inventory reduced.');
      setForm(null);
      setPendingAction(null);
    } catch (error) { toast.error(error.message || 'Could not update inventory.'); }
    finally { setBusy(false); }
  };

  const savePayment = () => {
    if (!canPay) { toast.error('Your role cannot record supplier payments.'); return; }
    const purchase = orders.find((item) => item.id === form.purchaseId);
    if (!purchase || Number(form.amount) <= 0) { toast.error('Choose a purchase order and enter a valid payment amount.'); return; }
    const total = purchase.lines.reduce((sum, line) => sum + Number(line.quantity) * Number(line.unit_cost ?? line.unitCost), 0);
    const paid = payments.filter((payment) => payment.purchaseId === purchase.id).reduce((sum, payment) => sum + Number(payment.amount), 0);
    if (Number(form.amount) > total - paid) { toast.error('Payment exceeds the outstanding purchase balance.'); return; }
    const payment = { id: makeId('pay'), purchaseId: purchase.id, supplierId: purchase.supplier_id || purchase.supplierId, supplierName: purchase.supplierName, invoiceNumber: form.invoiceNumber.trim(), branchId: purchase.branchId, amount: Number(form.amount), date: form.date, method: form.method, verified: false, recordedBy: user.name };
    setStored((current) => ({ ...current, payments: [payment, ...current.payments] }));
    setForm(null);
    setPendingAction(null);
    toast.success('Supplier payment recorded in this browser.');
  };

  const saveExpiry = () => {
    if (!form.inventoryId || Number(form.quantity) <= 0 || !form.expiryDate) { toast.error('Choose an item, quantity and expiry date.'); return; }
    const item = scopedInventory.find((stock) => stock.id === form.inventoryId);
    if (Number(form.quantity) > item.quantity) { toast.error('Expiry quantity exceeds available stock.'); return; }
    setStored((current) => ({ ...current, expiryLots: [{ id: makeId('lot'), inventoryId: item.id, itemName: item.name, branchId: item.branchId, quantity: Number(form.quantity), expiryDate: form.expiryDate }, ...current.expiryLots] }));
    setForm(null);
    toast.success('Expiry lot added.');
  };

  const saveTransfer = async () => {
    const item = scopedInventory.find((stock) => stock.id === form.inventoryId);
    const destination = branches.find((branch) => branch.id === form.destinationBranchId);
    const source = branches.find((branch) => branch.id === form.sourceBranchId);
    const quantity = Number(form.quantity);
    if (!item || !destination || !source || source.id === destination.id || quantity <= 0 || quantity > item.quantity) {
      toast.error('Choose different source and destination branches and a valid available quantity.');
      return;
    }
    const destinationItem = inventory.find((stock) => stock.branchId === destination.id && stock.name.toLowerCase() === item.name.toLowerCase() && stock.unit === item.unit);
    setBusy(true);
    try {
      await updateInventoryItem(item.id, { ...item, quantity: item.quantity - quantity });
      try {
        if (destinationItem) await updateInventoryItem(destinationItem.id, { ...destinationItem, quantity: destinationItem.quantity + quantity });
        else await addInventoryItem({ name: item.name, category: item.category, quantity, unit: item.unit, minimum: item.minimum, branchId: destination.id });
      } catch (error) {
        await updateInventoryItem(item.id, { ...item, quantity: item.quantity });
        throw error;
      }
      const transfer = { id: makeId('transfer'), itemName: item.name, quantity, unit: item.unit, sourceBranchId: source.id, destinationBranchId: destination.id, date: today(), user: user.name };
      setStored((current) => ({ ...current, transfers: [transfer, ...current.transfers] }));
      await refresh();
      setForm(null);
      setPendingAction(null);
      toast.success('Stock transfer completed.');
    } catch (error) { toast.error(error.message || 'Could not complete the stock transfer.'); }
    finally { setBusy(false); }
  };

  const markExpiryWasted = (lot) => {
    const item = scopedInventory.find((stock) => stock.id === lot.inventoryId);
    if (!item || item.quantity < lot.quantity) { toast.error('Not enough current stock to confirm this expired lot.'); return; }
    setPendingAction({ title: 'Confirm expired stock wastage?', message: `This will remove ${lot.quantity} ${item.unit} of ${item.name} from inventory.`, action: async () => {
      try {
        await updateInventoryItem(item.id, { ...item, quantity: item.quantity - lot.quantity });
        const record = { id: makeId('wastage'), inventoryId: item.id, itemName: item.name, branchId: item.branchId, unit: item.unit, quantity: lot.quantity, previousQuantity: item.quantity, newQuantity: item.quantity - lot.quantity, reason: 'Expired Food', date: today(), user: user.name, note: `Expiry lot ${lot.expiryDate}` };
        setStored((current) => ({ ...current, expiryLots: current.expiryLots.filter((entry) => entry.id !== lot.id), wastage: [record, ...current.wastage] }));
        await refresh();
        toast.success('Expired stock recorded as wastage.');
      } catch (error) { toast.error(error.message || 'Could not write off expired stock.'); }
      setPendingAction(null);
    } });
  };

  const selectedTab = TABS.find(([key]) => key === tab);
  const historyRows = [
    ...stored.adjustments.map((record) => ({ ...record, kind: 'Adjustment' })),
    ...stored.wastage.map((record) => ({ ...record, kind: 'Wastage' })),
    ...stored.transfers.map((record) => ({ ...record, branchId: record.sourceBranchId, kind: 'Transfer' })),
    ...orders.map((order) => ({ id: order.id, date: order.orderDate, itemName: order.lines.map((line) => line.itemName).join(', '), quantity: order.lines.reduce((sum, line) => sum + Number(line.quantity), 0), unit: '', branchId: order.branchId, reason: order.status, kind: 'Purchase' }))
  ].filter((record) => branchFilter === 'All' || record.branchId === branchFilter).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const reportRows = tab === 'suppliers' ? visibleSuppliers.map((item) => ({ Supplier: item.name, ID: item.id, Contact: item.contact, Phone: item.phone, Email: item.email, Status: stored.supplierProfiles[item.id]?.status || item.status, Branch: branchName(item.branchId) }))
    : tab === 'purchases' ? visibleOrders.map((item) => ({ Order: item.id, Supplier: item.supplierName, Branch: branchName(item.branchId), Status: item.status, Total: item.lines.reduce((sum, line) => sum + Number(line.quantity) * Number(line.unit_cost ?? line.unitCost), 0) }))
      : tab === 'low-stock' ? branchInventory.filter((item) => stockStatus(item) !== 'In stock').map((item) => ({ Item: item.name, Quantity: item.quantity, Unit: item.unit, Minimum: item.minimum, Status: stockStatus(item), Branch: branchName(item.branchId) }))
        : tab === 'adjustments' ? stored.adjustments.filter((record) => branchFilter === 'All' || record.branchId === branchFilter).map((record) => ({ Date: record.date, Item: record.itemName, Previous: record.previousQuantity, Change: record.quantity, New: record.newQuantity, Reason: record.reason, Branch: branchName(record.branchId), User: record.user }))
          : tab === 'wastage' ? stored.wastage.filter((record) => branchFilter === 'All' || record.branchId === branchFilter).map((record) => ({ Date: record.date, Item: record.itemName, Quantity: `${record.quantity} ${record.unit}`, Reason: record.reason, Branch: branchName(record.branchId), User: record.user }))
            : tab === 'valuation' ? branchInventory.map((item) => ({ Item: item.name, Category: item.category, Quantity: `${item.quantity} ${item.unit}`, 'Unit cost': stockCost(item) ?? 'Incomplete', 'Stock value': stockCost(item) === null ? 'Estimate unavailable' : fmt(stockCost(item) * item.quantity), Branch: branchName(item.branchId) }))
              : tab === 'payments' ? filteredPayments.map((payment) => ({ Date: payment.date, Supplier: payment.supplierName, Order: payment.purchaseId, Invoice: payment.invoiceNumber, Amount: payment.amount, Method: payment.method, Branch: branchName(payment.branchId), Verified: payment.verified }))
                : tab === 'transfers' ? stored.transfers.filter((record) => ids.includes(record.sourceBranchId)).map((record) => ({ Date: record.date, Item: record.itemName, Quantity: `${record.quantity} ${record.unit}`, From: branchName(record.sourceBranchId), To: branchName(record.destinationBranchId), User: record.user }))
                  : tab === 'expiry' ? stored.expiryLots.filter((lot) => ids.includes(lot.branchId)).map((lot) => ({ Item: lot.itemName, Quantity: lot.quantity, 'Expiry date': lot.expiryDate, Branch: branchName(lot.branchId) }))
                    : historyRows.map((record) => ({ Date: record.date || '', Type: record.kind, Item: record.itemName, Quantity: `${record.quantity} ${record.unit}`, Reference: record.reason || record.id, Branch: branchName(record.branchId), User: record.user || '' }));
  const title = selectedTab?.[1] || 'Inventory Management';
  const branchSelect = <select className="input" value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}><option value="All">All authorized branches</option>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select>;
  const printReport = <PrintReport id="inventory-management-report" title={title} subtitle={`${reportRows.length} record(s)`} branch={branchFilter === 'All' ? 'All authorized branches' : branchName(branchFilter)}><table><thead><tr>{Object.keys(reportRows[0] || {}).map((heading) => <th key={heading}>{heading}</th>)}</tr></thead><tbody>{reportRows.map((row, index) => <tr key={index}>{Object.values(row).map((value, cell) => <td key={cell}>{value}</td>)}</tr>)}</tbody></table></PrintReport>;

  return <>
    <PageHeader title={title} subtitle="Branch-scoped inventory, supplier and purchasing workflows"
      actions={<><button className="btn-ghost" onClick={() => downloadCsv(`${tab}-report.csv`, reportRows)}><Download size={15} /> Export CSV</button><PrintButton targetId="inventory-management-report" label="Print / PDF" />{tab === 'suppliers' && <button className="btn-primary" onClick={() => startSupplier()}><Plus size={16} /> Add supplier</button>}{tab === 'purchases' && <button className="btn-primary" onClick={() => startPurchase()}><Plus size={16} /> Create purchase order</button>}{tab === 'wastage' && <button className="btn-primary" onClick={() => setForm({ type: 'wastage', inventoryId: branchInventory[0]?.id || '', quantity: '1', reason: WASTE_REASONS[0], date: today(), note: '' })}><Plus size={16} /> Record wastage</button>}</>} />
    {loadError && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{loadError}</div>}
    <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">Supplier profile edits, purchase workflow stages, adjustments, wastage, payment records, transfers and expiry lots are stored in this browser. Inventory quantities and received purchase orders continue to use the FoodOps API.</div>
    {tab === 'suppliers' && <>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Truck} label="Suppliers" value={scopedSuppliers.length} tone="brand" />
        <StatCard icon={Activity} label="Active suppliers" value={scopedSuppliers.filter((item) => (stored.supplierProfiles[item.id]?.status || item.status) === 'Active').length} tone="emerald" />
        <StatCard icon={ClipboardList} label="Purchase orders" value={scopedPurchases.length} tone="sky" />
        <StatCard icon={Wallet} label="Outstanding balance" value={fmt(outstanding)} tone="amber" />
      </div>
      <div className="card">
        <div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-2 xl:grid-cols-5">
          <div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Search supplier or ID" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
          <select className="input" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="All">All statuses</option><option>Active</option><option>Inactive</option></select>
          <select className="input" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="All">All product categories</option>{CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select>
          {branchSelect}<span className="self-center text-xs text-slate-500">{visibleSuppliers.length} supplier(s)</span>
        </div>
        {visibleSuppliers.length ? <div className="overflow-x-auto"><table className="w-full min-w-[920px]"><thead><tr>{['Supplier / ID', 'Contact', 'Phone / Email', 'Categories', 'Branch', 'Status', 'Actions'].map((head) => <th className="th" key={head}>{head}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{visibleSuppliers.map((supplier) => { const profile = { ...supplier, ...stored.supplierProfiles[supplier.id] }; return <tr key={supplier.id}><td className="td font-semibold">{profile.name}<span className="block text-xs font-normal text-slate-500">{supplier.id}</span></td><td className="td">{profile.contact}<span className="block text-xs text-slate-500">{profile.address || 'Address not set'}</span></td><td className="td">{profile.phone}<span className="block text-xs text-slate-500">{profile.email || '—'}</span></td><td className="td">{(profile.categories || []).join(', ') || '—'}</td><td className="td">{branchName(supplier.branchId)}</td><td className="td"><StatusBadge status={profile.status} /></td><td className="td"><div className="flex gap-2"><button className="btn-ghost px-2 py-1 text-xs" onClick={() => startSupplier(supplier)}>View / edit</button><button className="btn-ghost px-2 py-1 text-xs text-red-700" onClick={() => setPendingAction({ title: 'Archive supplier?', message: `Hide ${profile.name} from supplier selection? Existing purchase history will remain.`, action: () => { setStored((current) => ({ ...current, supplierArchive: [...current.supplierArchive, supplier.id] })); setPendingAction(null); toast.success('Supplier archived in this browser.'); } })}>Archive</button></div></td></tr>; })}</tbody></table></div> : <EmptyState title="No suppliers found" text="Add a supplier or adjust the search and filters." />}
        <Pagination {...page} onChange={page.setPage} />
      </div>
    </>}
    {tab === 'purchases' && <>
      <div className="card mb-4"><div className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-6"><div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Search PO or supplier" value={query} onChange={(event) => setQuery(event.target.value)} /></div><select className="input" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="All">All statuses</option>{ORDER_STATUSES.map((status) => <option key={status}>{status}</option>)}</select>{branchSelect}<input aria-label="Orders from date" title="Orders from date" className="input" type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /><input aria-label="Orders to date" title="Orders to date" className="input" type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /><span className="self-center text-xs text-slate-500">{visibleOrders.length} order(s)</span></div>
        {visibleOrders.length ? <div className="overflow-x-auto"><table className="w-full min-w-[980px]"><thead><tr>{['Order / Date', 'Supplier', 'Branch', 'Products', 'Total', 'Expected', 'Status', 'Actions'].map((head) => <th className="th" key={head}>{head}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{visibleOrders.map((purchase) => { const total = purchase.lines.reduce((sum, line) => sum + Number(line.quantity) * Number(line.unit_cost ?? line.unitCost), 0); return <tr key={purchase.id}><td className="td font-semibold">{purchase.id}<span className="block text-xs font-normal text-slate-500">{purchase.orderDate}</span></td><td className="td">{purchase.supplierName}</td><td className="td">{branchName(purchase.branchId)}</td><td className="td">{purchase.lines.map((line) => `${line.itemName}: ${line.quantity} ${line.unit}`).join(' · ')}</td><td className="td font-semibold">{fmt(total)}</td><td className="td">{purchase.expectedDeliveryDate || '—'}</td><td className="td"><StatusBadge status={purchase.status} /></td><td className="td"><div className="flex flex-wrap gap-1">{['Draft', 'Pending Approval'].includes(purchase.status) && canApprove && <button className="btn-ghost px-2 py-1 text-xs" onClick={() => setOrderStatus(purchase, 'Approved')}>Approve</button>}{purchase.status === 'Draft' && !canApprove && <button className="btn-ghost px-2 py-1 text-xs" onClick={() => setOrderStatus(purchase, 'Pending Approval')}>Request approval</button>}{purchase.status === 'Approved' && <button className="btn-ghost px-2 py-1 text-xs" onClick={() => setOrderStatus(purchase, 'Ordered')}>Mark ordered</button>}{['Draft', 'Approved', 'Ordered', 'Partially Received'].includes(purchase.status) && <button className="btn-primary px-2 py-1 text-xs" onClick={() => setPendingAction({ title: 'Confirm purchase receipt?', message: `Confirm that all items on ${purchase.id} were received in full?`, action: () => receivePurchase(purchase) })}>Receive</button>}{['Draft', 'Pending Approval'].includes(purchase.status) && canApprove && <button className="btn-ghost px-2 py-1 text-xs text-red-700" onClick={() => setPendingAction({ title: 'Reject purchase order?', message: `Cancel ${purchase.id}?`, action: () => setOrderStatus(purchase, 'Cancelled') })}>Reject</button>}</div></td></tr>; })}</tbody></table></div> : <EmptyState title="No purchase orders" text="Create a purchase order using a supplier and one or more inventory items." />}
        <Pagination {...page} onChange={page.setPage} />
      </div>
    </>}
    {tab === 'low-stock' && <>
      <div className="mb-4 grid gap-3 sm:grid-cols-3"><StatCard icon={AlertTriangle} label="Low stock" value={lowStock.length} tone="amber" /><StatCard icon={BellRing} label="Out of stock" value={outOfStock.length} tone="rose" /><StatCard icon={ClipboardList} label="Items monitored" value={branchInventory.length} tone="brand" /></div>
      <div className="card overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4"><h2 className="font-semibold">Restock alerts <span className="text-sm font-normal text-slate-500">· Alerts resolve automatically when stock rises above minimum</span></h2>{branchSelect}</div>{[...outOfStock, ...lowStock].length ? <div className="overflow-x-auto"><table className="w-full min-w-[720px]"><thead><tr>{['Item', 'Current', 'Minimum', 'Branch', 'Status', 'Action'].map((head) => <th className="th" key={head}>{head}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{[...outOfStock, ...lowStock].filter((item) => branchFilter === 'All' || item.branchId === branchFilter).map((item) => <tr key={item.id}><td className="td font-semibold">{item.name}</td><td className="td">{item.quantity} {item.unit}</td><td className="td">{item.minimum} {item.unit}</td><td className="td">{branchName(item.branchId)}</td><td className="td"><StatusBadge status={stockStatus(item)} /></td><td className="td"><button className="btn-primary px-3 py-1.5 text-xs" onClick={() => { setSearchParams({ tab: 'purchases' }); startPurchase(item); }}>Restock</button></td></tr>)}</tbody></table></div> : <EmptyState title="Stock levels are healthy" text="No items are currently at or below their minimum stock levels." />}</div>
    </>}
    {tab === 'adjustments' && <>
      <div className="card"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4"><div><h2 className="font-semibold">Stock adjustment history</h2><p className="text-xs text-slate-500">Adjustments update the existing Inventory quantities.</p></div><div className="flex gap-2">{branchSelect}<button className="btn-primary" onClick={() => setForm({ type: 'adjustment', inventoryId: branchInventory[0]?.id || '', direction: 'Decrease', quantity: '1', reason: REASONS[0], date: today(), note: '' })}><Plus size={15} /> New adjustment</button></div></div>{stored.adjustments.filter((record) => branchFilter === 'All' || record.branchId === branchFilter).length ? <div className="overflow-x-auto"><table className="w-full min-w-[820px]"><thead><tr>{['Date', 'Item', 'Previous', 'Change', 'New quantity', 'Reason', 'Branch', 'User'].map((head) => <th className="th" key={head}>{head}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{stored.adjustments.filter((record) => branchFilter === 'All' || record.branchId === branchFilter).map((record) => <tr key={record.id}><td className="td">{record.date}</td><td className="td font-semibold">{record.itemName}</td><td className="td">{record.previousQuantity} {record.unit}</td><td className="td">{record.quantity} {record.unit}</td><td className="td">{record.newQuantity} {record.unit}</td><td className="td">{record.reason}{record.note && <span className="block text-xs text-slate-500">{record.note}</span>}</td><td className="td">{branchName(record.branchId)}</td><td className="td">{record.user}</td></tr>)}</tbody></table></div> : <EmptyState title="No stock adjustments" text="Confirmed adjustments will appear here." />}</div>
    </>}
    {tab === 'wastage' && <>
      {(() => { const filteredWaste = stored.wastage.filter((record) => branchFilter === 'All' || record.branchId === branchFilter); const costOf = (record) => { const stock = scopedInventory.find((item) => item.id === record.inventoryId); return (stock ? stockCost(stock) || 0 : 0) * record.quantity; }; const todayWaste = filteredWaste.filter((record) => record.date === today()); const weekWaste = filteredWaste.filter((record) => Date.now() - new Date(`${record.date}T00:00:00`).getTime() <= 7 * 86400000); const monthWaste = filteredWaste.filter((record) => record.date.slice(0, 7) === today().slice(0, 7)); const itemTotals = filteredWaste.reduce((map, record) => { map[record.itemName] = (map[record.itemName] || 0) + record.quantity; return map; }, {}); const mostWasted = Object.entries(itemTotals).sort((a, b) => b[1] - a[1])[0]; const branchTotals = scopeBranches.map((branch) => ({ branch, value: filteredWaste.filter((record) => record.branchId === branch.id).reduce((sum, record) => sum + costOf(record), 0) })); return <><div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><StatCard icon={Activity} label="Today" value={fmt(todayWaste.reduce((sum, record) => sum + costOf(record), 0))} tone="amber" /><StatCard icon={Activity} label="Last 7 days" value={fmt(weekWaste.reduce((sum, record) => sum + costOf(record), 0))} tone="rose" /><StatCard icon={BarChart3} label="This month" value={fmt(monthWaste.reduce((sum, record) => sum + costOf(record), 0))} tone="brand" /><StatCard icon={AlertTriangle} label="Most wasted item" value={mostWasted ? `${mostWasted[0]} · ${mostWasted[1]}` : '—'} tone="sky" /></div><div className="mb-4 grid gap-4 xl:grid-cols-3"><section className="card overflow-hidden xl:col-span-2"><div className="border-b border-slate-100 p-4"><h2 className="font-semibold">Food wastage log</h2><p className="text-xs text-slate-500">Cost is estimated from the most recent purchase unit cost when available.</p></div>{filteredWaste.length ? <div className="overflow-x-auto"><table className="w-full min-w-[820px]"><thead><tr>{['Date', 'Item', 'Quantity', 'Reason', 'Est. cost', 'Branch', 'Recorded by'].map((head) => <th className="th" key={head}>{head}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{filteredWaste.map((record) => <tr key={record.id}><td className="td">{record.date}</td><td className="td font-semibold">{record.itemName}</td><td className="td">{record.quantity} {record.unit}</td><td className="td">{record.reason}</td><td className="td">{fmt(costOf(record))}{stockCost(scopedInventory.find((item) => item.id === record.inventoryId) || {}) === null && <span className="block text-xs text-amber-700">Estimated cost unavailable</span>}</td><td className="td">{branchName(record.branchId)}</td><td className="td">{record.user}</td></tr>)}</tbody></table></div> : <EmptyState title="No wastage recorded" text="Confirmed food wastage will update inventory and appear in reports." />}</section><section className="card p-4"><h2 className="mb-3 font-semibold">Branch wastage comparison</h2>{branchTotals.map(({ branch, value }) => <div key={branch.id} className="mb-3"><div className="flex justify-between gap-2 text-sm"><span>{branch.name}</span><strong>{fmt(value)}</strong></div><div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.max(0, ...branchTotals.map((row) => row.value)) ? value / Math.max(...branchTotals.map((row) => row.value)) * 100 : 0}%` }} /></div></div>)}</section></div></>; })()}
    </>}
    {tab === 'valuation' && <>
      {(() => { const known = branchInventory.filter((item) => stockCost(item) !== null); const valueByCategory = branchInventory.reduce((map, item) => { map[item.category] = (map[item.category] || 0) + (stockCost(item) || 0) * item.quantity; return map; }, {}); const ranked = [...branchInventory].sort((a, b) => (stockCost(b) || 0) * b.quantity - (stockCost(a) || 0) * a.quantity); const branchValues = scopeBranches.map((branch) => ({ branch, value: scopedInventory.filter((item) => item.branchId === branch.id).reduce((sum, item) => sum + (stockCost(item) || 0) * item.quantity, 0) })); return <><div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><StatCard icon={Wallet} label="Estimated inventory value" value={fmt(totalValue)} tone="brand" /><StatCard icon={ClipboardList} label="Items with cost data" value={`${known.length}/${branchInventory.length}`} tone="emerald" /><StatCard icon={BarChart3} label="Highest value item" value={ranked[0]?.name || '—'} tone="sky" /><StatCard icon={AlertTriangle} label="Cost incomplete" value={branchInventory.length - known.length} tone="amber" /></div><div className="grid gap-4 xl:grid-cols-3"><section className="card overflow-hidden xl:col-span-2"><div className="border-b border-slate-100 p-4"><h2 className="font-semibold">Item valuation</h2><p className="text-xs text-slate-500">Estimated using latest recorded purchase cost × available quantity.</p></div><div className="overflow-x-auto"><table className="w-full min-w-[720px]"><thead><tr>{['Item', 'Category', 'Quantity', 'Unit cost', 'Stock value', 'Branch'].map((head) => <th className="th" key={head}>{head}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{ranked.map((item) => <tr key={item.id}><td className="td font-semibold">{item.name}</td><td className="td">{item.category}</td><td className="td">{item.quantity} {item.unit}</td><td className="td">{stockCost(item) === null ? 'Incomplete' : fmt(stockCost(item))}</td><td className="td">{stockCost(item) === null ? 'Estimated value unavailable' : fmt(stockCost(item) * item.quantity)}</td><td className="td">{branchName(item.branchId)}</td></tr>)}</tbody></table></div></section><div className="space-y-4"><section className="card p-4"><h2 className="mb-3 font-semibold">Category valuation</h2>{Object.entries(valueByCategory).map(([category, value]) => <div key={category} className="mb-3"><div className="flex justify-between text-sm"><span>{category}</span><strong>{fmt(value)}</strong></div><div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-600" style={{ width: `${totalValue ? Math.max(2, value / totalValue * 100) : 0}%` }} /></div></div>)}{Object.keys(valueByCategory).length === 0 && <p className="text-sm text-slate-500">No inventory available.</p>}</section><section className="card p-4"><h2 className="mb-3 font-semibold">Branch valuation</h2>{branchValues.map(({ branch, value }) => <div key={branch.id} className="mb-3"><div className="flex justify-between gap-2 text-sm"><span>{branch.name}</span><strong>{fmt(value)}</strong></div><div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${Math.max(0, ...branchValues.map((row) => row.value)) ? value / Math.max(...branchValues.map((row) => row.value)) * 100 : 0}%` }} /></div></div>)}</section></div></div></>; })()}
    </>}
    {tab === 'payments' && <>
      <div className="mb-4 grid gap-3 sm:grid-cols-3"><StatCard icon={Wallet} label="Outstanding supplier balance" value={fmt(outstanding)} tone="amber" /><StatCard icon={ClipboardList} label="Payments recorded" value={payments.length} tone="brand" /><StatCard icon={Truck} label="Verified payments" value={fmt(payments.filter((payment) => payment.verified).reduce((sum, payment) => sum + Number(payment.amount), 0))} tone="emerald" /></div>
      <div className="card mb-4"><div className="border-b border-slate-100 p-4"><h2 className="font-semibold">Purchase balances</h2><p className="text-xs text-slate-500">Amount paid, outstanding balance and status are calculated from purchase orders and recorded payments.</p></div>{paymentRows.length ? <div className="overflow-x-auto"><table className="w-full min-w-[900px]"><thead><tr>{['Supplier', 'Purchase order', 'Invoice', 'Total', 'Paid', 'Outstanding', 'Branch', 'Status'].map((head) => <th className="th" key={head}>{head}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{paymentRows.filter(({ purchase }) => branchFilter === 'All' || purchase.branchId === branchFilter).map(({ purchase, total, paid, balance, status }) => <tr key={purchase.id}><td className="td">{purchase.supplierName}</td><td className="td font-medium">{purchase.id}</td><td className="td">{payments.find((payment) => payment.purchaseId === purchase.id)?.invoiceNumber || '—'}</td><td className="td">{fmt(total)}</td><td className="td">{fmt(paid)}</td><td className="td font-semibold">{fmt(balance)}</td><td className="td">{branchName(purchase.branchId)}</td><td className="td"><StatusBadge status={status} /></td></tr>)}</tbody></table></div> : <EmptyState title="No supplier balances" text="Balances appear after purchase orders are created." />}</div>
      <div className="card"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4"><div><h2 className="font-semibold">Supplier payment history</h2><p className="text-xs text-slate-500">Payment records are browser-local and do not create transactions in Payment Management.</p></div>{canPay && <button className="btn-primary" onClick={() => setForm({ type: 'payment', purchaseId: orders.find((item) => item.status !== 'Cancelled')?.id || '', invoiceNumber: '', amount: '', date: today(), method: 'UPI' })}><Plus size={15} /> Record payment</button>}</div><div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-3">{branchSelect}<Field label="From date"><input className="input" type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /></Field><Field label="To date"><input className="input" type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /></Field></div>{filteredPayments.length ? <div className="overflow-x-auto"><table className="w-full min-w-[900px]"><thead><tr>{['Date', 'Supplier', 'Purchase order', 'Invoice', 'Amount', 'Method', 'Branch', 'Verification'].map((head) => <th className="th" key={head}>{head}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{filteredPayments.map((payment) => <tr key={payment.id}><td className="td">{payment.date}</td><td className="td">{payment.supplierName}</td><td className="td font-medium">{payment.purchaseId}</td><td className="td">{payment.invoiceNumber || '—'}</td><td className="td font-semibold">{fmt(payment.amount)}</td><td className="td">{payment.method}</td><td className="td">{branchName(payment.branchId)}</td><td className="td">{payment.verified ? <StatusBadge status="Approved" /> : canPay ? <button className="btn-ghost px-2 py-1 text-xs" onClick={() => setStored((current) => ({ ...current, payments: current.payments.map((entry) => entry.id === payment.id ? { ...entry, verified: true, verifiedBy: user.name } : entry) }))}>Verify</button> : <StatusBadge status="Pending" />}</td></tr>)}</tbody></table></div> : <EmptyState title="No supplier payments" text="Record a payment against an existing purchase order." />}</div>
    </>}
    {tab === 'transfers' && <div className="card"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4"><div><h2 className="font-semibold">Branch stock transfers</h2><p className="text-xs text-slate-500">Transfers adjust the existing item quantities at source and destination.</p></div><button className="btn-primary" onClick={() => { const first = scopeBranches[0]; const next = scopeBranches.find((branch) => branch.id !== first?.id); const item = scopedInventory.find((stock) => stock.branchId === first?.id); setForm({ type: 'transfer', sourceBranchId: first?.id || '', destinationBranchId: next?.id || '', inventoryId: item?.id || '', quantity: '1' }); }}><Plus size={15} /> New transfer</button></div>{stored.transfers.filter((record) => ids.includes(record.sourceBranchId)).length ? <div className="overflow-x-auto"><table className="w-full min-w-[720px]"><thead><tr>{['Date', 'Item', 'Quantity', 'From', 'To', 'Recorded by'].map((head) => <th className="th" key={head}>{head}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{stored.transfers.filter((record) => ids.includes(record.sourceBranchId)).map((record) => <tr key={record.id}><td className="td">{record.date}</td><td className="td font-semibold">{record.itemName}</td><td className="td">{record.quantity} {record.unit}</td><td className="td">{branchName(record.sourceBranchId)}</td><td className="td">{branchName(record.destinationBranchId)}</td><td className="td">{record.user}</td></tr>)}</tbody></table></div> : <EmptyState title="No stock transfers" text="Branch transfers are listed here after confirmation." />}</div>}
    {tab === 'expiry' && <div className="card"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4"><div><h2 className="font-semibold">Expiry tracking</h2><p className="text-xs text-slate-500">Expiry lots are browser-local; confirmed write-offs reduce inventory and enter wastage history.</p></div><button className="btn-primary" onClick={() => setForm({ type: 'expiry', inventoryId: branchInventory[0]?.id || '', quantity: '1', expiryDate: today() })}><Plus size={15} /> Add expiry lot</button></div>{stored.expiryLots.filter((lot) => ids.includes(lot.branchId)).length ? <div className="overflow-x-auto"><table className="w-full min-w-[700px]"><thead><tr>{['Item', 'Quantity', 'Expiry date', 'Branch', 'Status', 'Action'].map((head) => <th className="th" key={head}>{head}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{stored.expiryLots.filter((lot) => ids.includes(lot.branchId)).map((lot) => <tr key={lot.id}><td className="td font-semibold">{lot.itemName}</td><td className="td">{lot.quantity}</td><td className="td">{lot.expiryDate}</td><td className="td">{branchName(lot.branchId)}</td><td className="td"><StatusBadge status={lot.expiryDate < today() ? 'Overdue' : 'Active'} /></td><td className="td"><button className="btn-ghost px-2 py-1 text-xs text-red-700" onClick={() => markExpiryWasted(lot)}>Confirm wasted</button></td></tr>)}</tbody></table></div> : <EmptyState title="No expiry lots tracked" text="Add inventory expiry dates to monitor upcoming and expired stock." />}</div>}
    {tab === 'history' && <div className="card"><div className="border-b border-slate-100 p-4"><h2 className="font-semibold">Stock movement history</h2><p className="text-xs text-slate-500">Shows browser-recorded adjustments, wastage and transfers alongside saved purchase orders.</p></div>{[...stored.adjustments.map((record) => ({ ...record, kind: 'Adjustment' })), ...stored.wastage.map((record) => ({ ...record, kind: 'Wastage' })), ...stored.transfers.map((record) => ({ ...record, kind: 'Transfer', branchId: record.sourceBranchId })), ...orders.map((order) => ({ id: order.id, date: order.orderDate, itemName: order.lines.map((line) => line.itemName).join(', '), quantity: order.lines.reduce((sum, line) => sum + Number(line.quantity), 0), unit: '', branchId: order.branchId, reason: order.status, kind: 'Purchase' }))].filter((record) => branchFilter === 'All' || record.branchId === branchFilter).sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).length ? <div className="overflow-x-auto"><table className="w-full min-w-[800px]"><thead><tr>{['Date', 'Type', 'Item', 'Quantity', 'Reason / Reference', 'Branch', 'User'].map((head) => <th className="th" key={head}>{head}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{[...stored.adjustments.map((record) => ({ ...record, kind: 'Adjustment' })), ...stored.wastage.map((record) => ({ ...record, kind: 'Wastage' })), ...stored.transfers.map((record) => ({ ...record, kind: 'Transfer', branchId: record.sourceBranchId })), ...orders.map((order) => ({ id: order.id, date: order.orderDate, itemName: order.lines.map((line) => line.itemName).join(', '), quantity: order.lines.reduce((sum, line) => sum + Number(line.quantity), 0), unit: '', branchId: order.branchId, reason: order.status, kind: 'Purchase' }))].filter((record) => branchFilter === 'All' || record.branchId === branchFilter).sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).map((record) => <tr key={record.id}><td className="td">{record.date || '—'}</td><td className="td"><StatusBadge status={record.kind} /></td><td className="td font-semibold">{record.itemName}</td><td className="td">{record.quantity} {record.unit}</td><td className="td">{record.reason || record.id}</td><td className="td">{branchName(record.branchId)}</td><td className="td">{record.user || '—'}</td></tr>)}</tbody></table></div> : <EmptyState title="No stock history" text="Inventory movements will be listed as records are created." />}</div>}

    {printReport}
    <Modal open={!!form} onClose={() => !busy && setForm(null)} size="lg" title={form?.type === 'supplier' ? (form.id ? 'Edit supplier profile' : 'Add supplier') : form?.type === 'purchase' ? 'Create purchase order' : form?.type === 'payment' ? 'Record supplier payment' : form?.type === 'expiry' ? 'Add expiry lot' : form?.type === 'transfer' ? 'Transfer stock between branches' : form?.type === 'adjustment' ? 'Adjust stock' : 'Record food wastage'} subtitle="Branch selection is restricted to your authorized outlets"
      footer={<><button className="btn-ghost" disabled={busy} onClick={() => setForm(null)}>Cancel</button><button className="btn-primary" disabled={busy} onClick={() => form.type === 'supplier' ? saveSupplier() : form.type === 'purchase' ? setPendingAction({ title: 'Confirm purchase order?', message: `Create this order for ${fmt(form.lines.reduce((sum, line) => sum + Number(line.quantity || 0) * Number(line.unitCost || 0), 0))}?`, action: savePurchase }) : form.type === 'payment' ? setPendingAction({ title: 'Confirm supplier payment?', message: `Record ${fmt(form.amount)} against purchase order ${form.purchaseId}?`, action: savePayment }) : form.type === 'expiry' ? saveExpiry() : form.type === 'transfer' ? setPendingAction({ title: 'Confirm stock transfer?', message: 'This will reduce stock at the source branch and increase it at the destination branch.', action: saveTransfer }) : setPendingAction({ title: form.type === 'adjustment' ? 'Confirm stock adjustment?' : 'Confirm wastage?', message: 'This action will immediately update the existing inventory quantity.', action: () => applyStockChange(form.type) })}>{busy ? 'Saving…' : ['purchase', 'payment', 'transfer', 'adjustment', 'wastage'].includes(form?.type) ? 'Review and confirm' : 'Save'}</button></>}>
      {form && <div className="grid gap-4 sm:grid-cols-2">
        {form.type === 'supplier' && <><Field label="Supplier name"><input className="input" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field><Field label="Supplier ID"><input className="input" value={form.id || 'Generated on save'} disabled /></Field><Field label="Contact person"><input className="input" value={form.contact} onChange={(event) => setForm({ ...form, contact: event.target.value })} /></Field><Field label="Phone"><input className="input" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></Field><Field label="Email"><input className="input" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></Field><Field label="Address"><input className="input" value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></Field><Field label="Branch"><select className="input" disabled={!!form.id} value={form.branchId} onChange={(event) => setForm({ ...form, branchId: event.target.value })}>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field><Field label="Status"><select className="input" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}><option>Active</option><option>Inactive</option></select></Field><Field label="Product categories"><select className="input" multiple value={form.categories} onChange={(event) => setForm({ ...form, categories: [...event.target.selectedOptions].map((option) => option.value) })}>{CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select></Field>{form.id && <div className="rounded-lg border border-slate-100 p-3 sm:col-span-2"><p className="mb-2 text-sm font-semibold">Purchase history</p>{orders.filter((purchase) => purchase.supplier_id === form.id || purchase.supplierId === form.id).map((purchase) => <p key={purchase.id} className="text-xs text-slate-600">{purchase.id} · {purchase.orderDate || '—'} · {purchase.status}</p>)}{!orders.some((purchase) => purchase.supplier_id === form.id || purchase.supplierId === form.id) && <p className="text-xs text-slate-500">No purchase orders for this supplier.</p>}</div>}</>}
        {form.type === 'purchase' && <><Field label="Branch"><select className="input" value={form.branchId} onChange={(event) => { const branchId = event.target.value; setForm({ ...form, branchId, supplierId: scopedSuppliers.find((supplier) => supplier.branchId === branchId)?.id || '', lines: [{ inventoryId: scopedInventory.find((item) => item.branchId === branchId)?.id || '', quantity: '1', unitCost: '0' }] }); }}>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field><Field label="Supplier"><select className="input" value={form.supplierId} onChange={(event) => setForm({ ...form, supplierId: event.target.value })}><option value="">Select supplier</option>{scopedSuppliers.filter((supplier) => supplier.branchId === form.branchId && (stored.supplierProfiles[supplier.id]?.status || supplier.status) === 'Active').map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></Field><Field label="Order date"><input className="input" type="date" value={form.orderDate} onChange={(event) => setForm({ ...form, orderDate: event.target.value })} /></Field><Field label="Expected delivery"><input className="input" type="date" min={form.orderDate} value={form.expectedDeliveryDate} onChange={(event) => setForm({ ...form, expectedDeliveryDate: event.target.value })} /></Field><div className="sm:col-span-2"><div className="mb-2 flex items-center justify-between"><span className="text-sm font-medium">Products</span><button className="btn-ghost px-2 py-1 text-xs" onClick={() => setForm({ ...form, lines: [...form.lines, { inventoryId: '', quantity: '1', unitCost: '0' }] })}><Plus size={13} /> Add product</button></div>{form.lines.map((line, index) => <div key={index} className="mb-2 grid gap-2 sm:grid-cols-[2fr_1fr_1fr_auto]"><select className="input" value={line.inventoryId} onChange={(event) => { const lines = [...form.lines]; lines[index] = { ...line, inventoryId: event.target.value }; setForm({ ...form, lines }); }}><option value="">Select inventory item</option>{scopedInventory.filter((item) => item.branchId === form.branchId).map((item) => <option key={item.id} value={item.id}>{item.name} · {item.unit}</option>)}</select><input aria-label="Order quantity" className="input" type="number" min="0.01" step="0.1" value={line.quantity} onChange={(event) => { const lines = [...form.lines]; lines[index] = { ...line, quantity: event.target.value }; setForm({ ...form, lines }); }} /><input aria-label="Unit price" className="input" type="number" min="0" step="0.01" value={line.unitCost} onChange={(event) => { const lines = [...form.lines]; lines[index] = { ...line, unitCost: event.target.value }; setForm({ ...form, lines }); }} />{form.lines.length > 1 && <button className="btn-ghost px-2" onClick={() => setForm({ ...form, lines: form.lines.filter((_, lineIndex) => lineIndex !== index) })}>Remove</button>}</div>)}</div><div className="rounded-lg bg-slate-50 p-3 text-sm sm:col-span-2">Purchase order total <strong className="float-right">{fmt(form.lines.reduce((sum, line) => sum + Number(line.quantity || 0) * Number(line.unitCost || 0), 0))}</strong></div></>}
        {['adjustment', 'wastage'].includes(form.type) && <><Field label="Inventory item"><select className="input" value={form.inventoryId} onChange={(event) => setForm({ ...form, inventoryId: event.target.value })}>{branchInventory.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.quantity} {item.unit} · {branchName(item.branchId)}</option>)}</select></Field>{form.type === 'adjustment' && <Field label="Direction"><select className="input" value={form.direction} onChange={(event) => setForm({ ...form, direction: event.target.value })}><option>Increase</option><option>Decrease</option></select></Field>}<Field label="Quantity"><input className="input" type="number" min="0.01" step="0.1" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} /></Field><Field label={form.type === 'adjustment' ? 'Adjustment reason' : 'Wastage reason'}><select className="input" value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })}>{(form.type === 'adjustment' ? REASONS : WASTE_REASONS).map((reason) => <option key={reason}>{reason}</option>)}</select></Field><Field label="Date"><input className="input" type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} /></Field><Field label="Notes"><input className="input" value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} /></Field><p className="text-xs text-slate-500 sm:col-span-2">Available stock: {scopedInventory.find((item) => item.id === form.inventoryId)?.quantity || 0} {scopedInventory.find((item) => item.id === form.inventoryId)?.unit || ''}</p></>}
        {form.type === 'payment' && <><Field label="Purchase order"><select className="input" value={form.purchaseId} onChange={(event) => setForm({ ...form, purchaseId: event.target.value })}>{orders.filter((purchase) => purchase.status !== 'Cancelled').map((purchase) => <option key={purchase.id} value={purchase.id}>{purchase.id} · {purchase.supplierName} · {branchName(purchase.branchId)}</option>)}</select></Field><Field label="Invoice number"><input className="input" value={form.invoiceNumber} onChange={(event) => setForm({ ...form, invoiceNumber: event.target.value })} /></Field><Field label="Payment amount (₹)"><input className="input" type="number" min="0.01" step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} /></Field><Field label="Date"><input className="input" type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} /></Field><Field label="Payment method"><select className="input" value={form.method} onChange={(event) => setForm({ ...form, method: event.target.value })}>{PAYMENT_METHODS.map((method) => <option key={method}>{method}</option>)}</select></Field></>}
        {form.type === 'expiry' && <><Field label="Inventory item"><select className="input" value={form.inventoryId} onChange={(event) => setForm({ ...form, inventoryId: event.target.value })}>{branchInventory.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.quantity} {item.unit} · {branchName(item.branchId)}</option>)}</select></Field><Field label="Quantity in lot"><input className="input" type="number" min="0.01" step="0.1" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} /></Field><Field label="Expiry date"><input className="input" type="date" value={form.expiryDate} onChange={(event) => setForm({ ...form, expiryDate: event.target.value })} /></Field></>}
        {form.type === 'transfer' && <><Field label="Source branch"><select className="input" value={form.sourceBranchId} onChange={(event) => { const sourceBranchId = event.target.value; setForm({ ...form, sourceBranchId, inventoryId: scopedInventory.find((item) => item.branchId === sourceBranchId)?.id || '' }); }}>{scopeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field><Field label="Destination branch"><select className="input" value={form.destinationBranchId} onChange={(event) => setForm({ ...form, destinationBranchId: event.target.value })}>{scopeBranches.filter((branch) => branch.id !== form.sourceBranchId).map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field><Field label="Item"><select className="input" value={form.inventoryId} onChange={(event) => setForm({ ...form, inventoryId: event.target.value })}>{scopedInventory.filter((item) => item.branchId === form.sourceBranchId).map((item) => <option key={item.id} value={item.id}>{item.name} · {item.quantity} {item.unit}</option>)}</select></Field><Field label="Quantity"><input className="input" type="number" min="0.01" step="0.1" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} /></Field></>}
      </div>}
    </Modal>
    <ConfirmDialog open={!!pendingAction} title={pendingAction?.title} message={pendingAction?.message} confirmText="Confirm" onCancel={() => setPendingAction(null)} onConfirm={() => pendingAction?.action?.()} />
  </>;
}

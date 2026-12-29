import MonthlyBranchBudgets from '../components/MonthlyBranchBudgets';
import FranchiseManagerProfiles from '../components/FranchiseManagerProfiles';
import { ReportDataMode, useReportDataMode } from '../components/ReportDataMode';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts';
import {
  AlertTriangle, BarChart3, CalendarDays, CheckCircle2, ClipboardCheck,
  Download, Eye, FileText, Pencil, Plus, Search, Target, Trash2, TrendingDown,
  TrendingUp, Upload
} from 'lucide-react';
import { api } from '../api';
import OrderClassificationNotice from '../components/orders/OrderClassificationNotice';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { useScope } from '../hooks';
import { calculateOrderCogs, isInventoryPurchaseExpense, orderNetRevenue } from '../data/financialCalculations';
import { readBranchManagement, writeBranchManagement } from '../data/branchManagement';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Modal from '../components/ui/Modal';
import StatCard from '../components/ui/StatCard';
import StatusBadge from '../components/ui/StatusBadge';
import { EmptyState, Field, PageHeader } from '../components/ui/misc';
import { PrintButton, PrintReport } from '../components/ui/PrintReport';

const TABS = [
  ['performance', 'Performance Comparison', 'branch-performance', BarChart3],
  ['targets', 'Branch Targets', 'branch-targets', Target],
  ['audits', 'Branch Audits', 'branch-audits', ClipboardCheck],
  ['agreements', 'Franchise Agreements', 'branch-agreements', FileText]
];
const AUDIT_CATEGORIES = ['Inventory', 'Staff', 'Cleanliness', 'Food Quality', 'Safety', 'Operations'];
const AUDIT_RESULTS = ['Pending', 'Passed', 'Needs Improvement', 'Failed'];
const ACTION_STATUSES = ['Open', 'In Progress', 'Completed'];
const AGREEMENT_STATUSES = ['Draft', 'Active', 'Terminated'];
const localDate = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};
const today = () => localDate();
const dateOf = (value) => String(value || '').slice(0, 10);
const amount = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
const money = (value) => `₹${amount(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const normalized = (value) => String(value || '').trim().toLowerCase();
const expenseDate = (item) => dateOf(item.spentOn || item.spent_on || item.date);
const makeId = (prefix) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const fmtDate = (value) => value ? new Date(`${dateOf(value)}T00:00:00`).toLocaleDateString('en-IN') : '—';

function getPeriodRange(period, referenceDate) {
  const end = new Date(`${referenceDate}T00:00:00`);
  const start = new Date(end);
  if (period === 'weekly') {
    const weekday = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() - weekday);
  } else if (period === 'monthly') {
    start.setDate(1);
  } else if (period === 'yearly') {
    start.setMonth(0, 1);
  }
  return { start: localDate(start), end: referenceDate };
}

function isInRange(value, from, to) {
  const date = dateOf(value);
  return date >= from && date <= to;
}

function percent(actual, target) {
  return target > 0 ? Math.min(100, Math.round((actual / target) * 100)) : null;
}

function completion(target, actual) {
  if (actual.sales === null) return null;
  const checks = [
    target.salesTarget > 0 ? actual.sales / target.salesTarget : null,
    target.revenueTarget > 0 ? actual.revenue / target.revenueTarget : null,
    target.ordersTarget > 0 ? actual.orders / target.ordersTarget : null
  ].filter((value) => value !== null);
  return checks.length ? Math.round(checks.reduce((sum, value) => sum + value, 0) / checks.length * 100) : 0;
}

function statusForTarget(target, actual) {
  const configured = [
    target.salesTarget > 0 ? actual.sales >= target.salesTarget : null,
    target.revenueTarget > 0 ? actual.revenue >= target.revenueTarget : null,
    target.ordersTarget > 0 ? actual.orders >= target.ordersTarget : null
  ].filter((value) => value !== null);
  return configured.length && configured.every(Boolean) ? 'Completed' : 'Pending';
}

function agreementStatus(agreement) {
  if (agreement.status !== 'Active') return agreement.status;
  const daysUntilExpiry = Math.ceil((new Date(`${agreement.expiryDate}T00:00:00`) - new Date(`${today()}T00:00:00`)) / 86400000);
  if (daysUntilExpiry < 0) return 'Expired';
  if (daysUntilExpiry <= 90) return 'Expiring';
  return 'Active';
}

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

function ProgressBar({ value }) {
  return <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${value >= 100 ? 'bg-emerald-500' : 'bg-brand-600'}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div>;
}

export default function BranchManagement() {
  const { roleKey, user, role } = useAuth();
  const { branches, orders, inventory, hasLiveData } = useData();
  const { scopeBranches, ids } = useScope();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [records, setRecords] = useState(readBranchManagement);
  const requestedTab = searchParams.get('tab');
  const allowedTabs = TABS.filter(([, , key]) => role.nav.includes(key));
  const activeTab = allowedTabs.some(([key]) => key === requestedTab)
    ? requestedTab
    : allowedTabs[0]?.[0] || 'performance';
  const [expenses, setExpenses] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [expenseError, setExpenseError] = useState('');
  const [costError, setCostError] = useState('');
  const [loading, setLoading] = useState(true);
  const [branchFilter, setBranchFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [period, setPeriod] = useState('monthly');
  const [referenceDate, setReferenceDate] = useState(today);
  const [auditCategoryFilter, setAuditCategoryFilter] = useState('All');
  const [auditResultFilter, setAuditResultFilter] = useState('All');
  const [agreementStatusFilter, setAgreementStatusFilter] = useState('All');
  const [targetForm, setTargetForm] = useState(null);
  const [auditForm, setAuditForm] = useState(null);
  const [agreementForm, setAgreementForm] = useState(null);
  const [detail, setDetail] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);

  const canManageTargets = ['super_admin', 'franchise_owner'].includes(roleKey);
  const canManageAgreements = ['super_admin', 'franchise_owner'].includes(roleKey);
  const canManageAudits = ['super_admin', 'franchise_owner', 'branch_manager'].includes(roleKey);

  const loadFinancialInputs = useCallback(async () => {
    setLoading(true);
    const [expenseResult, recipeResult, purchaseResult] = await Promise.allSettled([
      api('/expenses'), api('/recipes'), api('/purchases')
    ]);
    if (expenseResult.status === 'fulfilled') {
      setExpenses(expenseResult.value);
      setExpenseError('');
    } else {
      setExpenses([]);
      setExpenseError(expenseResult.reason?.message || 'Expense data could not be loaded.');
    }
    if (recipeResult.status === 'fulfilled') setRecipes(recipeResult.value);
    if (purchaseResult.status === 'fulfilled') setPurchases(purchaseResult.value);
    const costErrors = [recipeResult, purchaseResult]
      .filter((result) => result.status === 'rejected')
      .map((result) => result.reason?.message || 'Inventory cost data could not be loaded.');
    setCostError(costErrors.join(' '));
    setLoading(false);
  }, []);

  useEffect(() => { loadFinancialInputs(); }, [loadFinancialInputs, roleKey]);
  useEffect(() => {
    if (activeTab !== requestedTab) setSearchParams({ tab: activeTab }, { replace: true });
  }, [activeTab, requestedTab, setSearchParams]);

  const scopedBranches = useMemo(
    () => hasLiveData ? scopeBranches.filter((branch) => ids.includes(branch.id)) : [],
    [hasLiveData, scopeBranches, ids]
  );
  const scopedIds = useMemo(() => scopedBranches.map((branch) => branch.id), [scopedBranches]);
  const branchName = useCallback(
    (branchId) => scopedBranches.find((branch) => branch.id === branchId)?.name || 'Unknown branch',
    [scopedBranches]
  );
  const orderSourceUnverified = hasLiveData && orders.some((order) => typeof order.isSample !== 'boolean');
  const actualOrders = useMemo(() => hasLiveData
    ? orders.filter((order) => scopedIds.includes(order.branchId) && order.isSample !== true)
    : [], [hasLiveData, orders, scopedIds]);
  const actualExpenses = useMemo(() => hasLiveData && !expenseError
    ? expenses.filter((item) => scopedIds.includes(item.branchId))
    : [], [hasLiveData, expenseError, expenses, scopedIds]);
  const reportSource = useReportDataMode(orders, scopedIds, expenses);
  const performanceOrders = useMemo(() => reportSource.mode === 'demo'
    ? orders.filter(o => scopedIds.includes(o.branchId) && o.isSample === true) : actualOrders,
    [reportSource.mode, orders, scopedIds, actualOrders]);
  const performanceExpenses = useMemo(() => hasLiveData && !expenseError
    ? expenses.filter(e => scopedIds.includes(e.branchId) && (reportSource.mode === 'demo' ? e.isSample === true : e.isSample !== true)) : [],
    [hasLiveData, expenseError, expenses, scopedIds, reportSource.mode]);
  const orderDataAvailable = hasLiveData;
  const expenseDataAvailable = hasLiveData && !expenseError && !loading;
  const currentRange = getPeriodRange(period, referenceDate);

  const performanceRows = useMemo(() => scopedBranches
    .filter((branch) => branchFilter === 'All' || branch.id === branchFilter)
    .filter((branch) => !query.trim() || `${branch.name} ${branch.city} ${branch.manager}`.toLowerCase().includes(query.trim().toLowerCase()))
    .map((branch) => {
      const branchOrders = performanceOrders.filter((order) =>
        order.branchId === branch.id && order.status !== 'Cancelled' && isInRange(order.date, currentRange.start, currentRange.end)
      );
      const completedOrders = branchOrders.filter((order) => order.status === 'Completed');
      const branchExpenses = performanceExpenses.filter((item) =>
        item.branchId === branch.id && isInRange(expenseDate(item), currentRange.start, currentRange.end)
      );
      const cogs = completedOrders.map((order) => calculateOrderCogs(order, recipes, purchases, inventory));
      const revenue = orderDataAvailable
        ? completedOrders.reduce((sum, order) => sum + orderNetRevenue(order), 0)
        : null;
      const sales = orderDataAvailable
        ? completedOrders.reduce((sum, order) => sum + amount(order.total), 0)
        : null;
      const expenseTotal = expenseDataAvailable
        ? branchExpenses.reduce((sum, item) => sum + amount(item.amount), 0)
        : null;
      const cogsTotal = cogs.reduce((sum, item) => sum + item.cost, 0);
      const profit = revenue === null || expenseTotal === null
        ? null
        : revenue - branchExpenses.filter(e => !isInventoryPurchaseExpense(e)).reduce((sum, e) => sum + amount(e.amount), 0) - cogsTotal;
      return {
        id: branch.id,
        name: branch.name,
        city: branch.city,
        manager: branch.manager,
        sales,
        revenue,
        expenses: expenseTotal,
        cogs: cogsTotal,
        profit,
        missingCosts: cogs.reduce((sum, item) => sum + item.missing, 0),
        completedOrders: completedOrders.length,
        orders: orderDataAvailable ? branchOrders.length : null,
        customers: orderDataAvailable ? new Set(branchOrders.map((order) => order.customer).filter(Boolean)).size : null
      };
    }), [scopedBranches, branchFilter, query, performanceOrders, performanceExpenses, currentRange.start, currentRange.end, recipes, purchases, inventory, orderDataAvailable, expenseDataAvailable]);

  const performanceTotals = performanceRows.reduce((total, row) => ({
    sales: total.sales + (row.sales || 0),
    revenue: total.revenue + (row.revenue || 0),
    expenses: total.expenses + (row.expenses || 0),
    profit: total.profit + (row.profit || 0),
    orders: total.orders + (row.orders || 0),
    customers: total.customers + (row.customers || 0)
  }), { sales: 0, revenue: 0, expenses: 0, profit: 0, orders: 0, customers: 0 });
  const rankedBranches = performanceRows.filter((row) => row.revenue !== null && row.completedOrders > 0)
    .slice().sort((a, b) => b.revenue - a.revenue);
  const bestBranch = rankedBranches[0];
  const lowestBranch = rankedBranches.length > 1 ? rankedBranches[rankedBranches.length - 1] : null;
  const chartRows = performanceRows.filter((row) => row.revenue !== null && row.completedOrders > 0)
    .map((row) => ({ ...row, profit: row.profit ?? 0, expenses: row.expenses ?? 0 }));

  const targetRange = getPeriodRange(period, referenceDate);
  const targetRows = useMemo(() => (records.targets || [])
    .filter((target) =>
      scopedIds.includes(target.branchId) &&
      target.period === period &&
      target.periodStart === targetRange.start &&
      (branchFilter === 'All' || target.branchId === branchFilter) &&
      (!query.trim() || branchName(target.branchId).toLowerCase().includes(query.trim().toLowerCase()))
    )
    .map((target) => {
      const branchOrders = actualOrders.filter((order) =>
        order.branchId === target.branchId &&
        order.status === 'Completed' &&
        isInRange(order.date, targetRange.start, targetRange.end)
      );
      const actual = orderDataAvailable ? {
        sales: branchOrders.reduce((sum, order) => sum + amount(order.subtotal), 0),
        revenue: branchOrders.reduce((sum, order) => sum + amount(order.total), 0),
        orders: branchOrders.length
      } : { sales: null, revenue: null, orders: null };
      return {
        ...target,
        actual,
        completion: completion(target, actual),
        status: actual.sales === null ? 'Unavailable' : statusForTarget(target, actual)
      };
    }), [records.targets, scopedIds, period, targetRange.start, targetRange.end, branchFilter, query, branchName, actualOrders, orderDataAvailable]);

  const auditRows = useMemo(() => (records.audits || [])
    .filter((audit) =>
      scopedIds.includes(audit.branchId) &&
      (branchFilter === 'All' || audit.branchId === branchFilter) &&
      (auditCategoryFilter === 'All' || audit.category === auditCategoryFilter) &&
      (auditResultFilter === 'All' || audit.result === auditResultFilter) &&
      withinAuditSearch(audit, branchName, query)
    )
    .sort((a, b) => String(b.scheduledDate).localeCompare(String(a.scheduledDate))),
  [records.audits, scopedIds, branchFilter, auditCategoryFilter, auditResultFilter, branchName, query]);

  const agreementRows = useMemo(() => (records.agreements || [])
    .filter((agreement) =>
      scopedIds.includes(agreement.branchId) &&
      (branchFilter === 'All' || agreement.branchId === branchFilter) &&
      (agreementStatusFilter === 'All' || agreementStatus(agreement) === agreementStatusFilter) &&
      (!query.trim() || `${agreement.id} ${branchName(agreement.branchId)} ${agreement.terms}`.toLowerCase().includes(query.trim().toLowerCase()))
    )
    .sort((a, b) => String(a.expiryDate).localeCompare(String(b.expiryDate))),
  [records.agreements, scopedIds, branchFilter, agreementStatusFilter, query, branchName]);
  const reminders = agreementRows.filter((agreement) => {
    const nextDate = agreement.renewalDate || agreement.expiryDate;
    const days = Math.ceil((new Date(`${nextDate}T00:00:00`) - new Date(`${today()}T00:00:00`)) / 86400000);
    return agreement.status === 'Active' && days >= 0 && days <= 90;
  });

  const updateRecords = (next) => {
    const clean = { ...next, storageError: '' };
    try {
      writeBranchManagement(clean);
      setRecords(clean);
      return true;
    } catch (error) {
      toast.error(error.message || 'Could not save branch-management records.');
      return false;
    }
  };

  const openTargetForm = (target = null) => setTargetForm(target ? { ...target } : {
    id: '',
    branchId: branchFilter !== 'All' ? branchFilter : scopedBranches[0]?.id || '',
    period,
    periodStart: targetRange.start,
    referenceDate,
    salesTarget: '',
    revenueTarget: '',
    ordersTarget: ''
  });

  const saveTarget = () => {
    if (!targetForm?.branchId || !targetForm.period || !targetForm.referenceDate ||
      [targetForm.salesTarget, targetForm.revenueTarget, targetForm.ordersTarget].every((value) => amount(value) <= 0)) {
      toast.error('Set a branch, target period, reference date, and at least one positive target.');
      return;
    }
    const periodStart = getPeriodRange(targetForm.period, targetForm.referenceDate).start;
    const samePeriod = (records.targets || []).find((target) =>
      target.id !== targetForm.id &&
      target.branchId === targetForm.branchId &&
      target.period === targetForm.period &&
      target.periodStart === periodStart
    );
    if (samePeriod) {
      toast.error('A target already exists for this branch and period. Edit that target instead.');
      return;
    }
    const saved = {
      ...targetForm,
      id: targetForm.id || makeId('target'),
      periodStart,
      salesTarget: amount(targetForm.salesTarget),
      revenueTarget: amount(targetForm.revenueTarget),
      ordersTarget: amount(targetForm.ordersTarget),
      updatedAt: new Date().toISOString(),
      updatedBy: user.name
    };
    const existing = (records.targets || []).find((target) => target.id === saved.id);
    const targetHistory = existing
      ? [{ ...existing, archivedAt: new Date().toISOString(), changedBy: user.name }, ...(records.targetHistory || [])]
      : records.targetHistory || [];
    if (updateRecords({
      ...records,
      targets: existing
        ? records.targets.map((target) => target.id === saved.id ? saved : target)
        : [saved, ...(records.targets || [])],
      targetHistory
    })) {
      setTargetForm(null);
      toast.success(existing ? 'Branch target updated.' : 'Branch target saved.');
    }
  };

  const saveAudit = () => {
    const actions = (auditForm?.actions || []).filter((action) => action.title.trim());
    if (!auditForm?.branchId || !auditForm.category || !auditForm.scheduledDate || !auditForm.auditor.trim()) {
      toast.error('Select a branch and category, then enter the date and auditor.');
      return;
    }
    if (actions.some((action) => !action.assignedTo.trim() || !action.dueDate)) {
      toast.error('Each corrective action needs an assignee and due date.');
      return;
    }
    const saved = {
      ...auditForm,
      id: auditForm.id || makeId('audit'),
      actions,
      remarks: auditForm.remarks.trim(),
      updatedAt: new Date().toISOString(),
      updatedBy: user.name
    };
    const existing = (records.audits || []).find((audit) => audit.id === saved.id);
    const auditHistory = existing
      ? [{ ...existing, archivedAt: new Date().toISOString(), changedBy: user.name }, ...(records.auditHistory || [])]
      : records.auditHistory || [];
    if (updateRecords({
      ...records,
      audits: existing
        ? records.audits.map((audit) => audit.id === saved.id ? saved : audit)
        : [saved, ...(records.audits || [])],
      auditHistory
    })) {
      setAuditForm(null);
      toast.success(existing ? 'Audit record updated.' : 'Branch audit scheduled.');
    }
  };

  const saveAgreement = () => {
    if (!agreementForm?.branchId || !agreementForm.startDate || !agreementForm.expiryDate || !agreementForm.terms.trim()) {
      toast.error('Select a branch, start date, expiry date, and enter agreement terms.');
      return;
    }
    if (agreementForm.expiryDate < agreementForm.startDate) {
      toast.error('Expiry date must be on or after the agreement start date.');
      return;
    }
    const existing = (records.agreements || []).find((agreement) => agreement.id === agreementForm.id);
    const saved = {
      ...agreementForm,
      id: agreementForm.id || makeId('agreement'),
      terms: agreementForm.terms.trim(),
      updatedAt: new Date().toISOString(),
      updatedBy: user.name,
      status: agreementForm.status || 'Active'
    };
    const historyRecord = existing
      ? {
        ...existing,
        document: existing.document ? { name: existing.document.name, type: existing.document.type } : null,
        archivedAt: new Date().toISOString(),
        changedBy: user.name
      }
      : null;
    if (updateRecords({
      ...records,
      agreements: existing
        ? records.agreements.map((agreement) => agreement.id === saved.id ? saved : agreement)
        : [saved, ...(records.agreements || [])],
      agreementHistory: historyRecord
        ? [historyRecord, ...(records.agreementHistory || [])]
        : records.agreementHistory || []
    })) {
      setAgreementForm(null);
      toast.success(existing ? 'Agreement updated.' : 'Agreement saved.');
    }
  };

  const deleteConfirmed = () => {
    if (confirmAction?.type === 'target') {
      const target = confirmAction.target;
      if (updateRecords({
        ...records,
        targets: records.targets.filter((item) => item.id !== target.id),
        targetHistory: [{ ...target, archivedAt: new Date().toISOString(), changedBy: user.name, deleted: true }, ...(records.targetHistory || [])]
      })) toast.success('Target removed; its history was retained.');
    } else if (confirmAction?.type === 'agreement') {
      const agreement = confirmAction.agreement;
      const archived = {
        ...agreement,
        document: agreement.document ? { name: agreement.document.name, type: agreement.document.type } : null,
        archivedAt: new Date().toISOString(),
        changedBy: user.name,
        deleted: true
      };
      if (updateRecords({
        ...records,
        agreements: records.agreements.filter((item) => item.id !== agreement.id),
        agreementHistory: [archived, ...(records.agreementHistory || [])]
      })) toast.success('Agreement removed; its history was retained.');
    }
    setConfirmAction(null);
  };

  const setPeriodPreset = (nextPeriod) => {
    setPeriod(nextPeriod);
    setReferenceDate(today());
  };

  const actions = activeTab === 'performance'
    ? <><PrintButton targetId="branch-performance-report" /><button className="btn-ghost" onClick={() => downloadCsv('foodops-branch-performance.csv', performanceRows.map((row) => ({
      branch: row.name, sales: row.sales ?? '', revenue: row.revenue ?? '', expenses: row.expenses ?? '', estimatedCOGS: row.cogs, estimatedProfit: row.profit ?? '', orders: row.orders ?? '', uniqueCustomers: row.customers ?? ''
    })))}><Download size={15} /> Export CSV</button></>
    : activeTab === 'targets'
      ? <>{canManageTargets && <button className="btn-primary" onClick={() => openTargetForm()} disabled={!hasLiveData}><Plus size={16} /> Set target</button>}<PrintButton targetId="branch-targets-report" /></>
      : activeTab === 'audits'
        ? <><PrintButton targetId="branch-audits-report" />{canManageAudits && <button className="btn-primary" onClick={() => setAuditForm({
          id: '', branchId: branchFilter !== 'All' ? branchFilter : scopedBranches[0]?.id || '', category: AUDIT_CATEGORIES[0],
          scheduledDate: today(), auditor: user.name, result: 'Pending', remarks: '', actions: []
        })} disabled={!hasLiveData}><Plus size={16} /> Schedule audit</button>}</>
        : <>{canManageAgreements && <button className="btn-primary" onClick={() => setAgreementForm({
          id: '', branchId: branchFilter !== 'All' ? branchFilter : scopedBranches[0]?.id || '', startDate: today(),
          expiryDate: '', renewalDate: '', terms: '', status: 'Active', document: null
        })} disabled={!hasLiveData}><Plus size={16} /> Add agreement</button>}<PrintButton targetId="branch-agreements-report" /></>;

  return (
    <>
      <PageHeader title="Branch Management" subtitle="Compare performance, manage targets, audits and franchise agreements" actions={actions} />
      {!hasLiveData && <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Live branch data is unavailable. Sample branch figures are not used; reconnect the API before creating branch records.</div>}
      {orderSourceUnverified && <p className="mb-3 text-xs text-slate-500">Performance includes older orders without a sample label. Review their labels in Order Management.</p>}
      {records.storageError && <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{records.storageError}</div>}
      {activeTab === 'performance' && <ReportDataMode {...reportSource} />}
      {activeTab === 'performance' && (expenseError || costError) && <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{expenseError ? `Expense totals are unavailable: ${expenseError}` : `Some cost data is unavailable; profit may be incomplete. ${costError}`}</div>}

      <div className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Branch"><select className="input" value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}><option value="All">All authorized branches</option>{scopedBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field>
        {(activeTab === 'performance' || activeTab === 'targets') ? <>
          <Field label="Period"><select className="input" value={period} onChange={(event) => setPeriod(event.target.value)}>{['daily', 'weekly', 'monthly', 'yearly'].map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}</select></Field>
          <Field label="Through date"><input className="input" type="date" value={referenceDate} onChange={(event) => setReferenceDate(event.target.value)} /></Field>
          <div className="flex items-end gap-1">{['daily', 'weekly', 'monthly', 'yearly'].map((value) => <button key={value} type="button" className="btn-ghost px-2 text-xs capitalize" onClick={() => setPeriodPreset(value)}>{value}</button>)}</div>
        </> : <>
          <label className="relative block"><Search className="absolute left-3 top-2.5 text-slate-400" size={16} /><input className="input pl-9" placeholder="Search branch or record" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
          {activeTab === 'audits' ? <>
            <select className="input" value={auditCategoryFilter} onChange={(event) => setAuditCategoryFilter(event.target.value)}><option value="All">All audit categories</option>{AUDIT_CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select>
            <select className="input" value={auditResultFilter} onChange={(event) => setAuditResultFilter(event.target.value)}><option value="All">All results</option>{AUDIT_RESULTS.map((result) => <option key={result}>{result}</option>)}</select>
          </> : <>
            <select className="input" value={agreementStatusFilter} onChange={(event) => setAgreementStatusFilter(event.target.value)}><option value="All">All agreement statuses</option>{['Draft', 'Active', 'Expiring', 'Expired', 'Terminated'].map((status) => <option key={status}>{status}</option>)}</select>
            <div className="flex items-end text-xs text-slate-500">Reminders show renewals or expiry dates within 90 days.</div>
          </>}
        </>}
      </div>

      {activeTab === 'performance' && <>
        <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
          <StatCard icon={TrendingUp} label="Sales" value={orderDataAvailable ? money(performanceTotals.sales) : 'Unavailable'} hint="Completed orders · total incl. tax" tone="emerald" />
          <StatCard icon={BarChart3} label="Revenue" value={orderDataAvailable ? money(performanceTotals.revenue) : 'Unavailable'} hint="Completed order subtotal" tone="brand" />
          <StatCard icon={TrendingDown} label="Expenses" value={expenseDataAvailable ? money(performanceTotals.expenses) : 'Unavailable'} hint="Recorded expense entries" tone="amber" />
          <StatCard icon={Target} label="Estimated profit" value={expenseDataAvailable && orderDataAvailable ? money(performanceTotals.profit) : 'Unavailable'} hint="Revenue less expenses and available COGS" tone="violet" />
          <StatCard icon={CalendarDays} label="Orders" value={orderDataAvailable ? String(performanceTotals.orders) : 'Unavailable'} hint="Non-cancelled orders" tone="sky" />
          <StatCard icon={Eye} label="Customer activity" value={orderDataAvailable ? String(performanceTotals.customers) : 'Unavailable'} hint="Unique customers in selected period" tone="brand" />
        </div>
        {bestBranch && <div className="mb-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4"><p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Highest revenue</p><p className="mt-1 text-lg font-bold text-emerald-950">{bestBranch.name}</p><p className="text-sm text-emerald-800">{money(bestBranch.revenue)} · {bestBranch.orders} non-cancelled orders</p></div>
          {lowestBranch && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="text-xs font-semibold uppercase tracking-wide text-amber-800">Lowest revenue</p><p className="mt-1 text-lg font-bold text-amber-950">{lowestBranch.name}</p><p className="text-sm text-amber-800">{money(lowestBranch.revenue)} · {lowestBranch.orders} non-cancelled orders</p></div>}
        </div>}
        <PrintReport id="branch-performance-report" showOnScreen title="Branch Performance Comparison" subtitle={`${period[0].toUpperCase() + period.slice(1)} · ${fmtDate(currentRange.start)} to ${fmtDate(currentRange.end)}`} branch={branchFilter === 'All' ? 'All authorized branches' : branchName(branchFilter)}>
          <div className="mb-5 grid gap-5 xl:grid-cols-2">
            <section className="card p-5"><h2 className="font-semibold">Revenue, expenses and estimated profit</h2><p className="mb-4 mt-1 text-xs text-slate-500">Revenue is completed-order subtotal. Profit subtracts operating expenses and available recipe-based COGS, excluding inventory purchase receipts.</p>
              {chartRows.length ? <div className="h-72"><ResponsiveContainer width="100%" height="100%" minWidth={0}><BarChart data={chartRows}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis tickFormatter={(value) => `₹${value}`} /><Tooltip formatter={(value) => money(value)} /><Legend /><Bar dataKey="revenue" name="Revenue" fill="#166534" /><Bar dataKey="expenses" name="Expenses" fill="#0284c7" /><Bar dataKey="profit" name="Estimated profit" fill="#7c3aed" /></BarChart></ResponsiveContainer></div> : <EmptyState title="No completed orders" text="Actual branch sales appear after completed, non-sample orders are recorded." />}
            </section>
            <section className="card overflow-hidden"><div className="border-b border-slate-100 p-4"><h2 className="font-semibold">Branch comparison</h2><p className="mt-1 text-xs text-slate-500">Select View to focus on one branch.</p></div>
              <div className="overflow-x-auto"><table className="w-full min-w-[850px]"><thead><tr>{['Branch', 'Sales', 'Revenue', 'Expenses', 'Profit', 'Orders', 'Customers', 'View'].map((label) => <th className="th" key={label}>{label}</th>)}</tr></thead>
                <tbody className="divide-y divide-slate-100">{performanceRows.map((row) => <tr key={row.id}><td className="td font-semibold">{row.name}<span className="block text-xs font-normal text-slate-500">{row.city}</span></td><td className="td">{row.sales === null ? '—' : money(row.sales)}</td><td className="td">{row.revenue === null ? '—' : money(row.revenue)}</td><td className="td">{row.expenses === null ? 'Unavailable' : money(row.expenses)}</td><td className="td font-semibold">{row.profit === null ? 'Unavailable' : money(row.profit)}{row.missingCosts > 0 && <span className="block text-[10px] font-normal text-amber-700">Partial COGS · {row.missingCosts} missing</span>}</td><td className="td">{row.orders ?? '—'}</td><td className="td">{row.customers ?? '—'}</td><td className="td"><button className="btn-ghost px-2 py-1 text-xs" onClick={() => setBranchFilter(row.id)}><Eye size={14} /> View</button></td></tr>)}</tbody>
              </table>{!performanceRows.length && <EmptyState title="No branches in scope" />}</div>
            </section>
          </div>
        </PrintReport>
        <p className="mt-3 text-xs text-slate-500">Revenue/profit use completed orders; order and customer counts include all non-cancelled orders. The selected record source applies to this comparison. Estimated profit is partial if recipe or cost data is missing.</p>
      </>}

      {activeTab === 'targets' && <>
        {period === 'monthly' && <MonthlyBranchBudgets month={referenceDate.slice(0, 7)}
          branches={scopedBranches.filter(b => branchFilter === 'All' || b.id === branchFilter)} canEdit={canManageTargets} />}
        <PrintReport id="branch-targets-report" showOnScreen title="Branch Target Report" subtitle={`${period[0].toUpperCase() + period.slice(1)} · through ${fmtDate(referenceDate)}`} branch={branchFilter === 'All' ? 'All authorized branches' : branchName(branchFilter)}>
          <section className="card overflow-hidden"><div className="overflow-x-auto"><table className="w-full min-w-[1000px]"><thead><tr>{['Branch', 'Sales target / actual', 'Revenue target / actual', 'Order target / actual', 'Completion', 'Status', 'Actions'].map((label) => <th className="th" key={label}>{label}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{targetRows.map((target) => {
              const salesPercent = target.actual.sales === null ? null : percent(target.actual.sales, target.salesTarget);
              const revenuePercent = target.actual.revenue === null ? null : percent(target.actual.revenue, target.revenueTarget);
              const ordersPercent = target.actual.orders === null ? null : percent(target.actual.orders, target.ordersTarget);
              return <tr key={target.id}><td className="td font-semibold">{branchName(target.branchId)}<span className="block text-xs font-normal text-slate-500">{target.period} · from {fmtDate(target.periodStart)}</span></td>
                <td className="td"><p>{money(target.salesTarget)} / {target.actual.sales === null ? '—' : money(target.actual.sales)}</p>{salesPercent !== null && <ProgressBar value={salesPercent} />}</td>
                <td className="td"><p>{money(target.revenueTarget)} / {target.actual.revenue === null ? '—' : money(target.actual.revenue)}</p>{revenuePercent !== null && <ProgressBar value={revenuePercent} />}</td>
                <td className="td"><p>{target.ordersTarget || '—'} / {target.actual.orders ?? '—'}</p>{ordersPercent !== null && <ProgressBar value={ordersPercent} />}</td>
                <td className="td font-semibold">{target.completion === null ? 'Unavailable' : `${target.completion}%`}</td><td className="td"><StatusBadge status={target.status} /></td>
                <td className="td">{canManageTargets && <div className="flex gap-1"><button className="icon-btn" title="Edit target" onClick={() => openTargetForm(target)}><Pencil size={15} /></button><button className="icon-btn text-red-600" title="Remove target" onClick={() => setConfirmAction({ type: 'target', target })}><Trash2 size={15} /></button></div>}</td>
              </tr>;
            })}</tbody></table>
            {!targetRows.length && <EmptyState title="No targets for this period" text={canManageTargets ? 'Set sales, revenue, or order targets for an authorized branch.' : 'Targets set by an owner or administrator will appear here.'} />}
          </div></section>
        </PrintReport>
        {canManageTargets && (records.targetHistory || []).some((history) => scopedIds.includes(history.branchId)) && <section className="card mt-5 overflow-hidden"><div className="border-b border-slate-100 p-4"><h2 className="font-semibold">Target history</h2></div><div className="overflow-x-auto"><table className="w-full min-w-[650px]"><thead><tr>{['Branch', 'Period', 'Previous sales target', 'Previous revenue target', 'Previous order target', 'Changed by', 'Date'].map((label) => <th className="th" key={label}>{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{records.targetHistory.filter((item) => scopedIds.includes(item.branchId)).map((item, index) => <tr key={`${item.id}-${item.archivedAt}-${index}`}><td className="td">{branchName(item.branchId)}</td><td className="td">{item.period} · {fmtDate(item.periodStart)}</td><td className="td">{money(item.salesTarget)}</td><td className="td">{money(item.revenueTarget)}</td><td className="td">{item.ordersTarget || '—'}</td><td className="td">{item.changedBy || '—'}</td><td className="td">{fmtDate(item.archivedAt)}</td></tr>)}</tbody></table></div></section>}
      </>}

      {activeTab === 'audits' && <>
        <PrintReport id="branch-audits-report" showOnScreen title="Branch Audit Report" subtitle={`${auditRows.length} matching audit record(s)`} branch={branchFilter === 'All' ? 'All authorized branches' : branchName(branchFilter)}>
          <section className="card overflow-hidden"><div className="overflow-x-auto"><table className="w-full min-w-[950px]"><thead><tr>{['Date', 'Branch', 'Category', 'Auditor', 'Result', 'Corrective actions', 'Issues / remarks', 'Actions'].map((label) => <th className="th" key={label}>{label}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{auditRows.map((audit) => <tr key={audit.id}><td className="td">{fmtDate(audit.scheduledDate)}</td><td className="td font-semibold">{branchName(audit.branchId)}</td><td className="td">{audit.category}</td><td className="td">{audit.auditor}</td><td className="td"><StatusBadge status={audit.result} /></td><td className="td">{(audit.actions || []).filter((action) => action.status !== 'Completed').length} open · {(audit.actions || []).length} total</td><td className="td max-w-56 truncate" title={audit.remarks}>{audit.remarks || '—'}</td><td className="td"><div className="flex gap-1"><button className="icon-btn" title="View audit" onClick={() => setDetail({ type: 'audit', record: audit })}><Eye size={15} /></button>{canManageAudits && <button className="icon-btn" title="Edit audit" onClick={() => setAuditForm({ ...audit, actions: audit.actions?.length ? audit.actions.map((action) => ({ ...action })) : [] })}><Pencil size={15} /></button>}</div></td></tr>)}</tbody></table>
            {!auditRows.length && <EmptyState title="No branch audits found" text="Schedule an audit to record findings and assign corrective actions." />}
          </div></section>
        </PrintReport>
        {(records.auditHistory || []).some((item) => scopedIds.includes(item.branchId)) && <section className="card mt-5 overflow-hidden"><div className="border-b border-slate-100 p-4"><h2 className="font-semibold">Audit revision history</h2></div><div className="overflow-x-auto"><table className="w-full min-w-[650px]"><thead><tr>{['Date', 'Branch', 'Category', 'Result', 'Changed by', 'Revision saved'].map((label) => <th className="th" key={label}>{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{records.auditHistory.filter((item) => scopedIds.includes(item.branchId)).map((audit, index) => <tr key={`${audit.id}-${audit.archivedAt}-${index}`}><td className="td">{fmtDate(audit.scheduledDate)}</td><td className="td">{branchName(audit.branchId)}</td><td className="td">{audit.category}</td><td className="td">{audit.result}</td><td className="td">{audit.changedBy || '—'}</td><td className="td">{fmtDate(audit.archivedAt)}</td></tr>)}</tbody></table></div></section>}
      </>}

      {activeTab === 'agreements' && <>
        <FranchiseManagerProfiles profiles={records.managerProfiles || []} branches={scopedBranches}
          canEdit={canManageAgreements} onSave={managerProfiles => updateRecords({ ...records, managerProfiles })} />
        {reminders.length > 0 && <div className="mb-4 flex gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><AlertTriangle size={18} className="shrink-0" /><span>{reminders.length} agreement(s) have an expiry or renewal date within 90 days: {reminders.map((item) => `${branchName(item.branchId)} (${fmtDate(item.renewalDate || item.expiryDate)})`).join(', ')}</span></div>}
        <PrintReport id="branch-agreements-report" showOnScreen title="Franchise Agreement Register" subtitle={`${agreementRows.length} agreement(s)`} branch={branchFilter === 'All' ? 'All authorized branches' : branchName(branchFilter)}>
          <section className="card overflow-hidden"><div className="overflow-x-auto"><table className="w-full min-w-[900px]"><thead><tr>{['Branch', 'Start', 'Expiry', 'Renewal', 'Status', 'Terms', 'Document', 'Actions'].map((label) => <th className="th" key={label}>{label}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{agreementRows.map((agreement) => <tr key={agreement.id}><td className="td font-semibold">{branchName(agreement.branchId)}</td><td className="td">{fmtDate(agreement.startDate)}</td><td className="td">{fmtDate(agreement.expiryDate)}</td><td className="td">{fmtDate(agreement.renewalDate)}</td><td className="td"><StatusBadge status={agreementStatus(agreement)} /></td><td className="td max-w-56 truncate" title={agreement.terms}>{agreement.terms}</td>
              <td className="td">{agreement.document ? <div className="flex gap-2"><a className="text-brand-700 underline" href={agreement.document.dataUrl} target="_blank" rel="noreferrer">View</a><a className="text-brand-700 underline" href={agreement.document.dataUrl} download={agreement.document.name}>Download</a></div> : '—'}</td>
              <td className="td"><div className="flex gap-1"><button className="icon-btn" title="View agreement" onClick={() => setDetail({ type: 'agreement', record: agreement })}><Eye size={15} /></button>{canManageAgreements && <><button className="icon-btn" title="Edit agreement" onClick={() => setAgreementForm({ ...agreement })}><Pencil size={15} /></button><button className="icon-btn text-red-600" title="Archive agreement" onClick={() => setConfirmAction({ type: 'agreement', agreement })}><Trash2 size={15} /></button></>}</div></td>
            </tr>)}</tbody></table>
            {!agreementRows.length && <EmptyState title="No agreements found" text="Add an agreement for an authorized branch to track its term and renewal." />}
          </div></section>
        </PrintReport>
        {(records.agreementHistory || []).some((item) => scopedIds.includes(item.branchId)) && <section className="card mt-5 overflow-hidden"><div className="border-b border-slate-100 p-4"><h2 className="font-semibold">Agreement history</h2></div><div className="overflow-x-auto"><table className="w-full min-w-[700px]"><thead><tr>{['Branch', 'Previous term', 'Previous expiry', 'Previous renewal', 'Changed by', 'Archived'].map((label) => <th className="th" key={label}>{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{records.agreementHistory.filter((item) => scopedIds.includes(item.branchId)).map((item, index) => <tr key={`${item.id}-${item.archivedAt}-${index}`}><td className="td">{branchName(item.branchId)}</td><td className="td">{fmtDate(item.startDate)}</td><td className="td">{fmtDate(item.expiryDate)}</td><td className="td">{fmtDate(item.renewalDate)}</td><td className="td">{item.changedBy || '—'}</td><td className="td">{fmtDate(item.archivedAt)}</td></tr>)}</tbody></table></div></section>}
      </>}

      <Modal open={!!targetForm} onClose={() => setTargetForm(null)} title={targetForm?.id ? 'Edit branch targets' : 'Set branch targets'} subtitle="Branch sales and revenue targets" footer={<><button className="btn-ghost" onClick={() => setTargetForm(null)}>Cancel</button><button className="btn-primary" onClick={saveTarget}>Save target</button></>}>
        {targetForm && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Branch"><select className="input" value={targetForm.branchId} onChange={(event) => setTargetForm({ ...targetForm, branchId: event.target.value })}>{scopedBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field>
          <Field label="Target period"><select className="input" value={targetForm.period} onChange={(event) => setTargetForm({ ...targetForm, period: event.target.value })}>{['daily', 'weekly', 'monthly', 'yearly'].map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}</select></Field>
          <Field label="Reference date"><input className="input" type="date" value={targetForm.referenceDate} onChange={(event) => setTargetForm({ ...targetForm, referenceDate: event.target.value })} /></Field>
          <Field label="Sales target (₹, excluding tax)"><input className="input" type="number" min="0" step="0.01" value={targetForm.salesTarget} onChange={(event) => setTargetForm({ ...targetForm, salesTarget: event.target.value })} /></Field>
          <Field label="Revenue target (₹, including tax)"><input className="input" type="number" min="0" step="0.01" value={targetForm.revenueTarget} onChange={(event) => setTargetForm({ ...targetForm, revenueTarget: event.target.value })} /></Field>
          <Field label="Completed orders target"><input className="input" type="number" min="0" step="1" value={targetForm.ordersTarget} onChange={(event) => setTargetForm({ ...targetForm, ordersTarget: event.target.value })} /></Field>
        </div>}
      </Modal>

      <Modal open={!!auditForm} onClose={() => setAuditForm(null)} size="lg" title={auditForm?.id ? 'Update branch audit' : 'Schedule branch audit'} subtitle="Audit details and corrective actions" footer={<><button className="btn-ghost" onClick={() => setAuditForm(null)}>Cancel</button><button className="btn-primary" onClick={saveAudit}>Save audit</button></>}>
        {auditForm && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Branch"><select className="input" value={auditForm.branchId} onChange={(event) => setAuditForm({ ...auditForm, branchId: event.target.value })}>{scopedBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field>
          <Field label="Audit category"><select className="input" value={auditForm.category} onChange={(event) => setAuditForm({ ...auditForm, category: event.target.value })}>{AUDIT_CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select></Field>
          <Field label="Scheduled / audit date"><input className="input" type="date" value={auditForm.scheduledDate} onChange={(event) => setAuditForm({ ...auditForm, scheduledDate: event.target.value })} /></Field>
          <Field label="Auditor"><input className="input" maxLength="120" value={auditForm.auditor} onChange={(event) => setAuditForm({ ...auditForm, auditor: event.target.value })} /></Field>
          <Field label="Result"><select className="input" value={auditForm.result} onChange={(event) => setAuditForm({ ...auditForm, result: event.target.value })}>{AUDIT_RESULTS.map((result) => <option key={result}>{result}</option>)}</select></Field>
          <Field label="Issues / remarks" className="sm:col-span-2"><textarea className="input min-h-20" maxLength="1500" value={auditForm.remarks} onChange={(event) => setAuditForm({ ...auditForm, remarks: event.target.value })} /></Field>
          <div className="sm:col-span-2"><div className="mb-2 flex items-center justify-between"><h3 className="font-semibold">Corrective actions</h3><button className="btn-ghost px-3 py-1.5 text-xs" type="button" onClick={() => setAuditForm({ ...auditForm, actions: [...auditForm.actions, { title: '', assignedTo: '', dueDate: '', status: 'Open' }] })}><Plus size={14} /> Add action</button></div>
            <div className="space-y-3">{(auditForm.actions || []).map((action, index) => <div key={index} className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-2">
              <Field label="Action"><input className="input" maxLength="200" value={action.title} onChange={(event) => setAuditForm({ ...auditForm, actions: auditForm.actions.map((row, i) => i === index ? { ...row, title: event.target.value } : row) })} /></Field>
              <Field label="Assigned to"><input className="input" maxLength="120" value={action.assignedTo} onChange={(event) => setAuditForm({ ...auditForm, actions: auditForm.actions.map((row, i) => i === index ? { ...row, assignedTo: event.target.value } : row) })} /></Field>
              <Field label="Due date"><input className="input" type="date" value={action.dueDate} onChange={(event) => setAuditForm({ ...auditForm, actions: auditForm.actions.map((row, i) => i === index ? { ...row, dueDate: event.target.value } : row) })} /></Field>
              <div className="flex items-end gap-2"><Field label="Status" className="flex-1"><select className="input" value={action.status} onChange={(event) => setAuditForm({ ...auditForm, actions: auditForm.actions.map((row, i) => i === index ? { ...row, status: event.target.value } : row) })}>{ACTION_STATUSES.map((status) => <option key={status}>{status}</option>)}</select></Field><button className="icon-btn text-red-600" title="Remove action" type="button" onClick={() => setAuditForm({ ...auditForm, actions: auditForm.actions.filter((_, i) => i !== index) })}><Trash2 size={15} /></button></div>
            </div>)}</div>
          </div>
        </div>}
      </Modal>

      <Modal open={!!agreementForm} onClose={() => setAgreementForm(null)} size="lg" title={agreementForm?.id ? 'Edit franchise agreement' : 'Add franchise agreement'} subtitle="Agreement details and documents" footer={<><button className="btn-ghost" onClick={() => setAgreementForm(null)}>Cancel</button><button className="btn-primary" onClick={saveAgreement}>Save agreement</button></>}>
        {agreementForm && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Branch"><select className="input" value={agreementForm.branchId} onChange={(event) => setAgreementForm({ ...agreementForm, branchId: event.target.value })}>{scopedBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field>
          <Field label="Status"><select className="input" value={agreementForm.status} onChange={(event) => setAgreementForm({ ...agreementForm, status: event.target.value })}>{AGREEMENT_STATUSES.map((status) => <option key={status}>{status}</option>)}</select></Field>
          <Field label="Agreement start date"><input className="input" type="date" value={agreementForm.startDate} onChange={(event) => setAgreementForm({ ...agreementForm, startDate: event.target.value })} /></Field>
          <Field label="Expiry date"><input className="input" type="date" value={agreementForm.expiryDate} onChange={(event) => setAgreementForm({ ...agreementForm, expiryDate: event.target.value })} /></Field>
          <Field label="Renewal date"><input className="input" type="date" value={agreementForm.renewalDate || ''} onChange={(event) => setAgreementForm({ ...agreementForm, renewalDate: event.target.value })} /></Field>
          <Field label="Upload agreement (max 1 MB)"><input className="input" type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            if (file.size > 1024 * 1024) { toast.error('Agreement documents must be 1 MB or smaller.'); event.target.value = ''; return; }
            const reader = new FileReader();
            reader.onerror = () => toast.error('Could not read the selected agreement document.');
            reader.onload = () => setAgreementForm((current) => current ? { ...current, document: { name: file.name, type: file.type || 'application/octet-stream', dataUrl: String(reader.result) } } : current);
            reader.readAsDataURL(file);
          }} /></Field>
          {agreementForm.document?.name && <div className="flex items-center gap-2 text-sm text-slate-600 sm:col-span-2"><FileText size={16} /> {agreementForm.document.name}{agreementForm.id && <span className="text-xs">(uploaded file will be replaced only after saving)</span>}</div>}
          <Field label="Terms / notes" className="sm:col-span-2"><textarea className="input min-h-28" maxLength="4000" value={agreementForm.terms} onChange={(event) => setAgreementForm({ ...agreementForm, terms: event.target.value })} /></Field>
          <p className="text-xs text-slate-500 sm:col-span-2">Saving updates the current agreement and keeps a previous snapshot of the previous terms and dates.</p>
        </div>}
      </Modal>

      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={detail?.type === 'audit' ? 'Audit details' : 'Agreement details'} subtitle={detail ? branchName(detail.record.branchId) : ''}>
        {detail?.type === 'audit' && <div className="space-y-3 text-sm"><p><strong>{detail.record.category}</strong> · {fmtDate(detail.record.scheduledDate)} · {detail.record.auditor}</p><p>Result: {detail.record.result}</p><p>{detail.record.remarks || 'No remarks recorded.'}</p><div><h3 className="font-semibold">Corrective actions</h3>{detail.record.actions?.length ? <ul className="mt-2 list-disc space-y-1 pl-5">{detail.record.actions.map((action, index) => <li key={index}>{action.title} · assigned to {action.assignedTo} · due {fmtDate(action.dueDate)} · {action.status}</li>)}</ul> : <p className="mt-1 text-slate-500">No corrective actions.</p>}</div></div>}
        {detail?.type === 'agreement' && <div className="space-y-3 text-sm"><p>Status: <strong>{agreementStatus(detail.record)}</strong></p><p>Term: {fmtDate(detail.record.startDate)} – {fmtDate(detail.record.expiryDate)}</p><p>Renewal: {fmtDate(detail.record.renewalDate)}</p><p className="whitespace-pre-wrap">{detail.record.terms}</p>{detail.record.document && <a className="inline-flex items-center gap-2 text-brand-700 underline" target="_blank" rel="noreferrer" href={detail.record.document.dataUrl}><FileText size={15} /> View {detail.record.document.name}</a>}</div>}
      </Modal>

      <ConfirmDialog open={Boolean(confirmAction)} title={confirmAction?.type === 'target' ? 'Remove branch target?' : 'Archive franchise agreement?'} message={confirmAction?.type === 'target' ? 'The current target will be removed. Its previous values will remain in target history.' : 'The agreement will be removed from the current register. A snapshot of its terms and dates will remain in agreement history.'} confirmText="Confirm" onCancel={() => setConfirmAction(null)} onConfirm={deleteConfirmed} />
    </>
  );
}

function withinAuditSearch(audit, branchName, query) {
  if (!query.trim()) return true;
  return `${audit.id} ${branchName(audit.branchId)} ${audit.category} ${audit.auditor} ${audit.result} ${audit.remarks || ''}`
    .toLowerCase().includes(query.trim().toLowerCase());
}

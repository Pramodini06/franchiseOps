import { ReportDataMode, useReportDataMode } from '../components/ReportDataMode';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Banknote, BarChart3, CalendarDays, Calculator, CircleDollarSign, Download,
  FileText, Pencil, Plus, Receipt, Search, Trash2, TrendingUp, Wallet
} from 'lucide-react';
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis
} from 'recharts';
import { api } from '../api';
import OrderClassificationNotice from '../components/orders/OrderClassificationNotice';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { useScope } from '../hooks';
import {
  readFinancialManagement, readVerifiedSupplierPayments, writeFinancialManagement
} from '../data/financialManagement';
import { calculateOrderCogs, isInventoryPurchaseExpense, orderNetRevenue } from '../data/financialCalculations';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Modal from '../components/ui/Modal';
import StatCard from '../components/ui/StatCard';
import { EmptyState, Field, PageHeader } from '../components/ui/misc';
import { PrintButton, PrintReport } from '../components/ui/PrintReport';

const TABS = [
  ['expenses', 'Expense Management', Receipt],
  ['profit-loss', 'Profit and Loss Reports', BarChart3],
  ['tax', 'Tax Management', Calculator],
  ['branches', 'Branch-wise Financial Reports', TrendingUp],
  ['cash', 'Daily Cash Management', Wallet]
];
const EXPENSE_CATEGORIES = [
  'Rent', 'Electricity', 'Water', 'Staff Salary', 'Raw Materials',
  'Maintenance', 'Transportation', 'Marketing', 'Other Expenses'
];
const PAYMENT_METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Card'];
const localDate = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};
const today = () => localDate();
const firstOfMonth = () => `${today().slice(0, 7)}-01`;
const dateOf = (value) => String(value || '').slice(0, 10);
const amount = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
const money = (value) => `₹${amount(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const fmtDate = (value) => value ? new Date(`${dateOf(value)}T00:00:00`).toLocaleDateString('en-IN') : '—';
const recordDate = (row) => dateOf(row.spentOn || row.spent_on || row.date);
const expenseMethod = (row) => row.paymentMethod || row.payment_method || 'Unspecified';
const expenseName = (row) => row.name || row.description || 'Expense';
const normalized = (value) => String(value || '').trim().toLowerCase();
const taxPeriodName = (from, to) => `${fmtDate(from)} – ${fmtDate(to)}`;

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

function matchingTaxRule(taxRules, branchId, category, date) {
  return taxRules
    .filter((rule) =>
      rule.branchId === branchId &&
      normalized(rule.category) === normalized(category) &&
      dateOf(rule.effectiveFrom) <= date
    )
    .sort((a, b) => dateOf(b.effectiveFrom).localeCompare(dateOf(a.effectiveFrom)))[0] || null;
}

function calculateOrderTax(order, menu, taxRules) {
  const lines = order.lines || [];
  if (!lines.length) return { amount: amount(order.tax), source: 'Recorded tax', cgst: null, sgst: null, igst: null };
  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  for (const line of lines) {
    const menuItem = menu.find((item) => item.id === line.itemId);
    const rule = menuItem && matchingTaxRule(taxRules, order.branchId, menuItem.category, dateOf(order.date));
    if (!rule) return { amount: amount(order.tax), source: 'Recorded tax · rule unavailable', cgst: null, sgst: null, igst: null };
    const taxable = amount(line.price) * amount(line.qty);
    if (rule.regime === 'Intra-state') {
      cgst += taxable * amount(rule.cgst) / 100;
      sgst += taxable * amount(rule.sgst) / 100;
    } else {
      igst += taxable * amount(rule.igst) / 100;
    }
  }
  return {
    amount: cgst + sgst + igst,
    source: 'Configured rate',
    cgst,
    sgst,
    igst
  };
}

function rangeForPreset(preset) {
  const end = new Date();
  const start = new Date(end);
  if (preset === 'daily') start.setDate(end.getDate());
  if (preset === 'weekly') start.setDate(end.getDate() - 6);
  if (preset === 'monthly') start.setDate(1);
  if (preset === 'yearly') start.setMonth(0, 1);
  return { from: localDate(start), to: localDate(end) };
}

function withinRange(date, from, to) {
  const key = dateOf(date);
  return (!from || key >= from) && (!to || key <= to);
}

function dateBucket(date, monthly) {
  const key = dateOf(date);
  return monthly ? key.slice(0, 7) : key;
}

function safeSupplierPayment(payment) {
  return {
    branchId: payment.branchId || payment.branch_id || '',
    date: dateOf(payment.date || payment.paymentDate || payment.payment_date),
    method: payment.method || payment.paymentMethod || '',
    amount: amount(payment.amount),
    purchaseId: payment.purchaseId || payment.purchase_id || payment.orderId || 'Supplier payment'
  };
}

export default function FinancialManagement() {
  const { roleKey, user } = useAuth();
  const { branches, orders, menu, inventory, hasLiveData, refresh } = useData();
  const { scopeBranches, ids } = useScope();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const activeTab = TABS.some(([key]) => key === searchParams.get('tab')) ? searchParams.get('tab') : 'expenses';
  const [expenses, setExpenses] = useState([]);
  const [expenseLoadError, setExpenseLoadError] = useState('');
  const [loadingExpenses, setLoadingExpenses] = useState(true);
  const [recipes, setRecipes] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [costLoadError, setCostLoadError] = useState('');
  const [financial, setFinancial] = useState(readFinancialManagement);
  const [verifiedPayments, setVerifiedPayments] = useState([]);
  const [supplierPaymentsError, setSupplierPaymentsError] = useState('');
  const [branchFilter, setBranchFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState(firstOfMonth);
  const [dateTo, setDateTo] = useState(today);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [methodFilter, setMethodFilter] = useState('All');
  const [expenseForm, setExpenseForm] = useState(null);
  const [taxForm, setTaxForm] = useState(null);
  const [cashForm, setCashForm] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);
  const [cashDate, setCashDate] = useState(today);
  const [cashBranchId, setCashBranchId] = useState('');
  const [cashHistoryBranch, setCashHistoryBranch] = useState('All');
  const [busy, setBusy] = useState(false);

  const loadExpenses = useCallback(async () => {
    setLoadingExpenses(true);
    try {
      const records = await api('/expenses');
      setExpenses(records);
      setExpenseLoadError('');
    } catch (error) {
      setExpenseLoadError(error.message || 'Could not load expenses.');
    } finally {
      setLoadingExpenses(false);
    }
  }, []);

  useEffect(() => { loadExpenses(); }, [loadExpenses, roleKey]);

  useEffect(() => {
    let active = true;
    Promise.allSettled([api('/recipes'), api('/purchases')]).then(([recipeResult, purchaseResult]) => {
      if (!active) return;
      if (recipeResult.status === 'fulfilled') setRecipes(recipeResult.value);
      if (purchaseResult.status === 'fulfilled') setPurchases(purchaseResult.value);
      const errors = [recipeResult, purchaseResult]
        .filter((result) => result.status === 'rejected')
        .map((result) => result.reason?.message || 'Cost records could not be loaded.');
      setCostLoadError(errors.join(' '));
    });
    return () => { active = false; };
  }, [roleKey]);

  useEffect(() => {
    try {
      setVerifiedPayments(readVerifiedSupplierPayments().map(safeSupplierPayment));
      setSupplierPaymentsError('');
    } catch (error) {
      console.error('Could not read supplier payment records:', error);
      setVerifiedPayments([]);
      setSupplierPaymentsError('Supplier payment records could not be loaded.');
    }
  }, []);

  useEffect(() => {
    if (!cashBranchId && scopeBranches.length) setCashBranchId(scopeBranches[0].id);
  }, [cashBranchId, scopeBranches]);

  const scopedBranches = useMemo(
    () => hasLiveData ? scopeBranches.filter((branch) => ids.includes(branch.id)) : [],
    [hasLiveData, scopeBranches, ids]
  );
  const scopedIds = useMemo(() => scopedBranches.map((branch) => branch.id), [scopedBranches]);
  const reportSource = useReportDataMode(orders, scopedIds, expenses);
  const reportMode = activeTab === 'cash' ? 'live' : reportSource.mode;
  const unmarkedOrders = hasLiveData && orders.some((order) => typeof order.isSample !== 'boolean');
  const branchName = useCallback((id) => scopedBranches.find((branch) => branch.id === id)?.name || 'Unknown branch', [scopedBranches]);
  const liveOrders = useMemo(
    () => hasLiveData ? orders.filter((order) => scopedIds.includes(order.branchId) && (reportMode === 'demo' ? order.isSample === true : order.isSample !== true)) : [],
    [hasLiveData, orders, scopedIds, reportMode]
  );
  const liveExpenses = useMemo(
    () => hasLiveData && !expenseLoadError ? expenses.filter((item) => scopedIds.includes(item.branchId) && (reportMode === 'demo' ? item.isSample === true : item.isSample !== true)) : [],
    [hasLiveData, expenseLoadError, expenses, scopedIds, reportMode]
  );
  const expensesAvailable = hasLiveData && !expenseLoadError && !loadingExpenses;
  const cashInputsAvailable = expensesAvailable && !supplierPaymentsError;
  const filteredOrders = useMemo(() => liveOrders.filter((order) =>
    order.status === 'Completed' &&
    (branchFilter === 'All' || order.branchId === branchFilter) &&
    withinRange(order.date, dateFrom, dateTo)
  ), [liveOrders, branchFilter, dateFrom, dateTo]);
  const filteredExpenses = useMemo(() => liveExpenses.filter((item) => {
    const matchesBranch = branchFilter === 'All' || item.branchId === branchFilter;
    const matchesDate = withinRange(recordDate(item), dateFrom, dateTo);
    const matchesCategory = categoryFilter === 'All' || item.category === categoryFilter;
    const matchesMethod = methodFilter === 'All' || expenseMethod(item) === methodFilter;
    const query = search.trim().toLowerCase();
    const matchesSearch = !query || `${item.id} ${expenseName(item)} ${item.description || ''}`.toLowerCase().includes(query);
    return matchesBranch && matchesDate && matchesCategory && matchesMethod && matchesSearch;
  }), [liveExpenses, branchFilter, dateFrom, dateTo, categoryFilter, methodFilter, search]);

  const cogsByOrder = useMemo(() => new Map(filteredOrders.map((order) => [
    order.id, calculateOrderCogs(order, recipes, purchases, inventory)
  ])), [filteredOrders, recipes, purchases, inventory]);
  const revenue = filteredOrders.reduce((sum, order) => sum + orderNetRevenue(order), 0);
  const recordedExpenses = filteredExpenses.reduce((sum, item) => sum + amount(item.amount), 0);
  const estimatedCogs = [...cogsByOrder.values()].reduce((sum, result) => sum + result.cost, 0);
  const missingCostLines = [...cogsByOrder.values()].reduce((sum, result) => sum + result.missing, 0);
  const estimatedGross = revenue - estimatedCogs;
  const operatingExpenses = filteredExpenses.filter(e => !isInventoryPurchaseExpense(e)).reduce((sum, e) => sum + amount(e.amount), 0);
  const estimatedNet = estimatedGross - operatingExpenses;
  const monthlyTrend = useMemo(() => {
    const isMonthly = dateFrom && dateTo && dateFrom.slice(0, 7) !== dateTo.slice(0, 7);
    const buckets = new Map();
    filteredOrders.forEach((order) => {
      const key = dateBucket(order.date, isMonthly);
      const current = buckets.get(key) || { period: key, revenue: 0, cogs: 0, expenses: 0 };
      current.revenue += orderNetRevenue(order);
      current.cogs += cogsByOrder.get(order.id)?.cost || 0;
      buckets.set(key, current);
    });
    filteredExpenses.forEach((item) => {
      const key = dateBucket(recordDate(item), isMonthly);
      const current = buckets.get(key) || { period: key, revenue: 0, cogs: 0, expenses: 0 };
      current.expenses += isInventoryPurchaseExpense(item) ? 0 : amount(item.amount);
      buckets.set(key, current);
    });
    return [...buckets.values()].sort((a, b) => a.period.localeCompare(b.period))
      .map((row) => ({ ...row, net: row.revenue - row.cogs - row.expenses }));
  }, [filteredOrders, filteredExpenses, cogsByOrder, dateFrom, dateTo]);

  const branchReports = useMemo(() => scopedBranches
    .filter((branch) => branchFilter === 'All' || branch.id === branchFilter)
    .map((branch) => {
      const branchOrders = liveOrders.filter((order) =>
        order.branchId === branch.id && order.status === 'Completed' && withinRange(order.date, dateFrom, dateTo)
      );
      const branchExpenses = liveExpenses.filter((item) =>
        item.branchId === branch.id && withinRange(recordDate(item), dateFrom, dateTo)
      );
      const branchCogs = branchOrders.map((order) => calculateOrderCogs(order, recipes, purchases, inventory));
      const sales = branchOrders.reduce((sum, order) => sum + orderNetRevenue(order), 0);
      const cogs = branchCogs.reduce((sum, result) => sum + result.cost, 0);
      const expensesTotal = expensesAvailable
        ? branchExpenses.filter(e => !isInventoryPurchaseExpense(e)).reduce((sum, item) => sum + amount(item.amount), 0)
        : null;
      return {
        id: branch.id,
        name: branch.name,
        revenue: sales,
        cogs,
        missing: branchCogs.reduce((sum, result) => sum + result.missing, 0),
        gross: sales - cogs,
        expenses: expensesTotal,
        net: expensesAvailable ? sales - cogs - expensesTotal : null,
        payments: branchOrders.reduce((sum, order) => sum + amount(order.total), 0)
      };
    }), [scopedBranches, branchFilter, liveOrders, liveExpenses, expensesAvailable, dateFrom, dateTo, recipes, purchases, inventory]);
  const verifiedBranchPayments = useMemo(() => verifiedPayments.filter((payment) =>
    scopedIds.includes(payment.branchId) &&
    (branchFilter === 'All' || payment.branchId === branchFilter) &&
    withinRange(payment.date, dateFrom, dateTo)
  ), [verifiedPayments, scopedIds, branchFilter, dateFrom, dateTo]);
  const taxRows = useMemo(() => filteredOrders.map((order) => ({
    order,
    result: calculateOrderTax(order, menu, financial.taxRules || [])
  })), [filteredOrders, menu, financial.taxRules]);
  const filteredTaxRows = useMemo(() => taxRows, [taxRows]);
  const filteredExpenseTotal = filteredExpenses.reduce((sum, item) => sum + amount(item.amount), 0);

  const currentCashClosing = financial.cashClosings.find((record) =>
    record.branchId === cashBranchId && record.date === cashDate
  );
  const cashOrders = liveOrders.filter((order) =>
    order.branchId === cashBranchId &&
    order.status === 'Completed' &&
    order.payment === 'Cash' &&
    dateOf(order.date) === cashDate
  );
  const cashExpenses = liveExpenses.filter((item) =>
    item.branchId === cashBranchId &&
    expenseMethod(item) === 'Cash' &&
    recordDate(item) === cashDate
  );
  const cashSupplierPayments = verifiedPayments.filter((payment) =>
    payment.branchId === cashBranchId && payment.method === 'Cash' && payment.date === cashDate
  );
  const matchedSupplierPayments = new Set();
  const matchedSupplierIndexes = new Set();
  cashSupplierPayments.forEach((payment, paymentIndex) => {
    const matchIndex = cashExpenses.findIndex((expense, index) =>
      !matchedSupplierPayments.has(index) &&
      normalized(expense.category) === 'raw materials' &&
      Math.abs(amount(expense.amount) - payment.amount) < 0.01
    );
    if (matchIndex >= 0) {
      matchedSupplierPayments.add(matchIndex);
      matchedSupplierIndexes.add(paymentIndex);
    }
  });
  const cashSales = cashOrders.reduce((sum, order) => sum + amount(order.total), 0);
  const cashExpenseTotal = cashExpenses.reduce((sum, item) => sum + amount(item.amount), 0);
  const supplierCashTotal = cashSupplierPayments.reduce((sum, payment, index) =>
    sum + (matchedSupplierIndexes.has(index) ? 0 : payment.amount), 0);
  const cashOutflow = cashExpenseTotal + supplierCashTotal;
  const cashOpening = amount(currentCashClosing?.openingBalance);
  const expectedClosing = cashOpening + cashSales - cashOutflow;
  const cashDifference = currentCashClosing
    ? amount(currentCashClosing.actualClosing) - amount(currentCashClosing.expectedClosing)
    : null;

  const persistFinancial = (next) => {
    try {
      const saved = { taxRules: next.taxRules || [], cashClosings: next.cashClosings || [], cashHistory: next.cashHistory || [] };
      writeFinancialManagement(saved);
      setFinancial({ ...saved, storageError: '' });
      return true;
    } catch (error) {
      toast.error(error.message || 'Could not save local financial data.');
      return false;
    }
  };

  const setPreset = (preset) => {
    const range = rangeForPreset(preset);
    setDateFrom(range.from);
    setDateTo(range.to);
  };

  const openNewExpense = () => { reportSource.setMode('live'); setExpenseForm({
    id: '',
    name: '',
    branchId: branchFilter !== 'All' ? branchFilter : scopedBranches[0]?.id || '',
    category: EXPENSE_CATEGORIES[0],
    description: '',
    amount: '',
    spentOn: today(),
    paymentMethod: 'Cash'
  }); };

  const saveExpense = async () => {
    if (!expenseForm || !expenseForm.name.trim() || !expenseForm.description.trim() ||
      !expenseForm.branchId || !expenseForm.spentOn || amount(expenseForm.amount) <= 0) {
      toast.error('Complete all required expense fields with a positive amount.');
      return;
    }
    setBusy(true);
    try {
      const body = { ...expenseForm, amount: amount(expenseForm.amount) };
      const editing = Boolean(expenseForm.id);
      await api(editing ? `/expenses/${expenseForm.id}` : '/expenses', {
        method: editing ? 'PUT' : 'POST',
        body: JSON.stringify(body)
      });
      setExpenseForm(null);
      await Promise.all([loadExpenses(), refresh()]);
      toast.success(editing ? 'Expense updated.' : 'Expense saved.');
    } catch (error) {
      toast.error(error.message || 'Could not save this expense.');
    } finally {
      setBusy(false);
    }
  };

  const deleteExpense = async () => {
    if (!confirmAction?.expense) return;
    setBusy(true);
    try {
      await api(`/expenses/${confirmAction.expense.id}`, { method: 'DELETE' });
      setConfirmAction(null);
      await Promise.all([loadExpenses(), refresh()]);
      toast.success('Expense deleted.');
    } catch (error) {
      toast.error(error.message || 'Could not delete this expense.');
    } finally {
      setBusy(false);
    }
  };

  const saveTaxRule = () => {
    if (!taxForm || !taxForm.branchId || !taxForm.category.trim() || !taxForm.effectiveFrom) {
      toast.error('Select a branch, category and effective date.');
      return;
    }
    const rate = taxForm.regime === 'Intra-state'
      ? amount(taxForm.cgst) + amount(taxForm.sgst)
      : amount(taxForm.igst);
    if (rate <= 0) {
      toast.error('Enter a configured tax rate greater than zero.');
      return;
    }
    const savedRule = {
      ...taxForm,
      id: taxForm.id || `tax-${Date.now()}`,
      cgst: amount(taxForm.cgst),
      sgst: amount(taxForm.sgst),
      igst: amount(taxForm.igst)
    };
    const rules = (financial.taxRules || []).filter((rule) => rule.id !== savedRule.id);
    if (rules.some((rule) =>
      rule.branchId === savedRule.branchId &&
      normalized(rule.category) === normalized(savedRule.category) &&
      rule.effectiveFrom === savedRule.effectiveFrom
    )) {
      toast.error('A tax rule already exists for this branch, category and effective date.');
      return;
    }
    if (persistFinancial({ ...financial, taxRules: [...rules, savedRule] })) {
      setTaxForm(null);
      toast.success('Tax setting saved.');
    }
  };

  const openTaxForm = (rule = null) => setTaxForm(rule ? { ...rule } : {
    id: '',
    branchId: branchFilter !== 'All' ? branchFilter : scopedBranches[0]?.id || '',
    category: [...new Set(menu.map((item) => item.category))][0] || '',
    regime: 'Intra-state',
    cgst: '',
    sgst: '',
    igst: '',
    effectiveFrom: today()
  });

  const openCashForm = () => setCashForm({
    branchId: cashBranchId,
    date: cashDate,
    openingBalance: currentCashClosing ? String(currentCashClosing.openingBalance) : '',
    actualClosing: currentCashClosing ? String(currentCashClosing.actualClosing) : '',
    correctionReason: ''
  });

  const saveCashClosing = () => {
    if (!cashInputsAvailable) {
      toast.error('Expense or verified supplier-payment data is unavailable. Reload the records before closing cash.');
      return;
    }
    if (!cashForm || !cashForm.branchId || !cashForm.date ||
      cashForm.openingBalance === '' || cashForm.actualClosing === '' ||
      amount(cashForm.openingBalance) < 0 || amount(cashForm.actualClosing) < 0) {
      toast.error('Enter a branch, date, and non-negative opening and closing balances.');
      return;
    }
    if (currentCashClosing && !cashForm.correctionReason.trim()) {
      toast.error('A correction reason is required when changing a recorded closing.');
      return;
    }
    setConfirmAction({ cash: true });
  };

  const confirmCashClosing = () => {
    const expected = amount(cashForm.openingBalance) + cashSales - cashOutflow;
    const entry = {
      id: currentCashClosing?.id || `cash-${cashForm.branchId}-${cashForm.date}`,
      branchId: cashForm.branchId,
      date: cashForm.date,
      openingBalance: amount(cashForm.openingBalance),
      cashReceived: cashSales,
      cashExpenses: cashExpenseTotal,
      supplierCashPayments: supplierCashTotal,
      expectedClosing: expected,
      actualClosing: amount(cashForm.actualClosing),
      difference: amount(cashForm.actualClosing) - expected,
      recorder: user.name,
      recordedAt: new Date().toISOString(),
      correctionReason: cashForm.correctionReason.trim()
    };
    const current = financial.cashClosings || [];
    const previous = currentCashClosing ? [currentCashClosing, ...(financial.cashHistory || [])] : financial.cashHistory || [];
    const nextClosings = [...current.filter((record) =>
      !(record.branchId === entry.branchId && record.date === entry.date)
    ), entry];
    if (persistFinancial({ ...financial, cashClosings: nextClosings, cashHistory: previous })) {
      setConfirmAction(null);
      setCashForm(null);
      toast.success(currentCashClosing ? 'Cash closing corrected and history retained.' : 'Daily cash closing recorded.');
    }
  };

  const currentMonthExpenses = liveExpenses.filter((item) =>
    (branchFilter === 'All' || item.branchId === branchFilter) &&
    recordDate(item).slice(0, 7) === today().slice(0, 7)
  )
    .reduce((sum, item) => sum + amount(item.amount), 0);
  const currentYearExpenses = liveExpenses.filter((item) =>
    (branchFilter === 'All' || item.branchId === branchFilter) &&
    recordDate(item).slice(0, 4) === today().slice(0, 4)
  )
    .reduce((sum, item) => sum + amount(item.amount), 0);
  const dailyExpenses = liveExpenses.filter((item) =>
    (branchFilter === 'All' || item.branchId === branchFilter) && recordDate(item) === today()
  )
    .reduce((sum, item) => sum + amount(item.amount), 0);
  const scopedExpenseRows = filteredExpenses;
  const expenseCategories = [...new Set([...EXPENSE_CATEGORIES, ...liveExpenses.map((item) => item.category)])];
  const categories = [...new Set(menu.map((item) => item.category))];
  const taxTotal = filteredTaxRows.reduce((sum, row) => sum + row.result.amount, 0);
  const recordedTaxCount = filteredTaxRows.filter((row) => row.result.source !== 'Configured rate').length;
  const cashHistoryRows = [...(financial.cashClosings || []), ...(financial.cashHistory || [])]
    .filter((record) => scopedIds.includes(record.branchId) &&
      (cashHistoryBranch === 'All' || record.branchId === cashHistoryBranch))
    .sort((a, b) => String(b.recordedAt || b.date).localeCompare(String(a.recordedAt || a.date)));

  const tabActions = activeTab === 'expenses'
    ? <><PrintButton targetId="financial-report-expenses" /><button className="btn-ghost" onClick={() => downloadCsv('foodops-expenses.csv', scopedExpenseRows.map((item) => ({
      id: item.id, name: expenseName(item), category: item.category, amount: amount(item.amount), date: recordDate(item), branch: branchName(item.branchId), paymentMethod: expenseMethod(item), description: item.description
    })))}><Download size={15} /> Export CSV</button><button className="btn-primary" onClick={openNewExpense} disabled={!hasLiveData || loadingExpenses}><Plus size={16} /> Add expense</button></>
    : activeTab === 'tax'
      ? <><PrintButton targetId="financial-report-tax" /><button className="btn-ghost" onClick={() => downloadCsv('foodops-tax-report.csv', filteredTaxRows.map(({ order, result }) => ({
        order: order.id, date: dateOf(order.date), branch: branchName(order.branchId), taxableValue: amount(order.subtotal), cgst: result.cgst ?? '', sgst: result.sgst ?? '', igst: result.igst ?? '', taxAmount: result.amount, source: result.source
      })))}><Download size={15} /> Export CSV</button><button className="btn-primary" onClick={() => openTaxForm()} disabled={!hasLiveData}><Plus size={16} /> Configure tax</button></>
      : activeTab === 'cash'
        ? <button className="btn-primary" onClick={openCashForm} disabled={!cashInputsAvailable || !cashBranchId}><Plus size={16} /> {currentCashClosing ? 'Correct closing' : 'Record closing'}</button>
        : <><PrintButton targetId={`financial-report-${activeTab}`} /><button className="btn-ghost" onClick={() => {
          if (activeTab === 'profit-loss') downloadCsv('foodops-profit-and-loss.csv', monthlyTrend);
          else if (activeTab === 'branches') downloadCsv('foodops-branch-financials.csv', branchReports);
        }}><Download size={15} /> Export CSV</button></>;

  return (
    <>
      <PageHeader
        title="Financial Management"
        subtitle="Branch-scoped financial records, reports and cash controls"
        actions={tabActions}
      />
      {activeTab !== 'cash' && <ReportDataMode {...reportSource} />}
      {!hasLiveData && <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Live business data is unavailable. Financial sample figures are hidden until the API connection is restored.</div>}
      {unmarkedOrders && <p className="mb-3 text-xs text-slate-500">Totals include older orders without a sample label. Review their labels in Order Management.</p>}
      {expenseLoadError && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">Expense records could not be loaded: {expenseLoadError}</div>}
      {financial.storageError && <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{financial.storageError}</div>}
      {supplierPaymentsError && <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{supplierPaymentsError}</div>}
      {costLoadError && ['profit-loss', 'branches'].includes(activeTab) && <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Some recipe or purchase cost data is unavailable; profit calculations may be incomplete. {costLoadError}</div>}

      {activeTab !== 'cash' && (
        <div className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Branch">
            <select className="input" value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}>
              <option value="All">All authorized branches</option>
              {scopedBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
            </select>
          </Field>
          <Field label="From"><input className="input" type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /></Field>
          <Field label="To"><input className="input" type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /></Field>
          <div className="flex items-end gap-2">
            {['daily', 'weekly', 'monthly', 'yearly'].map((preset) => (
              <button key={preset} type="button" className="btn-ghost px-2 text-xs capitalize" onClick={() => setPreset(preset)}>{preset}</button>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'expenses' && (
        <>
          <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard icon={Receipt} label="Selected period expenses" value={expensesAvailable ? money(filteredExpenseTotal) : 'Unavailable'} hint={taxPeriodName(dateFrom, dateTo)} tone="brand" />
            <StatCard icon={CalendarDays} label="Today" value={expensesAvailable ? money(dailyExpenses) : 'Unavailable'} hint="Actual recorded expenses" tone="sky" />
            <StatCard icon={BarChart3} label="This month" value={expensesAvailable ? money(currentMonthExpenses) : 'Unavailable'} hint="Actual recorded expenses" tone="amber" />
            <StatCard icon={CircleDollarSign} label="This year" value={expensesAvailable ? money(currentYearExpenses) : 'Unavailable'} hint="Actual recorded expenses" tone="emerald" />
          </div>
          <div className="mb-4 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="relative block"><Search className="absolute left-3 top-2.5 text-slate-400" size={16} /><input className="input pl-9" placeholder="Search name or expense ID" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
            <select className="input" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="All">All categories</option>{expenseCategories.map((category) => <option key={category}>{category}</option>)}</select>
            <select className="input" value={methodFilter} onChange={(event) => setMethodFilter(event.target.value)}><option value="All">All payment methods</option>{[...PAYMENT_METHODS, 'Unspecified'].map((method) => <option key={method}>{method}</option>)}</select>
            <div className="flex items-center justify-between text-sm text-slate-500"><span>{scopedExpenseRows.length} records</span><button className="btn-ghost px-2 text-xs" onClick={() => downloadCsv('foodops-expenses.csv', scopedExpenseRows.map((item) => ({
              id: item.id, name: expenseName(item), category: item.category, amount: amount(item.amount), date: recordDate(item), branch: branchName(item.branchId), paymentMethod: expenseMethod(item), description: item.description
            })))}><Download size={14} /> Export CSV</button></div>
          </div>
          <PrintReport id="financial-report-expenses" showOnScreen title="Expense Management" subtitle={`Actual recorded expenses · ${taxPeriodName(dateFrom, dateTo)}`} branch={branchFilter === 'All' ? 'All authorized branches' : branchName(branchFilter)}>
            <section className="card overflow-hidden">
              {loadingExpenses ? <p className="p-6 text-sm text-slate-500">Loading expense records…</p> : (
                <div className="overflow-x-auto"><table className="w-full min-w-[980px]">
                  <thead><tr>{['Expense ID', 'Date', 'Branch', 'Name', 'Category', 'Payment method', 'Description', 'Amount', 'Actions'].map((label) => <th className="th" key={label}>{label}</th>)}</tr></thead>
                  <tbody className="divide-y divide-slate-100">{scopedExpenseRows.map((item) => <tr key={item.id}>
                    <td className="td font-semibold">{item.id}</td><td className="td">{fmtDate(recordDate(item))}</td><td className="td">{branchName(item.branchId)}</td>
                    <td className="td">{expenseName(item)}</td><td className="td">{item.category}</td><td className="td">{expenseMethod(item)}</td>
                    <td className="td max-w-56 truncate" title={item.description}>{item.description || '—'}</td>
                    <td className="td font-semibold">{money(item.amount)}</td>
                    <td className="td"><div className="flex gap-1">{!item.isSample && !item.reference_id && <><button className="icon-btn" title="Edit expense" onClick={() => setExpenseForm({
                      id: item.id, name: expenseName(item), branchId: item.branchId, category: item.category, description: item.description || '',
                      amount: String(item.amount), spentOn: recordDate(item), paymentMethod: expenseMethod(item) === 'Unspecified' ? '' : expenseMethod(item)
                    })}><Pencil size={15} /></button><button className="icon-btn text-red-600" title="Delete expense" onClick={() => setConfirmAction({ expense: item })}><Trash2 size={15} /></button></>}</div></td>
                  </tr>)}</tbody>
                </table>{!scopedExpenseRows.length && <EmptyState title="No expenses found" text="Add an expense or adjust the selected filters." />}</div>
              )}
            </section>
          </PrintReport>
          <p className="mt-3 text-xs text-slate-500">Receipt attachments are not supported by the current expense API. Supplier payments remain separate and are not added to operating expenses.</p>
        </>
      )}

      {activeTab === 'profit-loss' && (
        <>
          <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard icon={TrendingUp} label="Total revenue" value={money(revenue)} hint="Completed orders · subtotal, before tax" tone="emerald" />
            <StatCard icon={Receipt} label="Cost of goods sold" value={money(estimatedCogs)} hint={missingCostLines ? `Estimated partial · ${missingCostLines} missing recipe/cost lines` : 'Estimated from received purchase costs'} tone="amber" />
            <StatCard icon={BarChart3} label="Gross profit" value={money(estimatedGross)} hint="Estimated: revenue less available COGS" tone="sky" />
            <StatCard icon={Wallet} label="Operating expenses" value={expensesAvailable ? money(recordedExpenses) : 'Unavailable'} hint="Actual recorded expense entries" tone="brand" />
            <StatCard icon={CircleDollarSign} label="Net profit" value={expensesAvailable ? money(estimatedNet) : 'Unavailable'} hint="Estimated where recipe costs are incomplete" tone="violet" />
          </div>
          <PrintReport id="financial-report-profit-loss" showOnScreen title="Profit and Loss Report" subtitle={`${taxPeriodName(dateFrom, dateTo)} · Completed order revenue`} branch={branchFilter === 'All' ? 'All authorized branches' : branchName(branchFilter)}>
            <div className="grid gap-5 xl:grid-cols-2">
              <section className="card p-5"><h2 className="font-semibold text-slate-900">Revenue, costs and profit trend</h2><p className="mb-4 mt-1 text-xs text-slate-500">Revenue is actual completed-order subtotal. COGS and resulting profit are estimates.</p>
                {!expensesAvailable ? <EmptyState title="Expense data unavailable" text="Reload the expense records before calculating net profit trends." /> : monthlyTrend.length ? <div className="h-72"><ResponsiveContainer width="100%" height="100%"><LineChart data={monthlyTrend}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="period" /><YAxis tickFormatter={(value) => `₹${value}`} /><Tooltip formatter={(value) => money(value)} /><Legend /><Line type="monotone" dataKey="revenue" name="Revenue" stroke="#166534" /><Line type="monotone" dataKey="cogs" name="Estimated COGS" stroke="#d97706" /><Line type="monotone" dataKey="expenses" name="Expenses" stroke="#0284c7" /><Line type="monotone" dataKey="net" name="Estimated net" stroke="#7c3aed" /></LineChart></ResponsiveContainer></div> : <EmptyState title="No financial activity" text="Completed orders and recorded expenses will appear here." />}
              </section>
              <section className="card p-5"><h2 className="font-semibold text-slate-900">Branch comparison</h2><p className="mb-4 mt-1 text-xs text-slate-500">Only authorized branch data is included.</p>
                {branchReports.length ? <div className="h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={branchReports}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis tickFormatter={(value) => `₹${value}`} /><Tooltip formatter={(value) => money(value)} /><Legend /><Bar dataKey="revenue" name="Revenue" fill="#166534" /><Bar dataKey="expenses" name="Expenses" fill="#0284c7" /><Bar dataKey="net" name="Estimated net" fill="#7c3aed" /></BarChart></ResponsiveContainer></div> : <EmptyState title="No branch data" />}
              </section>
            </div>
          </PrintReport>
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Revenue uses completed order subtotals after discounts. Inventory purchase receipts are excluded from operating expenses when calculating profit. No separate verified customer-payment ledger is available; supplier payments are excluded from expenses to prevent double counting. COGS and profit remain estimates where recipe or purchase-cost data is incomplete.</div>
        </>
      )}

      {activeTab === 'tax' && (
        <>
          <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard icon={Calculator} label="Tax for selected period" value={money(taxTotal)} hint="Configured rates or recorded order tax" tone="brand" />
            <StatCard icon={FileText} label="Tax transactions" value={String(filteredTaxRows.length)} hint="Completed orders only" tone="sky" />
            <StatCard icon={CalendarDays} label="Recorded tax used" value={String(recordedTaxCount)} hint="No effective matching rule; rate not inferred" tone="amber" />
          </div>
          <PrintReport id="financial-report-tax" showOnScreen title="Tax Management Report" subtitle={taxPeriodName(dateFrom, dateTo)} branch={branchFilter === 'All' ? 'All authorized branches' : branchName(branchFilter)}>
            <div className="mb-5 grid gap-5 xl:grid-cols-2">
              <section className="card overflow-hidden"><div className="border-b border-slate-100 p-4"><h2 className="font-semibold">Configured tax rules</h2><p className="mt-1 text-xs text-slate-500">Effective date, branch and category determine the rate applied to order lines.</p></div>
                <div className="overflow-x-auto"><table className="w-full min-w-[700px]"><thead><tr>{['Branch', 'Category', 'Regime', 'Configured rates', 'Effective from', 'Actions'].map((label) => <th className="th" key={label}>{label}</th>)}</tr></thead>
                  <tbody className="divide-y divide-slate-100">{(financial.taxRules || []).filter((rule) => scopedIds.includes(rule.branchId) && (branchFilter === 'All' || branchFilter === rule.branchId)).map((rule) => <tr key={rule.id}>
                    <td className="td">{branchName(rule.branchId)}</td><td className="td">{rule.category}</td><td className="td">{rule.regime}</td>
                    <td className="td">{rule.regime === 'Intra-state' ? `CGST ${amount(rule.cgst)}% + SGST ${amount(rule.sgst)}%` : `IGST ${amount(rule.igst)}%`}</td>
                    <td className="td">{fmtDate(rule.effectiveFrom)}</td>
                    <td className="td"><div className="flex gap-1"><button className="icon-btn" title="Edit tax rule" onClick={() => openTaxForm(rule)}><Pencil size={15} /></button><button className="icon-btn text-red-600" title="Delete tax rule" onClick={() => setConfirmAction({ taxRule: rule })}><Trash2 size={15} /></button></div></td>
                  </tr>)}</tbody></table>
                  {!(financial.taxRules || []).some((rule) => scopedIds.includes(rule.branchId) && (branchFilter === 'All' || branchFilter === rule.branchId)) && <EmptyState title="No tax rules configured" text="Add applicable branch- and category-specific rates to calculate a tax breakdown." />}
                </div>
              </section>
              <section className="card overflow-hidden"><div className="border-b border-slate-100 p-4"><h2 className="font-semibold">Transaction-wise tax</h2><p className="mt-1 text-xs text-slate-500">Taxable amount uses completed-order line prices and quantities.</p></div>
                <div className="max-h-[420px] overflow-auto"><table className="w-full min-w-[740px]"><thead><tr>{['Order', 'Date', 'Branch', 'Taxable value', 'CGST', 'SGST', 'IGST', 'Tax amount'].map((label) => <th className="th" key={label}>{label}</th>)}</tr></thead>
                  <tbody className="divide-y divide-slate-100">{filteredTaxRows.map(({ order, result }) => <tr key={order.id}>
                    <td className="td font-semibold">{order.id}</td><td className="td">{fmtDate(order.date)}</td><td className="td">{branchName(order.branchId)}</td>
                    <td className="td">{money(order.subtotal)}</td><td className="td">{result.cgst === null ? '—' : money(result.cgst)}</td><td className="td">{result.sgst === null ? '—' : money(result.sgst)}</td>
                    <td className="td">{result.igst === null ? '—' : money(result.igst)}</td><td className="td font-semibold" title={result.source}>{money(result.amount)}<span className="block text-[10px] font-normal text-slate-500">{result.source}</span></td>
                  </tr>)}</tbody></table>
                  {!filteredTaxRows.length && <EmptyState title="No tax transactions" text="Completed orders for the selected period will appear here." />}
                </div>
              </section>
            </div>
          </PrintReport>
        </>
      )}

      {activeTab === 'branches' && (
        <>
          <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard icon={TrendingUp} label="Network revenue" value={money(branchReports.reduce((sum, row) => sum + row.revenue, 0))} hint="Completed order subtotals" tone="emerald" />
            <StatCard icon={Receipt} label="Recorded expenses" value={expensesAvailable ? money(branchReports.reduce((sum, row) => sum + amount(row.expenses), 0)) : 'Unavailable'} hint="Actual expense records" tone="sky" />
            <StatCard icon={BarChart3} label="Estimated net profit" value={expensesAvailable ? money(branchReports.reduce((sum, row) => sum + amount(row.net), 0)) : 'Unavailable'} hint="Available recipe costs deducted" tone="violet" />
            <StatCard icon={Wallet} label="Verified supplier payments" value={money(verifiedBranchPayments.reduce((sum, row) => sum + row.amount, 0))} hint="Separate from operating expenses" tone="amber" />
          </div>
          <PrintReport id="financial-report-branches" showOnScreen title="Branch-wise Financial Report" subtitle={taxPeriodName(dateFrom, dateTo)} branch={branchFilter === 'All' ? 'All authorized branches' : branchName(branchFilter)}>
            <section className="card overflow-hidden">
              <div className="overflow-x-auto"><table className="w-full min-w-[1000px]"><thead><tr>{['Branch', 'Revenue', 'Cost of goods sold', 'Gross profit', 'Expenses', 'Net profit', 'Total payments', 'Outstanding expenses'].map((label) => <th className="th" key={label}>{label}</th>)}</tr></thead>
                <tbody className="divide-y divide-slate-100">{branchReports.map((row) => <tr key={row.id}>
                  <td className="td font-semibold">{row.name}</td><td className="td">{money(row.revenue)}</td><td className="td">{money(row.cogs)}{row.missing > 0 && <span className="block text-[10px] text-amber-700">Partial estimate · {row.missing} missing</span>}</td>
                  <td className="td">{money(row.gross)}</td><td className="td">{row.expenses === null ? 'Unavailable' : money(row.expenses)}</td><td className="td font-semibold">{row.net === null ? 'Unavailable' : money(row.net)}</td><td className="td">{money(row.payments)}</td>
                  <td className="td text-slate-500">Not tracked</td>
                </tr>)}</tbody></table>{!branchReports.length && <EmptyState title="No branch financial records" />}</div>
            </section>
            <div className="mt-5 grid gap-5 xl:grid-cols-2">
              <section className="card p-5"><h2 className="mb-4 font-semibold">Revenue and expenses by branch</h2>{branchReports.length ? <div className="h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={branchReports}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis tickFormatter={(value) => `₹${value}`} /><Tooltip formatter={(value) => money(value)} /><Legend /><Bar dataKey="revenue" name="Revenue" fill="#166534" /><Bar dataKey="expenses" name="Expenses" fill="#0284c7" /></BarChart></ResponsiveContainer></div> : <EmptyState title="No branch data" />}</section>
              <section className="card p-5"><h2 className="font-semibold">Revenue ranking</h2><p className="mb-3 mt-1 text-xs text-slate-500">Highest and lowest are based on actual completed-order revenue.</p>
                {branchReports.length ? <div className="space-y-2">{[...branchReports].sort((a, b) => b.revenue - a.revenue).map((row, index) => <div key={row.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm"><span>{index === 0 ? 'Top · ' : index === branchReports.length - 1 ? 'Lowest · ' : ''}{row.name}</span><strong>{money(row.revenue)}</strong></div>)}</div> : <EmptyState title="No branch data" />}
              </section>
            </div>
          </PrintReport>
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Outstanding expense balances are not available in the current expense records and are shown as “Not tracked.” Supplier payments are reported separately and are not added to operating expenses.</div>
        </>
      )}

      {activeTab === 'cash' && (
        <>
          <div className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Branch"><select className="input" value={cashBranchId} onChange={(event) => setCashBranchId(event.target.value)}>{scopedBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field>
            <Field label="Business date"><input className="input" type="date" value={cashDate} onChange={(event) => setCashDate(event.target.value)} /></Field>
          </div>
          <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard icon={Banknote} label="Opening balance" value={currentCashClosing ? money(cashOpening) : 'Not recorded'} hint="Enter when recording the daily close" tone="brand" />
            <StatCard icon={TrendingUp} label="Cash received" value={money(cashSales)} hint={`${cashOrders.length} completed cash orders`} tone="emerald" />
            <StatCard icon={Receipt} label="Cash expenses" value={money(cashExpenseTotal)} hint={`${cashExpenses.length} recorded expenses`} tone="amber" />
            <StatCard icon={Calculator} label="Expected closing" value={!cashInputsAvailable ? 'Unavailable' : currentCashClosing ? money(currentCashClosing.expectedClosing) : 'Not recorded'} hint="Opening + cash received − cash outflows" tone="sky" />
            <StatCard icon={Wallet} label="Surplus / shortage" value={cashDifference === null ? 'Not closed' : money(cashDifference)} hint={cashDifference === null ? 'Record actual closing cash' : cashDifference >= 0 ? 'Surplus' : 'Shortage'} tone={cashDifference !== null && cashDifference < 0 ? 'amber' : 'violet'} />
          </div>
          <div className="mb-5 grid gap-5 xl:grid-cols-2">
            <section className="card p-5"><h2 className="font-semibold">Cash activity for {fmtDate(cashDate)}</h2><p className="mt-1 text-xs text-slate-500">{branchName(cashBranchId)} · completed orders, cash expenses and verified supplier cash payments</p>
              <div className="mt-4 space-y-3 text-sm"><div className="flex justify-between"><span>Completed cash orders</span><strong>{money(cashSales)}</strong></div><div className="flex justify-between"><span>Cash expense records</span><strong>{expensesAvailable ? `− ${money(cashExpenseTotal)}` : 'Unavailable'}</strong></div><div className="flex justify-between"><span>Verified supplier cash payments</span><strong>{supplierPaymentsError ? 'Unavailable' : `− ${money(supplierCashTotal)}`}</strong></div><div className="border-t border-slate-200 pt-3 font-semibold flex justify-between"><span>Net cash movement</span><strong>{cashInputsAvailable ? money(cashSales - cashOutflow) : 'Unavailable'}</strong></div></div>
              {matchedSupplierPayments.size > 0 && <p className="mt-3 text-xs text-slate-500">{matchedSupplierPayments.size} supplier payment(s) matched an equal cash Raw Materials expense by amount and excluded from duplicate outflow.</p>}
              {!cashOrders.length && !cashExpenses.length && !cashSupplierPayments.length && <p className="mt-4 text-sm text-slate-500">No cash transactions were recorded for this branch and date.</p>}
            </section>
            <section className="card p-5"><h2 className="font-semibold">Daily close</h2><p className="mt-1 text-sm text-slate-500">Record the physical closing cash and compare it with expected cash.</p>
              {currentCashClosing ? <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm"><p>Recorded by <strong>{currentCashClosing.recorder || 'Authorized user'}</strong> on {new Date(currentCashClosing.recordedAt).toLocaleString()}</p>{currentCashClosing.correctionReason && <p className="mt-2 text-xs text-slate-500">Correction: {currentCashClosing.correctionReason}</p>}</div> : <p className="mt-4 text-sm text-slate-500">No closing has been recorded for this business date.</p>}
              <button className="btn-primary mt-4" onClick={openCashForm} disabled={!cashInputsAvailable}>{currentCashClosing ? 'Correct closing' : 'Record daily closing'}</button>
            </section>
          </div>
          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4"><div><h2 className="font-semibold">Daily cash history</h2><p className="mt-1 text-xs text-slate-500">Corrections retain the previously recorded closing.</p></div>
              <div className="flex gap-2"><select className="input w-auto" value={cashHistoryBranch} onChange={(event) => setCashHistoryBranch(event.target.value)}><option value="All">All authorized branches</option>{scopedBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select><PrintButton targetId="financial-report-cash" /><button className="btn-ghost" onClick={() => downloadCsv('foodops-daily-cash.csv', cashHistoryRows.map((row) => ({ date: row.date, branch: branchName(row.branchId), opening: row.openingBalance, received: row.cashReceived, expenses: row.cashExpenses, supplierPayments: row.supplierCashPayments, expected: row.expectedClosing, actual: row.actualClosing, difference: row.difference, recordedBy: row.recorder }))) }><Download size={15} /> Export CSV</button></div>
            </div>
            <PrintReport id="financial-report-cash" showOnScreen title="Daily Cash Management" subtitle="Actual saved daily cash closings" branch={cashHistoryBranch === 'All' ? 'All authorized branches' : branchName(cashHistoryBranch)}>
              <div className="overflow-x-auto"><table className="w-full min-w-[900px]"><thead><tr>{['Date', 'Branch', 'Opening', 'Received', 'Cash expenses', 'Expected close', 'Actual close', 'Difference', 'Recorded by'].map((label) => <th className="th" key={label}>{label}</th>)}</tr></thead>
                <tbody className="divide-y divide-slate-100">{cashHistoryRows.map((row, index) => <tr key={`${row.id}-${row.recordedAt}-${index}`}><td className="td">{fmtDate(row.date)}</td><td className="td">{branchName(row.branchId)}</td><td className="td">{money(row.openingBalance)}</td><td className="td">{money(row.cashReceived)}</td><td className="td">{money(amount(row.cashExpenses) + amount(row.supplierCashPayments))}</td><td className="td">{money(row.expectedClosing)}</td><td className="td">{money(row.actualClosing)}</td><td className="td font-semibold">{money(row.difference)}</td><td className="td">{row.recorder || '—'}</td></tr>)}</tbody></table>
                {!cashHistoryRows.length && <EmptyState title="No cash closings recorded" text="Record a closing to begin the daily cash history." />}
              </div>
            </PrintReport>
          </section>
        </>
      )}

      <Modal open={!!expenseForm} onClose={() => setExpenseForm(null)} title={expenseForm?.id ? 'Edit expense' : 'Add expense'} subtitle="Saved to the branch expense database" footer={<><button className="btn-ghost" onClick={() => setExpenseForm(null)}>Cancel</button><button className="btn-primary" disabled={busy} onClick={saveExpense}>{busy ? 'Saving…' : 'Save expense'}</button></>}>
        {expenseForm && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Expense name"><input className="input" maxLength="120" value={expenseForm.name} onChange={(event) => setExpenseForm({ ...expenseForm, name: event.target.value })} /></Field>
          <Field label="Expense ID"><input className="input" value={expenseForm.id || 'Generated when saved'} disabled /></Field>
          <Field label="Branch"><select className="input" value={expenseForm.branchId} onChange={(event) => setExpenseForm({ ...expenseForm, branchId: event.target.value })}>{scopedBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field>
          <Field label="Category"><select className="input" value={expenseForm.category} onChange={(event) => setExpenseForm({ ...expenseForm, category: event.target.value })}>{expenseCategories.map((category) => <option key={category}>{category}</option>)}</select></Field>
          <Field label="Amount (₹)"><input className="input" type="number" min="0.01" step="0.01" value={expenseForm.amount} onChange={(event) => setExpenseForm({ ...expenseForm, amount: event.target.value })} /></Field>
          <Field label="Date"><input className="input" type="date" value={expenseForm.spentOn} onChange={(event) => setExpenseForm({ ...expenseForm, spentOn: event.target.value })} /></Field>
          <Field label="Payment method"><select className="input" value={expenseForm.paymentMethod} onChange={(event) => setExpenseForm({ ...expenseForm, paymentMethod: event.target.value })}>{[...PAYMENT_METHODS, 'Unspecified'].map((method) => <option key={method}>{method}</option>)}</select></Field>
          <Field label="Description" className="sm:col-span-2"><textarea className="input min-h-20" maxLength="240" value={expenseForm.description} onChange={(event) => setExpenseForm({ ...expenseForm, description: event.target.value })} /></Field>
        </div>}
      </Modal>

      <Modal open={!!taxForm} onClose={() => setTaxForm(null)} title={taxForm?.id ? 'Edit tax configuration' : 'Configure tax rates'} subtitle="Configure effective-dated rates by branch and category" footer={<><button className="btn-ghost" onClick={() => setTaxForm(null)}>Cancel</button><button className="btn-primary" onClick={saveTaxRule}>Save tax rule</button></>}>
        {taxForm && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Branch"><select className="input" value={taxForm.branchId} onChange={(event) => setTaxForm({ ...taxForm, branchId: event.target.value })}>{scopedBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field>
          <Field label="Menu category"><input className="input" list="financial-menu-categories" value={taxForm.category} onChange={(event) => setTaxForm({ ...taxForm, category: event.target.value })} /><datalist id="financial-menu-categories">{categories.map((category) => <option key={category} value={category} />)}</datalist></Field>
          <Field label="Tax regime"><select className="input" value={taxForm.regime} onChange={(event) => setTaxForm({ ...taxForm, regime: event.target.value })}><option>Intra-state</option><option>Inter-state</option></select></Field>
          <Field label="Effective from"><input className="input" type="date" value={taxForm.effectiveFrom} onChange={(event) => setTaxForm({ ...taxForm, effectiveFrom: event.target.value })} /></Field>
          {taxForm.regime === 'Intra-state' ? <>
            <Field label="CGST rate (%)"><input className="input" type="number" min="0" max="100" step="0.01" value={taxForm.cgst} onChange={(event) => setTaxForm({ ...taxForm, cgst: event.target.value })} /></Field>
            <Field label="SGST rate (%)"><input className="input" type="number" min="0" max="100" step="0.01" value={taxForm.sgst} onChange={(event) => setTaxForm({ ...taxForm, sgst: event.target.value })} /></Field>
          </> : <Field label="IGST rate (%)"><input className="input" type="number" min="0" max="100" step="0.01" value={taxForm.igst} onChange={(event) => setTaxForm({ ...taxForm, igst: event.target.value })} /></Field>}
          <p className="text-xs text-slate-500 sm:col-span-2">Set rates only after confirming the applicable tax treatment. Rules do not alter historical order records; the effective date is used for report calculations.</p>
        </div>}
      </Modal>

      <Modal open={!!cashForm} onClose={() => setCashForm(null)} title={currentCashClosing ? 'Correct daily cash closing' : 'Record daily cash closing'} subtitle={`${branchName(cashBranchId)} · ${fmtDate(cashDate)}`} footer={<><button className="btn-ghost" onClick={() => setCashForm(null)}>Cancel</button><button className="btn-primary" onClick={saveCashClosing}>Continue</button></>}>
        {cashForm && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Opening cash balance (₹)"><input className="input" type="number" min="0" step="0.01" value={cashForm.openingBalance} onChange={(event) => setCashForm({ ...cashForm, openingBalance: event.target.value })} /></Field>
          <Field label="Actual closing cash (₹)"><input className="input" type="number" min="0" step="0.01" value={cashForm.actualClosing} onChange={(event) => setCashForm({ ...cashForm, actualClosing: event.target.value })} /></Field>
          <div className="rounded-lg bg-slate-50 p-3 text-sm sm:col-span-2"><div className="flex justify-between"><span>Expected closing</span><strong>{money(amount(cashForm.openingBalance) + cashSales - cashOutflow)}</strong></div><div className="mt-1 flex justify-between"><span>Difference</span><strong>{money(amount(cashForm.actualClosing) - (amount(cashForm.openingBalance) + cashSales - cashOutflow))}</strong></div></div>
          {currentCashClosing && <Field label="Correction reason" className="sm:col-span-2"><textarea className="input min-h-20" maxLength="240" value={cashForm.correctionReason} onChange={(event) => setCashForm({ ...cashForm, correctionReason: event.target.value })} /></Field>}
        </div>}
      </Modal>

      <ConfirmDialog open={Boolean(confirmAction?.expense)} title="Delete expense?" message="This will permanently remove the expense record from the branch database." confirmText={busy ? 'Deleting…' : 'Delete expense'} onCancel={() => !busy && setConfirmAction(null)} onConfirm={deleteExpense} />
      <ConfirmDialog open={Boolean(confirmAction?.taxRule)} title="Delete tax rule?" message="This removes the tax configuration. Existing order tax values will not be changed." confirmText="Delete rule" onCancel={() => setConfirmAction(null)} onConfirm={() => {
        const rules = (financial.taxRules || []).filter((rule) => rule.id !== confirmAction.taxRule.id);
        if (persistFinancial({ ...financial, taxRules: rules })) { setConfirmAction(null); toast.success('Tax rule deleted.'); }
      }} />
      <ConfirmDialog open={Boolean(confirmAction?.cash)} title={currentCashClosing ? 'Confirm cash correction' : 'Confirm daily cash closing'} message={currentCashClosing ? `This correction will be saved with a copy of the previous close in history. Expected closing is ${money(amount(cashForm?.openingBalance) + cashSales - cashOutflow)}.` : `Record this daily close? Expected closing cash is ${money(amount(cashForm?.openingBalance) + cashSales - cashOutflow)}.`} confirmText="Confirm closing" onCancel={() => setConfirmAction(null)} onConfirm={confirmCashClosing} />
    </>
  );
}

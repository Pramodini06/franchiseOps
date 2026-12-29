import { useState } from 'react';

export function useReportDataMode(orders, branchIds, expenses = []) {
  const [choice, setChoice] = useState('auto');
  const scoped = orders.filter(o => branchIds.includes(o.branchId) && o.status === 'Completed');
  const demoCount = scoped.filter(o => o.isSample === true).length;
  const liveCount = scoped.filter(o => o.isSample !== true).length;
  const liveExpenses = expenses.some(e => branchIds.includes(e.branchId) && e.isSample !== true);
  const mode = choice === 'auto' ? (liveCount === 0 && !liveExpenses && demoCount > 0 ? 'demo' : 'live') : choice;
  return { mode, setMode: setChoice, demoCount, liveCount };
}

export function ReportDataMode({ mode, setMode, demoCount, liveCount }) {
  return <div className="card mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
    <div><p className="font-semibold">Record source</p>
      <p className="text-xs text-slate-500">{mode === 'demo'
        ? 'Demo preview. Figures are illustrative and excluded from live reports.'
        : 'Live records. Demo orders and seeded expenses are excluded.'}</p>
    </div>
    <select aria-label="Report record source" className="input w-auto" value={mode} onChange={e => setMode(e.target.value)}>
      <option value="live">Live records ({liveCount} completed orders)</option>
      <option value="demo">Demo preview ({demoCount} completed orders)</option>
    </select>
  </div>;
}

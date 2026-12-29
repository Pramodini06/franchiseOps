import { Printer } from 'lucide-react';
import BrandLogo from './BrandLogo';

export function PrintButton({ targetId, className = 'btn-ghost', label = 'Print' }) {
  const printReport = () => {
    const report = document.getElementById(targetId);
    if (!report) {
      console.error(`Print report "${targetId}" was not found.`);
      return;
    }

    document.querySelectorAll('.print-active').forEach((element) => element.classList.remove('print-active'));
    document.querySelectorAll('.print-container, .print-hidden').forEach((element) => {
      element.classList.remove('print-container', 'print-hidden');
    });

    let current = report;
    report.classList.add('print-active');
    while (current.parentElement && current.parentElement !== document.body) {
      const parent = current.parentElement;
      parent.classList.add('print-container');
      Array.from(parent.children).forEach((sibling) => {
        if (sibling !== current) sibling.classList.add('print-hidden');
      });
      current = parent;
    }

    document.body.classList.add('printing');
    const cleanup = () => {
      document.body.classList.remove('printing');
      document.querySelectorAll('.print-active, .print-container, .print-hidden').forEach((element) => {
        element.classList.remove('print-active', 'print-container', 'print-hidden');
      });
    };
    window.addEventListener('afterprint', cleanup, { once: true });
    window.print();
  };

  return <button type="button" className={className} onClick={printReport}><Printer size={15} /> {label}</button>;
}

export function PrintReport({ id, title, subtitle, branch = 'All authorized branches', children, className = '', showOnScreen = false }) {
  const reportDate = new Date().toLocaleDateString('en-IN', { dateStyle: 'medium' });
  return (
    <section id={id} className={`${showOnScreen ? 'print-report-visible' : 'print-report'} ${className}`} aria-label={`${title} report`}>
      <header className="print-report-heading">
        <BrandLogo />
        <div>
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
          <p>Branch: {branch} · Report date: {reportDate}</p>
        </div>
      </header>
      {children}
    </section>
  );
}

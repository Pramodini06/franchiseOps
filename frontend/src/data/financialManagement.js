import { DOMAINS, readBusinessRecords, writeBusinessRecords } from './businessRecords';
const STORAGE_KEY = 'foodops.financial-management.v1';
export const SUPPLIER_WORKFLOWS_KEY = 'foodops.inventory-supplier-workflows.v1';

export function readFinancialManagement() {
  try {
    const stored = readBusinessRecords(DOMAINS.financial);
    return {
      taxRules: Array.isArray(stored.taxRules) ? stored.taxRules : [],
      cashClosings: Array.isArray(stored.cashClosings) ? stored.cashClosings : [],
      cashHistory: Array.isArray(stored.cashHistory) ? stored.cashHistory : [],
      storageError: ''
    };
  } catch (error) {
    console.error('Could not read local financial settings:', error);
    return { taxRules: [], cashClosings: [], cashHistory: [], storageError: 'Saved local financial settings could not be read.' };
  }
}

export function writeFinancialManagement(data) {
  try {
    writeBusinessRecords(DOMAINS.financial, data);
  } catch (error) {
    console.error('Could not save local financial settings:', error);
    throw new Error('Could not save these local financial settings.');
  }
}

export function readVerifiedSupplierPayments() {
  const stored = readBusinessRecords(DOMAINS.inventory);
  return Array.isArray(stored.payments) ? stored.payments.filter((payment) => payment.verified) : [];
}

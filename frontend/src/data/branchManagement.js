import { DOMAINS, readBusinessRecords, writeBusinessRecords } from './businessRecords';
const STORAGE_KEY = 'foodops.branch-management.v1';
const EMPTY_STATE = {
  targets: [],
  targetHistory: [],
  audits: [],
  auditHistory: [],
  agreements: [],
  agreementHistory: [],
  managerProfiles: []
};

export function readBranchManagement() {
  try {
    const stored = readBusinessRecords(DOMAINS.branch);
    return {
      targets: Array.isArray(stored.targets) ? stored.targets : [],
      targetHistory: Array.isArray(stored.targetHistory) ? stored.targetHistory : [],
      audits: Array.isArray(stored.audits) ? stored.audits : [],
      auditHistory: Array.isArray(stored.auditHistory) ? stored.auditHistory : [],
      agreements: Array.isArray(stored.agreements) ? stored.agreements : [],
      agreementHistory: Array.isArray(stored.agreementHistory) ? stored.agreementHistory : [],
      managerProfiles: Array.isArray(stored.managerProfiles) ? stored.managerProfiles : [],
      storageError: ''
    };
  } catch (error) {
    console.error('Could not read local branch management records:', error);
    return { ...EMPTY_STATE, storageError: 'Saved branch-management records could not be read.' };
  }
}

export function writeBranchManagement(data) {
  try {
    const records = Object.fromEntries(
      Object.keys(EMPTY_STATE).map((key) => [key, Array.isArray(data[key]) ? data[key] : []])
    );
    writeBusinessRecords(DOMAINS.branch, records);
  } catch (error) {
    console.error('Could not save local branch management records:', error);
    throw new Error('Could not save these browser-local branch records.');
  }
}

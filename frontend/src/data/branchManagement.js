const STORAGE_KEY = 'foodops.branch-management.v1';
const EMPTY_STATE = {
  targets: [],
  targetHistory: [],
  audits: [],
  auditHistory: [],
  agreements: [],
  agreementHistory: []
};

export function readBranchManagement() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      targets: Array.isArray(stored.targets) ? stored.targets : [],
      targetHistory: Array.isArray(stored.targetHistory) ? stored.targetHistory : [],
      audits: Array.isArray(stored.audits) ? stored.audits : [],
      auditHistory: Array.isArray(stored.auditHistory) ? stored.auditHistory : [],
      agreements: Array.isArray(stored.agreements) ? stored.agreements : [],
      agreementHistory: Array.isArray(stored.agreementHistory) ? stored.agreementHistory : [],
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch (error) {
    console.error('Could not save local branch management records:', error);
    throw new Error('Could not save these browser-local branch records.');
  }
}

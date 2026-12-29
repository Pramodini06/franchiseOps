import { DOMAINS, readBusinessRecords, writeBusinessRecords } from './businessRecords';
export const RESTAURANT_OPERATIONS_KEY = 'foodops.restaurant-operations.v1';

export function readRestaurantOperations() {
  const empty = {
    tables: [],
    tablesConfigured: false,
    reservations: [],
    reservationHistory: [],
    preparation: {},
    recipeMeta: {},
    menuAvailabilityHistory: []
  };
  try {
    const saved = readBusinessRecords(DOMAINS.operations);
    return {
      ...empty,
      ...saved,
      tables: Array.isArray(saved.tables) ? saved.tables : [],
      tablesConfigured: saved.tablesConfigured === true,
      reservations: Array.isArray(saved.reservations) ? saved.reservations : [],
      reservationHistory: Array.isArray(saved.reservationHistory) ? saved.reservationHistory : [],
      preparation: saved.preparation && typeof saved.preparation === 'object' ? saved.preparation : {},
      recipeMeta: saved.recipeMeta && typeof saved.recipeMeta === 'object' ? saved.recipeMeta : {},
      menuAvailabilityHistory: Array.isArray(saved.menuAvailabilityHistory) ? saved.menuAvailabilityHistory : []
    };
  } catch (error) {
    console.error('Could not read restaurant operations data:', error);
    return empty;
  }
}

export function writeRestaurantOperations(data) {
  writeBusinessRecords(DOMAINS.operations, data);
}

export function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function makeLocalId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

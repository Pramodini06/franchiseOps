import { makeLocalId } from './restaurantOperations';

export const CUSTOMER_MANAGEMENT_KEY = 'foodops.customer-management.v1';

const INITIAL_PLANS = [
  { id: 'basic', name: 'Basic', price: 0, validityDays: 365, benefits: 'Earn 1 point per ₹100 spent' },
  { id: 'silver', name: 'Silver', price: 499, validityDays: 365, benefits: '5% off · priority support · birthday reward' },
  { id: 'gold', name: 'Gold', price: 999, validityDays: 365, benefits: '10% off · priority support · free delivery' },
  { id: 'premium', name: 'Premium', price: 1999, validityDays: 365, benefits: '15% off · exclusive tastings · free delivery' }
];

const INITIAL_COMPLAINTS = [
  {
    id: 'CMP-2048', customer: 'Sneha Hegde', phone: '9845000001', branchId: 'b5',
    category: 'Delivery', subject: 'Order arrived later than expected',
    details: 'The delivery arrived 35 minutes after the estimated time.',
    status: 'In Progress', assignee: 'Branch Manager', response: '', resolution: '',
    createdAt: '2026-11-18T12:15:00.000Z', history: [{ action: 'Complaint received', at: '2026-11-18T12:15:00.000Z', by: 'System' }]
  },
  {
    id: 'CMP-2047', customer: 'Kiran Naik', phone: '9845000002', branchId: 'b5',
    category: 'Food quality', subject: 'Meal was not served warm',
    details: 'The main dish was cold when the order was opened.',
    status: 'Resolved', assignee: 'Kitchen Lead', response: 'We are sorry about your experience.', resolution: 'Reviewed hot-hold checks with the kitchen team.',
    createdAt: '2026-11-16T18:40:00.000Z', history: [{ action: 'Complaint received', at: '2026-11-16T18:40:00.000Z', by: 'System' }]
  }
];

const emptyData = () => ({
  profiles: {},
  profileHistory: [],
  loyaltyTransactions: [],
  plans: INITIAL_PLANS.map((plan) => ({ ...plan })),
  memberships: [],
  complaints: INITIAL_COMPLAINTS.map((complaint) => ({ ...complaint, history: [...complaint.history] })),
  feedbackResponses: {},
  feedbackItems: {}
});

export function readCustomerManagement() {
  try {
    const saved = JSON.parse(localStorage.getItem(CUSTOMER_MANAGEMENT_KEY) || '{}');
    const empty = emptyData();
    return {
      ...empty,
      ...saved,
      profiles: saved.profiles && typeof saved.profiles === 'object' ? saved.profiles : {},
      profileHistory: Array.isArray(saved.profileHistory) ? saved.profileHistory : [],
      loyaltyTransactions: Array.isArray(saved.loyaltyTransactions) ? saved.loyaltyTransactions : [],
      plans: Array.isArray(saved.plans) ? saved.plans : empty.plans,
      memberships: Array.isArray(saved.memberships) ? saved.memberships : [],
      complaints: Array.isArray(saved.complaints) ? saved.complaints : empty.complaints,
      feedbackResponses: saved.feedbackResponses && typeof saved.feedbackResponses === 'object' ? saved.feedbackResponses : {},
      feedbackItems: saved.feedbackItems && typeof saved.feedbackItems === 'object' ? saved.feedbackItems : {}
    };
  } catch (error) {
    console.error('Could not read customer management data:', error);
    return emptyData();
  }
}

export function writeCustomerManagement(data) {
  localStorage.setItem(CUSTOMER_MANAGEMENT_KEY, JSON.stringify(data));
}

export function createCustomerEvent(action, by) {
  return { id: makeLocalId('customer-event'), action, by, at: new Date().toISOString() };
}

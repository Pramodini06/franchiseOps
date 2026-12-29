export const NAV_ITEMS = [
  { key: 'dashboard', label: 'Dashboard', path: '/dashboard', icon: 'LayoutDashboard', section: 'Overview' },
  {
    key: 'branch-management-group', label: 'Branch Management', icon: 'Store', section: 'Operations',
    children: [
      { key: 'branches', id: 'branch-directory', label: 'Branch Directory', path: '/branches', icon: 'Store' },
      { key: 'branch-performance', id: 'branch-performance', label: 'Performance Comparison', path: '/branch-management', search: { tab: 'performance' }, icon: 'BarChart3' },
      { key: 'branch-targets', id: 'branch-targets', label: 'Branch Targets', path: '/branch-management', search: { tab: 'targets' }, icon: 'Target' },
      { key: 'branch-audits', id: 'branch-audits', label: 'Branch Audits', path: '/branch-management', search: { tab: 'audits' }, icon: 'ClipboardCheck' },
      { key: 'branch-agreements', id: 'branch-agreements', label: 'Franchise Agreements', path: '/branch-management', search: { tab: 'agreements' }, icon: 'FileText' }
    ]
  },
  { key: 'menu', label: 'Menu Management', path: '/menu', excludeSearch: { view: 'availability' }, icon: 'UtensilsCrossed', section: 'Operations' },
  { key: 'orders', label: 'Order Management', path: '/orders', excludeSearch: { mode: 'kitchen' }, icon: 'ShoppingBag', section: 'Operations' },
  {
    key: 'customer-management-group', label: 'Customer Management', icon: 'ContactRound', section: 'People Management',
    children: [
      { key: 'customers', id: 'customer-profiles', label: 'Customer Profiles', path: '/customer-profiles', icon: 'ContactRound' },
      { key: 'customers', id: 'customer-feedback', label: 'Feedback & Reviews', path: '/customer-feedback', icon: 'Star' },
      { key: 'customers', id: 'customer-loyalty', label: 'Loyalty Program', path: '/customer-loyalty', icon: 'Award' },
      { key: 'customers', id: 'customer-memberships', label: 'Memberships', path: '/customer-memberships', icon: 'Crown' },
      { key: 'customers', id: 'customer-complaints', label: 'Complaints', path: '/customer-complaints', icon: 'MessageSquareWarning' }
    ]
  },
  {
    key: 'inventory-supplier-group', label: 'Inventory and Supplier Management', icon: 'Boxes', section: 'Operations',
    children: [
      { key: 'inventory', id: 'stock-management', label: 'Stock Management', path: '/inventory', icon: 'Boxes' },
      { key: 'supply', id: 'suppliers', label: 'Supplier Management', path: '/inventory-management', search: { tab: 'suppliers' }, icon: 'Truck' },
      { key: 'supply', id: 'purchases', label: 'Purchase Orders', path: '/inventory-management', search: { tab: 'purchases' }, icon: 'ClipboardList' },
      { key: 'inventory', id: 'low-stock', label: 'Low Stock Alerts', path: '/inventory-management', search: { tab: 'low-stock' }, icon: 'BellRing' },
      { key: 'inventory', id: 'stock-adjustments', label: 'Stock Adjustments', path: '/inventory-management', search: { tab: 'adjustments' }, icon: 'ClipboardList' },
      { key: 'inventory', id: 'food-wastage', label: 'Food Wastage', path: '/inventory-management', search: { tab: 'wastage' }, icon: 'Activity' },
      { key: 'inventory', id: 'inventory-valuation', label: 'Inventory Valuation', path: '/inventory-management', search: { tab: 'valuation' }, icon: 'BarChart3' },
      { key: 'supply', id: 'supplier-payments', label: 'Supplier Payments', path: '/inventory-management', search: { tab: 'payments' }, icon: 'Wallet' },
      { key: 'inventory', id: 'stock-transfer', label: 'Stock Transfer', path: '/inventory-management', search: { tab: 'transfers' }, icon: 'Truck' },
      { key: 'inventory', id: 'expiry-tracking', label: 'Expiry Tracking', path: '/inventory-management', search: { tab: 'expiry' }, icon: 'CalendarDays' },
      { key: 'inventory', id: 'stock-history', label: 'Stock History', path: '/inventory-management', search: { tab: 'history' }, icon: 'Clock' }
    ]
  },
  {
    key: 'staff-group', label: 'Staff Management', staffLabel: 'My Work', icon: 'Users', section: 'People Management', staffSection: 'My Work',
    children: [
      { key: 'staff', id: 'staff-directory', label: 'Staff Directory', staffLabel: 'My Profile', path: '/staff', icon: 'Users' },
      { key: 'attendance', id: 'attendance', label: 'Attendance', staffLabel: 'My Attendance', path: '/attendance', excludeSearch: { history: '1' }, icon: 'CalendarDays' },
      { key: 'shifts', id: 'shifts', label: 'Shift Management', staffLabel: 'My Shift Schedule', path: '/shifts', icon: 'CalendarClock' },
      { key: 'leaves', id: 'leaves', label: 'Leave Management', staffLabel: 'My Leave Requests', path: '/leaves', icon: 'CalendarDays' },
      { key: 'attendance', id: 'attendance-history', label: 'Attendance History', staffLabel: 'My Attendance History', path: '/attendance', search: { history: '1' }, icon: 'ClipboardList' },
      { key: 'attendance-reports', id: 'attendance-reports', label: 'Attendance Reports', path: '/attendance-reports', icon: 'ClipboardList' },
      { key: 'staff-performance', id: 'staff-performance', label: 'Staff Performance', path: '/staff-performance', icon: 'BarChart3' },
      { key: 'payroll', id: 'payroll', label: 'Payroll', path: '/payroll', icon: 'Wallet' }
    ]
  },
  {
    key: 'restaurant-group', label: 'Restaurant Operations', icon: 'ChefHat', section: 'Restaurant Operations',
    children: [
      { key: 'reservations', id: 'reservations', label: 'Table Reservations', path: '/reservations', icon: 'CalendarDays' },
      { key: 'prep-time', id: 'food-preparation', label: 'Food Preparation Time', path: '/food-preparation', icon: 'Clock' },
      { key: 'recipe-view', id: 'recipes', label: 'Recipe Management', path: '/supply', search: { tab: 'recipes' }, icon: 'UtensilsCrossed' },
      { key: 'recipe-cost', id: 'recipe-cost', label: 'Recipe Cost Calculation', path: '/recipe-cost', icon: 'BarChart3' },
      { key: 'menu', id: 'menu-availability', label: 'Menu Availability', path: '/menu', search: { view: 'availability' }, icon: 'UtensilsCrossed' }
    ]
  },
  {
    key: 'finance-group', label: 'Financial Management', icon: 'Receipt', section: 'Financial Management',
    children: [
      { key: 'financial', id: 'expenses', label: 'Expense Management', path: '/financial-management', search: { tab: 'expenses' }, icon: 'Receipt' },
      { key: 'financial', id: 'profit-loss', label: 'Profit and Loss Reports', path: '/financial-management', search: { tab: 'profit-loss' }, icon: 'BarChart3' },
      { key: 'financial', id: 'tax-management', label: 'Tax Management', path: '/financial-management', search: { tab: 'tax' }, icon: 'Calculator' },
      { key: 'financial', id: 'branch-financial-reports', label: 'Branch-wise Financial Reports', path: '/financial-management', search: { tab: 'branches' }, icon: 'Store' },
      { key: 'financial', id: 'daily-cash-management', label: 'Daily Cash Management', path: '/financial-management', search: { tab: 'cash' }, icon: 'Wallet' }
    ]
  },
  { key: 'analytics', label: 'Analytics', path: '/analytics', icon: 'BarChart3', section: 'Insights' },
  { key: 'assistant', label: 'AI Assistant', path: '/assistant', icon: 'MessageCircle', section: 'Insights' },
  { key: 'monitoring', label: 'AI Monitoring', path: '/monitoring', icon: 'Activity', section: 'Insights' },
  { key: 'users', label: 'User Accounts', path: '/users', icon: 'Users', section: 'System' },
  { key: 'settings', label: 'Settings', path: '/settings', icon: 'Settings', section: 'System' }
];

const ALL = [
  'dashboard', 'branches', 'menu', 'orders', 'inventory', 'supply', 'staff', 'attendance',
  'shifts', 'leaves', 'attendance-reports', 'staff-performance', 'payroll', 'users',
  'analytics', 'assistant', 'monitoring', 'settings', 'reservations', 'prep-time', 'recipe-cost', 'recipe-view', 'financial',
  'branch-performance', 'branch-targets', 'branch-audits', 'branch-agreements', 'customers'
];
const OWNER_NAV = ALL.filter((key) => !['users', 'monitoring'].includes(key));

// Route visibility complements backend authorization; it is not a substitute for it.
export const ROLES = {
  super_admin: { label: 'Super Admin', tagline: 'All franchise outlets & platform control', user: { name: 'Rohan Mehta', email: 'admin@franchiseops.ai', title: 'Platform Super Admin' }, nav: ALL, scope: 'all', canManageBranches: true, canManageUsers: true, canManageStaff: true, canManageAttendance: true, canManageInventory: true, canEditMenu: true },
  franchise_owner: { label: 'Franchise Owner', tagline: 'Assigned franchise outlets', user: { name: 'Ananya Rao', email: 'owner@franchiseops.ai', title: 'Franchise Owner' }, nav: OWNER_NAV, scope: 'assigned', canManageBranches: true, canManageUsers: false, canManageStaff: true, canManageAttendance: true, canManageInventory: true, canEditMenu: true },
  branch_manager: { label: 'Branch Manager', tagline: 'Hubballi Gokul Road outlet', user: { name: 'Suresh Kulkarni', email: 'manager@franchiseops.ai', title: 'Manager · Hubballi Gokul Road' }, nav: ['dashboard', 'menu', 'orders', 'customers', 'inventory', 'supply', 'staff', 'attendance', 'shifts', 'leaves', 'attendance-reports', 'staff-performance', 'analytics', 'assistant', 'settings', 'reservations', 'prep-time', 'recipe-cost', 'recipe-view', 'financial', 'branch-performance', 'branch-targets', 'branch-audits'], scope: ['b5'], canManageBranches: false, canManageUsers: false, canManageStaff: true, canManageAttendance: true, canManageInventory: true, canEditMenu: true },
  staff: { label: 'Staff', tagline: 'Counter & kitchen operations', user: { name: 'Priya Naik', email: 'staff@franchiseops.ai', title: 'Counter Staff · Hubballi' }, nav: ['dashboard', 'orders', 'menu', 'prep-time', 'recipe-view', 'staff', 'attendance', 'shifts', 'leaves', 'attendance-reports', 'settings'], scope: ['b5'], canManageBranches: false, canManageUsers: false, canManageStaff: false, canManageAttendance: false, canManageInventory: false, canEditMenu: false }
};

// Additional features available in the combined project.
NAV_ITEMS.push(
  { key: 'expiry', label: 'Expiry Date Tracking', path: '/expiry', icon: 'CalendarClock', section: 'Operations' },
  { key: 'payments', label: 'Payments', path: '/payments', icon: 'CreditCard', section: 'Operations' },
  { key: 'offers', label: 'Offers & Discounts', path: '/offers', icon: 'BadgePercent', section: 'Operations' },
  { key: 'customer_agent', label: 'Customer Agent', path: '/customer-agent', icon: 'MessageSquareText', section: 'Insights' },
  { key: 'performance', label: 'Performance', path: '/performance', icon: 'TrendingUp', section: 'Insights' }
);
for (const role of Object.values(ROLES)) {
  if (role.nav === ALL || role.label === 'Super Admin' || role.label === 'Franchise Owner')
    role.nav.push('expiry', 'payments', 'offers', 'customer_agent', 'performance');
  else if (role.label === 'Branch Manager') role.nav.push('expiry', 'payments', 'offers', 'customer_agent', 'performance');
  else role.nav.push('payments', 'reservations');
}

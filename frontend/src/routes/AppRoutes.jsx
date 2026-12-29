import Performance from '../pages/Performance';

import CustomerAgent from '../pages/CustomerAgent';

import Offers from '../pages/Offers';

import Payments from '../pages/Payments';

import ExpiryTracking from '../pages/ExpiryTracking';

import { Navigate, Route, Routes, useLocation, Link } from 'react-router-dom';

import { ShieldAlert } from 'lucide-react';

import { useAuth } from '../context/AuthContext';

import BusinessRecordsProvider from '../context/BusinessRecordsProvider';

import DashboardLayout from '../layouts/DashboardLayout';

import Login from '../pages/Login';

import Dashboard from '../pages/Dashboard';

import Branches from '../pages/Branches';

import Users from '../pages/Users';

import MenuManagement from '../pages/MenuManagement';

import MenuAvailability from '../pages/MenuAvailability';

import Orders from '../pages/Orders';

import Settings from '../pages/Settings';

import Assistant from '../pages/Assistant';

import Attendance from '../pages/Attendance';

import Inventory from '../pages/Inventory';

import Analytics from '../pages/Analytics';


import Supply from '../pages/Supply';

import Monitoring from '../pages/Monitoring';

import StaffManagement from '../pages/StaffManagement';

import ShiftManagement from '../pages/ShiftManagement';

import LeaveManagement from '../pages/LeaveManagement';

import AttendanceReports from '../pages/AttendanceReports';

import StaffPerformance from '../pages/StaffPerformance';

import Payroll from '../pages/Payroll';

import InventorySupplierManagement from '../pages/InventorySupplierManagement';

import Reservations from '../pages/Reservations';

import FoodPreparation from '../pages/FoodPreparation';

import RecipeCost from '../pages/RecipeCost';

import FinancialManagement from '../pages/FinancialManagement';

import BranchManagement from '../pages/BranchManagement';

import CustomerManagement from '../pages/CustomerManagement';



function Protected({ children }) {

  const { isAuthed, checking } = useAuth();

  const loc = useLocation();

  return checking ? <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Restoring secure session…</div> : isAuthed ? <BusinessRecordsProvider>{children}</BusinessRecordsProvider> : <Navigate to="/login" replace state={{ from: loc }} />;

}

function Guard({ k, any = [], children }) {

  const { role } = useAuth();

  if ((k && role.nav.includes(k)) || any.some((key) => role.nav.includes(key))) return children;

  return (

    <div className="card mx-auto mt-10 max-w-md p-8 text-center">

      <ShieldAlert className="mx-auto text-brand-600" size={36} />

      <h2 className="mt-3 text-lg font-bold">Access restricted</h2>

      <p className="mt-1 text-sm text-slate-500">The {role.label} demo role cannot open this page.</p>

      <Link to="/dashboard" className="btn-primary mt-5">Back to dashboard</Link>

    </div>

  );

}

function NotFound() {

  return (

    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 text-center">

      <p className="text-6xl font-extrabold text-brand-600">404</p>

      <p className="mt-2 text-slate-600">This page doesn’t exist.</p>

      <Link to="/dashboard" className="btn-primary mt-5">Go to dashboard</Link>

    </div>

  );

}

export default function AppRoutes() {

  const { isAuthed, checking } = useAuth();

  if (checking) return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Restoring secure session…</div>;

  return (

    <Routes>

      <Route path="/login" element={isAuthed ? <Navigate to="/dashboard" replace /> : <Login />} />

      <Route element={<Protected><DashboardLayout /></Protected>}>

        <Route index element={<Navigate to="/dashboard" replace />} />

        <Route path="dashboard" element={<Guard k="dashboard"><Dashboard /></Guard>} />

        <Route path="branches" element={<Guard k="branches"><Branches /></Guard>} />

        <Route path="branch-management" element={<Guard any={['branch-performance', 'branch-targets', 'branch-audits', 'branch-agreements']}><BranchManagement /></Guard>} />

        <Route path="users" element={<Guard k="users"><Users /></Guard>} />

        <Route path="customer-profiles" element={<Guard k="customers"><CustomerManagement section="profiles" /></Guard>} />

        <Route path="customer-feedback" element={<Guard k="customers"><CustomerManagement section="feedback" /></Guard>} />

        <Route path="customer-loyalty" element={<Guard k="customers"><CustomerManagement section="loyalty" /></Guard>} />

        <Route path="customer-memberships" element={<Guard k="customers"><CustomerManagement section="memberships" /></Guard>} />

        <Route path="customer-complaints" element={<Guard k="customers"><CustomerManagement section="complaints" /></Guard>} />

        <Route path="staff" element={<Guard k="staff"><StaffManagement /></Guard>} />

        <Route path="attendance" element={<Guard k="attendance"><Attendance /></Guard>} />

        <Route path="shifts" element={<Guard k="shifts"><ShiftManagement /></Guard>} />

        <Route path="leaves" element={<Guard k="leaves"><LeaveManagement /></Guard>} />

        <Route path="attendance-reports" element={<Guard k="attendance-reports"><AttendanceReports /></Guard>} />

        <Route path="staff-performance" element={<Guard k="staff-performance"><StaffPerformance /></Guard>} />

        <Route path="payroll" element={<Guard k="payroll"><Payroll /></Guard>} />

        <Route path="inventory" element={<Guard k="inventory"><Inventory /></Guard>} />

        <Route path="inventory-management" element={<Guard k="inventory"><InventorySupplierManagement /></Guard>} />

        <Route path="supply" element={<Guard any={['supply', 'recipe-view']}><Supply /></Guard>} />

        <Route path="analytics" element={<Guard k="analytics"><Analytics /></Guard>} />

        <Route path="alerts" element={<Navigate to="/dashboard" replace />} />

        <Route path="menu" element={<Guard k="menu"><MenuManagement /></Guard>} />

        <Route path="orders" element={<Guard k="orders"><Orders /></Guard>} />

        <Route path="reservations" element={<Guard k="reservations"><Reservations /></Guard>} />

        <Route path="food-preparation" element={<Guard k="prep-time"><FoodPreparation /></Guard>} />

        <Route path="recipe-cost" element={<Guard k="recipe-cost"><RecipeCost /></Guard>} />

        <Route path="financial-management" element={<Guard k="financial"><FinancialManagement /></Guard>} />

        <Route path="expiry" element={<Guard k="expiry"><ExpiryTracking /></Guard>} />

        <Route path="payments" element={<Guard k="payments"><Payments /></Guard>} />

        <Route path="monitoring" element={<Guard k="monitoring"><Monitoring /></Guard>} />

        <Route path="offers" element={<Guard k="offers"><Offers /></Guard>} />

        <Route path="customer-agent" element={<Guard k="customer_agent"><CustomerAgent /></Guard>} />

        <Route path="performance" element={<Guard k="performance"><Performance /></Guard>} />

        <Route path="assistant" element={<Guard k="assistant"><Assistant /></Guard>} />

        <Route path="settings" element={<Guard k="settings"><Settings /></Guard>} />

      </Route>

      <Route path="*" element={<NotFound />} />

    </Routes>

  );

}


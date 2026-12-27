<<<<<<< HEAD
import { NavLink, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Store, Users, UtensilsCrossed, ShoppingBag, Settings, LogOut, X, MessageCircle, Boxes, CalendarDays, BarChart3, BellRing } from 'lucide-react';
=======
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Store, Users, UtensilsCrossed, ShoppingBag, Settings, LogOut, X, MessageCircle, Boxes, CalendarDays, CalendarClock, ClipboardList, BarChart3, BellRing, Truck, Activity, Wallet, ChevronDown, ChefHat, Receipt, ArrowLeftRight, Clock, Calculator, Target, ClipboardCheck, FileText, ContactRound, Star, Award, Crown, MessageSquareWarning } from 'lucide-react';
>>>>>>> 6ec5001 (Updated project files)
import { NAV_ITEMS } from '../../data/roles';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import BrandLogo from '../ui/BrandLogo';

<<<<<<< HEAD
const ICONS = { LayoutDashboard, Store, Users, UtensilsCrossed, ShoppingBag, Settings, MessageCircle, Boxes, CalendarDays, BarChart3, BellRing };
const SECTIONS = ['Overview', 'Operations', 'People', 'Insights', 'System'];
=======
const ICONS = { LayoutDashboard, Store, Users, UtensilsCrossed, ShoppingBag, Settings, MessageCircle, Boxes, CalendarDays, CalendarClock, ClipboardList, BarChart3, BellRing, Truck, Activity, Wallet, ChefHat, Receipt, ArrowLeftRight, Clock, Calculator, Target, ClipboardCheck, FileText, ContactRound, Star, Award, Crown, MessageSquareWarning };
const SECTIONS = ['Overview', 'Operations', 'People Management', 'My Work', 'Restaurant Operations', 'Financial Management', 'Insights', 'System'];
>>>>>>> 6ec5001 (Updated project files)

export default function Sidebar({ collapsed, mobileOpen, onClose }) {
  const { role, roleKey, user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [expanded, setExpanded] = useState({});
  const items = NAV_ITEMS.flatMap((item) => {
    if (!item.children) return role.nav.includes(item.key) && !(roleKey === 'staff' && item.staffHidden)
      ? [{
        ...item,
        label: roleKey === 'staff' ? item.staffLabel || item.label : item.label,
        section: roleKey === 'staff' ? item.staffSection || item.section : item.section
      }]
      : [];
    const children = item.children
      .filter((child) => role.nav.includes(child.key) && (!child.staffOnly || roleKey === 'staff'))
      .map((child) => ({ ...child, label: roleKey === 'staff' ? child.staffLabel || child.label : child.label }));
    if (!children.length) return [];
    return [{
      ...item,
      label: roleKey === 'staff' ? item.staffLabel || item.label : item.label,
      section: roleKey === 'staff' ? item.staffSection || item.section : item.section,
      children
    }];
  });
  const hide = collapsed ? 'lg:hidden' : '';
  const initials = user.name.split(' ').map((s) => s[0]).join('');
  const handleLogout = () => { logout(); toast.info('You have been logged out.'); navigate('/login'); };
  const itemIsActive = (item) => {
    if (location.pathname !== item.path) return false;
    const params = new URLSearchParams(location.search);
    if (item.excludeSearch && Object.entries(item.excludeSearch).every(([key, value]) => params.get(key) === value)) return false;
    return !item.search || Object.entries(item.search).every(([key, value]) => params.get(key) === value);
  };
  const activeGroupKey = items.find((item) => item.children?.some(itemIsActive))?.key;

  useEffect(() => {
    if (!activeGroupKey) return;
    setExpanded((current) => current[activeGroupKey] ? current : { ...current, [activeGroupKey]: true });
  }, [activeGroupKey, location.pathname, location.search, roleKey]);

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-40 bg-ink-900/40 backdrop-blur-[2px] lg:hidden" onClick={onClose} />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-white/5 bg-ink-900 text-slate-300 transition-all duration-300 ${collapsed ? 'lg:w-20' : 'lg:w-64'} ${mobileOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
        <div className="flex h-[76px] items-center justify-between border-b border-white/10 px-4">
          <BrandLogo light compact={collapsed} />
          <button aria-label="Close navigation" className="icon-btn text-slate-400 hover:bg-white/10 hover:text-white lg:hidden" onClick={onClose}><X size={20} /></button>
        </div>

        <nav aria-label="Main navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-5">
          {SECTIONS.map((section) => {
            const sectionItems = items.filter((n) => n.section === section);
            if (!sectionItems.length) return null;
            return (
              <div key={section}>
                <p className={`mb-2 px-3 text-[10px] font-semibold uppercase tracking-[.16em] text-slate-500 ${hide}`}>{section}</p>
                <div className="space-y-1">
                  {sectionItems.map((n) => {
                    const Icon = ICONS[n.icon];
                    if (n.children) {
                      const isOpen = !!expanded[n.key];
                      const isParentActive = n.children.some(itemIsActive);
                      return (
                        <div key={n.key}>
                          <button type="button" title={n.label} aria-expanded={isOpen} aria-controls={`sidebar-${n.key}`}
                            onClick={() => setExpanded((current) => ({ ...current, [n.key]: !current[n.key] }))}
                            className={`group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium transition ${collapsed ? 'lg:justify-center' : ''} ${isParentActive ? 'bg-white/10 text-white ring-1 ring-inset ring-white/10' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
                            <Icon size={18} className="shrink-0" /><span className={`min-w-0 flex-1 truncate ${hide}`}>{n.label}</span>
                            <ChevronDown size={15} className={`shrink-0 transition-transform ${isOpen ? '' : '-rotate-90'} ${hide}`} />
                          </button>
                          {isOpen && <div id={`sidebar-${n.key}`} className={`mt-1 space-y-1 ${collapsed ? 'lg:ml-0' : 'ml-3 border-l border-white/10 pl-2'}`}>
                            {n.children.map((child) => {
                              const ChildIcon = ICONS[child.icon];
                              const isActive = itemIsActive(child);
                              const search = child.search
                                ? `?${new URLSearchParams(child.search).toString()}`
                                : '';
                              return <Link key={child.id || child.key} to={`${child.path}${search}`} title={child.label} aria-current={isActive ? 'page' : undefined} onClick={onClose}
                                className={`group flex items-center gap-3 rounded-lg px-3 py-2 text-[12px] font-medium transition ${collapsed ? 'lg:justify-center' : ''} ${isActive ? 'bg-white/10 text-white ring-1 ring-inset ring-white/10' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
                                <ChildIcon size={16} className="shrink-0" /><span className={hide}>{child.label}</span>
                              </Link>;
                            })}
                          </div>}
                        </div>
                      );
                    }
                    const isActive = itemIsActive(n);
                    return (
                      <Link key={n.key} to={n.path} title={n.label} aria-current={isActive ? 'page' : undefined} onClick={onClose}
                        className={`group flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition ${collapsed ? 'lg:justify-center' : ''} ${isActive ? 'bg-white/10 text-white ring-1 ring-inset ring-white/10' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
                        <Icon size={18} className="shrink-0" /><span className={hide}>{n.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-3">
          <div className={`mb-2 flex items-center gap-3 rounded-lg bg-white/5 p-2.5 ${collapsed ? 'lg:justify-center' : ''}`}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-700 text-xs font-semibold text-white">{initials}</div>
            <div className={`min-w-0 ${hide}`}><p className="truncate text-sm font-semibold text-white">{user.name}</p><p className="truncate text-xs text-slate-400">{role.label}</p></div>
          </div>
          <button onClick={handleLogout} title="Logout" className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-400 transition hover:bg-red-500/10 hover:text-red-400 ${collapsed ? 'lg:justify-center' : ''}`}>
            <LogOut size={19} className="shrink-0" /><span className={hide}>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
}

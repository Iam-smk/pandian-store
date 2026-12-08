import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ScanBarcode,
  Package,
  Tags,
  Boxes,
  ShoppingBasket,
  Truck,
  Users,
  BookOpen,
  Wallet,
  ClipboardCheck,
  RotateCcw,
  BarChart3,
  UserCog,
  Settings,
  LogOut,
  Menu,
  X,
  ExternalLink,
  Bike,
} from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';
import { LanguageSwitch } from '@/components/common/LanguageSwitch';
import { FirebaseConfigBanner } from '@/components/common/FirebaseConfigBanner';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';

interface NavEntry {
  to: string;
  label: string;
  icon: React.ReactNode;
  permission?: string;
  roles?: string[];
  end?: boolean;
}

export const AdminLayout: React.FC = () => {
  const { profile, roleSlug, hasPermission, signOut } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems: NavEntry[] = [
    {
      to: '/admin',
      label: t.nav.dashboard,
      icon: <LayoutDashboard className="w-4 h-4" />,
      roles: ['owner', 'manager', 'billing_staff', 'inventory_staff'],
      end: true,
    },
    {
      to: '/pos',
      label: t.nav.posBilling,
      icon: <ScanBarcode className="w-4 h-4" />,
      permission: 'pos.create_bill',
    },
    {
      to: '/admin/orders',
      label: t.nav.onlineOrders,
      icon: <ClipboardCheck className="w-4 h-4" />,
      permission: 'orders.manage',
    },
    {
      to: '/delivery',
      label: t.nav.deliveryApp,
      icon: <Bike className="w-4 h-4" />,
      roles: ['owner', 'manager', 'delivery_staff'],
    },
    {
      to: '/admin/products',
      label: t.nav.products,
      icon: <Package className="w-4 h-4" />,
      roles: ['owner', 'manager', 'inventory_staff', 'billing_staff'],
    },
    {
      to: '/admin/categories',
      label: t.nav.categories,
      icon: <Tags className="w-4 h-4" />,
      permission: 'products.manage',
    },
    {
      to: '/admin/inventory',
      label: t.nav.inventory,
      icon: <Boxes className="w-4 h-4" />,
      permission: 'inventory.view',
    },
    {
      to: '/admin/purchases',
      label: t.nav.purchases,
      icon: <ShoppingBasket className="w-4 h-4" />,
      permission: 'purchases.view',
    },
    {
      to: '/admin/suppliers',
      label: t.nav.suppliers,
      icon: <Truck className="w-4 h-4" />,
      permission: 'purchases.view',
    },
    {
      to: '/admin/customers',
      label: t.nav.customers,
      icon: <Users className="w-4 h-4" />,
      roles: ['owner', 'manager', 'billing_staff'],
    },
    {
      to: '/admin/credit',
      label: t.nav.creditUdhar,
      icon: <BookOpen className="w-4 h-4" />,
      permission: 'credit.view',
    },
    {
      to: '/admin/expenses',
      label: t.nav.expenses,
      icon: <Wallet className="w-4 h-4" />,
      permission: 'expenses.manage',
    },
    {
      to: '/admin/returns',
      label: t.nav.returns,
      icon: <RotateCcw className="w-4 h-4" />,
      permission: 'returns.process',
    },
    {
      to: '/admin/reports',
      label: t.nav.reports,
      icon: <BarChart3 className="w-4 h-4" />,
      roles: ['owner', 'manager'],
    },
    {
      to: '/admin/staff',
      label: t.nav.staff,
      icon: <UserCog className="w-4 h-4" />,
      roles: ['owner'],
    },
    {
      to: '/admin/settings',
      label: t.nav.settings,
      icon: <Settings className="w-4 h-4" />,
      permission: 'settings.manage',
    },
  ];

  const visibleNav = navItems.filter((item) => {
    if (roleSlug === 'owner') return true;
    if (item.roles && (!roleSlug || !item.roles.includes(roleSlug))) return false;
    if (item.permission && !hasPermission(item.permission)) return false;
    return true;
  });

  const handleSignOut = async () => {
    await signOut();
    navigate('/staff-login');
  };

  return (
    <div className="min-h-screen flex flex-col bg-cream-100">
      <FirebaseConfigBanner />

      <div className="flex flex-1 min-h-0">
        {/* Mobile backdrop */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden no-print"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 w-64 bg-brand-900 text-brand-50 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 no-print ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex items-center justify-between px-4 py-4 border-b border-brand-800">
            <Link to="/admin" onClick={() => setSidebarOpen(false)}>
              <BrandLogo variant="sidebar" />
            </Link>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-1.5 rounded-lg hover:bg-brand-800 text-brand-200"
              aria-label="Close sidebar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto scrollbar-thin px-3 py-4 space-y-1">
            {visibleNav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-brand-700 text-white font-semibold shadow-sm'
                      : 'text-brand-100/90 hover:bg-brand-800/80 hover:text-white'
                  }`
                }
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="p-3 border-t border-brand-800 space-y-2">
            <Link
              to="/"
              className="flex items-center justify-between px-3 py-2 rounded-xl bg-brand-800/70 hover:bg-brand-800 text-xs font-semibold text-brand-100 transition-colors"
            >
              <span>Customer Storefront</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-red-200 hover:bg-red-950/40 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>{t.nav.signOut}</span>
            </button>
          </div>
        </aside>

        {/* Main Panel */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="app-header sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-cream-300 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 no-print">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-cream-100"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">
                  {profile?.role?.name ?? 'Store Staff'}
                </p>
                <p className="text-sm font-bold text-slate-900 truncate">
                  {profile?.full_name ?? 'Pandian Store Team'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {hasPermission('pos.create_bill') && (
                <Link
                  to="/pos"
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-700 hover:bg-brand-800 text-white px-3.5 py-2 text-xs sm:text-sm font-semibold shadow-sm transition-colors"
                >
                  <ScanBarcode className="w-4 h-4" />
                  <span className="hidden sm:inline">{t.nav.posBilling}</span>
                </Link>
              )}
              <LanguageSwitch />
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
};

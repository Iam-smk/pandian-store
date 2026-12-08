import React from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  Home,
  ShoppingBag,
  ShoppingCart,
  ClipboardList,
  User,
  MapPin,
  Phone,
  Store,
  Clock,
} from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';
import { LanguageSwitch } from '@/components/common/LanguageSwitch';
import { FirebaseConfigBanner } from '@/components/common/FirebaseConfigBanner';
import { useLanguage } from '@/contexts/LanguageContext';
import { useCart } from '@/contexts/CartContext';
import { useAuth } from '@/contexts/AuthContext';
import { useStoreSettings } from '@/contexts/StoreSettingsContext';

export const StorefrontLayout: React.FC = () => {
  const { t } = useLanguage();
  const { itemCount } = useCart();
  const { user, isStaffUser } = useAuth();
  const { settings } = useStoreSettings();

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-2 rounded-xl text-sm font-semibold transition-colors ${
      isActive
        ? 'bg-brand-700 text-white shadow-sm'
        : 'text-slate-700 hover:bg-cream-200/70 hover:text-brand-900'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-cream-100 pb-20 md:pb-0">
      <FirebaseConfigBanner />

      {/* Top Store Info Strip */}
      <div className="bg-brand-900 text-brand-50 text-xs py-2 px-4 no-print">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <MapPin className="w-3.5 h-3.5 text-harvest-500" />
              {settings.address}, {settings.city} - {settings.pincode}
            </span>
            {settings.phone && (
              <a
                href={`tel:${settings.phone}`}
                className="inline-flex items-center gap-1.5 hover:text-white"
              >
                <Phone className="w-3.5 h-3.5 text-brand-300" />
                {settings.phone}
              </a>
            )}
            <span className="hidden sm:inline-flex items-center gap-1.5 text-brand-200">
              <Clock className="w-3.5 h-3.5" />
              {settings.business_hours.open} – {settings.business_hours.close} ({settings.business_hours.days})
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to={isStaffUser ? '/admin' : '/staff-login'}
              className="inline-flex items-center gap-1 text-brand-200 hover:text-white font-semibold"
            >
              <Store className="w-3.5 h-3.5" />
              {t.nav.staffPortal}
            </Link>
          </div>
        </div>
      </div>

      {/* Main Header */}
      <header className="app-header sticky top-0 z-30 bg-cream-50/95 backdrop-blur border-b border-cream-300/80 shadow-sm no-print">
        <div className="max-w-7xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
          <Link to="/" className="shrink-0">
            <BrandLogo variant="compact" />
          </Link>

          <nav className="hidden md:flex items-center gap-1.5" aria-label="Customer navigation">
            <NavLink to="/" end className={navLinkClass}>
              {t.nav.shopHome}
            </NavLink>
            <NavLink to="/shop" className={navLinkClass}>
              {t.nav.catalogue}
            </NavLink>
            <NavLink to="/account" className={navLinkClass}>
              {t.nav.myOrders}
            </NavLink>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <LanguageSwitch />

            <Link
              to="/cart"
              className="relative inline-flex items-center gap-2 rounded-xl bg-brand-700 hover:bg-brand-800 text-white px-3.5 py-2 text-sm font-semibold shadow-sm transition-colors"
            >
              <ShoppingCart className="w-4 h-4" />
              <span className="hidden sm:inline">{t.nav.cart}</span>
              {itemCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-harvest-500 text-white text-[11px] font-bold">
                  {itemCount}
                </span>
              )}
            </Link>

            <Link
              to={user ? '/account' : '/login'}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-cream-300 bg-white hover:bg-cream-100 px-3 py-2 text-sm font-semibold text-slate-700 transition-colors"
            >
              <User className="w-4 h-4 text-brand-700" />
              <span>{user ? t.nav.account : t.nav.signIn}</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="bg-brand-950 text-brand-100 py-10 px-4 mt-12 no-print">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8">
          <div>
            <h3 className="text-lg font-extrabold text-white">{settings.store_name}</h3>
            <p className="text-xs text-brand-300 mt-1">{settings.tagline}</p>
            <p className="text-sm text-brand-200 mt-3">{t.storefront.noFruitsNotice}</p>
          </div>

          <div>
            <h4 className="text-sm font-bold text-white uppercase tracking-wider mb-2">
              {t.common.location}
            </h4>
            <p className="text-sm text-brand-200">
              {settings.address}, {settings.city}, {settings.state} - {settings.pincode}
            </p>
            {settings.phone && <p className="text-sm text-brand-200 mt-1">Ph: {settings.phone}</p>}
            {settings.email && <p className="text-sm text-brand-200">{settings.email}</p>}
          </div>

          <div>
            <h4 className="text-sm font-bold text-white uppercase tracking-wider mb-2">
              Quick Links
            </h4>
            <ul className="space-y-1.5 text-sm text-brand-200">
              <li>
                <Link to="/shop" className="hover:text-white">
                  {t.nav.catalogue}
                </Link>
              </li>
              <li>
                <Link to="/account" className="hover:text-white">
                  {t.nav.myOrders}
                </Link>
              </li>
              <li>
                <Link to="/staff-login" className="hover:text-white">
                  {t.nav.staffPortal}
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="max-w-7xl mx-auto border-t border-brand-900 mt-8 pt-4 text-xs text-brand-300 flex flex-wrap justify-between gap-2">
          <span>© {new Date().getFullYear()} {settings.store_name}, Sivakasi</span>
          <span>Freshness • Quality • Always Near You</span>
        </div>
      </footer>

      {/* Mobile Bottom Nav */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-cream-300 px-2 py-1.5 grid grid-cols-5 gap-1 no-print"
        aria-label="Mobile navigation"
      >
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            `flex flex-col items-center justify-center py-1 rounded-xl text-[11px] font-semibold ${
              isActive ? 'text-brand-700 bg-brand-50' : 'text-slate-500'
            }`
          }
        >
          <Home className="w-5 h-5 mb-0.5" />
          <span>{t.nav.shopHome}</span>
        </NavLink>
        <NavLink
          to="/shop"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center py-1 rounded-xl text-[11px] font-semibold ${
              isActive ? 'text-brand-700 bg-brand-50' : 'text-slate-500'
            }`
          }
        >
          <ShoppingBag className="w-5 h-5 mb-0.5" />
          <span>{t.nav.catalogue}</span>
        </NavLink>
        <NavLink
          to="/cart"
          className={({ isActive }) =>
            `relative flex flex-col items-center justify-center py-1 rounded-xl text-[11px] font-semibold ${
              isActive ? 'text-brand-700 bg-brand-50' : 'text-slate-500'
            }`
          }
        >
          <ShoppingCart className="w-5 h-5 mb-0.5" />
          <span>{t.nav.cart}</span>
          {itemCount > 0 && (
            <span className="absolute top-0.5 right-3 min-w-[16px] h-4 px-1 rounded-full bg-harvest-500 text-white text-[10px] font-bold flex items-center justify-center">
              {itemCount}
            </span>
          )}
        </NavLink>
        <NavLink
          to="/account"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center py-1 rounded-xl text-[11px] font-semibold ${
              isActive ? 'text-brand-700 bg-brand-50' : 'text-slate-500'
            }`
          }
        >
          <ClipboardList className="w-5 h-5 mb-0.5" />
          <span>{t.nav.myOrders}</span>
        </NavLink>
        <NavLink
          to={user ? '/account' : '/login'}
          className={({ isActive }) =>
            `flex flex-col items-center justify-center py-1 rounded-xl text-[11px] font-semibold ${
              isActive ? 'text-brand-700 bg-brand-50' : 'text-slate-500'
            }`
          }
        >
          <User className="w-5 h-5 mb-0.5" />
          <span>{user ? t.nav.account : t.nav.signIn}</span>
        </NavLink>
      </nav>
    </div>
  );
};

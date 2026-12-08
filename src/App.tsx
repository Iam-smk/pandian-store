import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { StoreSettingsProvider } from '@/contexts/StoreSettingsContext';
import { AuthProvider } from '@/contexts/AuthContext';
import { CartProvider } from '@/contexts/CartContext';
import { ProtectedRoute } from '@/components/common/ProtectedRoute';

// Layouts
import { StorefrontLayout } from '@/layouts/StorefrontLayout';
import { AdminLayout } from '@/layouts/AdminLayout';

// Storefront & Customer Pages
import { HomePage } from '@/pages/storefront/HomePage';
import { CataloguePage } from '@/pages/storefront/CataloguePage';
import { CartPage } from '@/pages/checkout/CartPage';
import { CheckoutPage } from '@/pages/checkout/CheckoutPage';
import { CustomerAuthPage, StaffLoginPage } from '@/pages/account/AuthPages';
import { CustomerAccountPage } from '@/pages/account/CustomerAccountPage';
import { OrderDetailPage } from '@/pages/account/OrderDetailPage';

// Store Management & POS Pages
import { DashboardPage } from '@/pages/admin/DashboardPage';
import { PosBillingPage } from '@/pages/pos/PosBillingPage';
import { ProductsPage } from '@/pages/admin/ProductsPage';
import { CategoriesPage } from '@/pages/admin/CategoriesPage';
import { InventoryPage } from '@/pages/inventory/InventoryPage';
import { PurchasesPage } from '@/pages/purchases/PurchasesPage';
import { SuppliersPage } from '@/pages/purchases/SuppliersPage';
import { CustomersPage } from '@/pages/customers/CustomersPage';
import { CreditUdharPage } from '@/pages/customers/CreditUdharPage';
import { ExpensesPage } from '@/pages/admin/ExpensesPage';
import { OrdersManagementPage } from '@/pages/admin/OrdersManagementPage';
import { ReturnsPage } from '@/pages/admin/ReturnsPage';
import { ReportsPage } from '@/pages/reports/ReportsPage';
import { StaffPage } from '@/pages/admin/StaffPage';
import { SettingsPage } from '@/pages/admin/SettingsPage';
import { DeliveryQueuePage } from '@/pages/delivery/DeliveryQueuePage';

export const AppRoutes: React.FC = () => (
  <Routes>
    {/* Module B: Customer Storefront & Local Delivery */}
    <Route element={<StorefrontLayout />}>
      <Route path="/" element={<HomePage />} />
      <Route path="/shop" element={<CataloguePage />} />
      <Route path="/cart" element={<CartPage />} />
      <Route path="/checkout" element={<CheckoutPage />} />
      <Route path="/login" element={<CustomerAuthPage initialMode="login" />} />
      <Route path="/register" element={<CustomerAuthPage initialMode="register" />} />
      <Route
        path="/account"
        element={
          <ProtectedRoute redirectTo="/login">
            <CustomerAccountPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/orders/:id"
        element={
          <ProtectedRoute redirectTo="/login">
            <OrderDetailPage />
          </ProtectedRoute>
        }
      />
    </Route>

    {/* Dedicated Staff Auth */}
    <Route path="/staff-login" element={<StaffLoginPage />} />

    {/* Full-Screen POS Billing Route */}
    <Route
      path="/pos"
      element={
        <ProtectedRoute requiredPermission="pos.create_bill" redirectTo="/staff-login">
          <PosBillingPage />
        </ProtectedRoute>
      }
    />

    {/* Module A: Store Management & Delivery */}
    <Route
      path="/admin"
      element={
        <ProtectedRoute
          allowedRoles={['owner', 'manager', 'billing_staff', 'inventory_staff']}
          redirectTo="/staff-login"
        >
          <AdminLayout />
        </ProtectedRoute>
      }
    >
      <Route index element={<DashboardPage />} />
      <Route path="products" element={<ProductsPage />} />
      <Route
        path="categories"
        element={
          <ProtectedRoute requiredPermission="products.manage" redirectTo="/staff-login">
            <CategoriesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="inventory"
        element={
          <ProtectedRoute requiredPermission="inventory.view" redirectTo="/staff-login">
            <InventoryPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="purchases"
        element={
          <ProtectedRoute requiredPermission="purchases.view" redirectTo="/staff-login">
            <PurchasesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="suppliers"
        element={
          <ProtectedRoute requiredPermission="purchases.view" redirectTo="/staff-login">
            <SuppliersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="customers"
        element={
          <ProtectedRoute
            allowedRoles={['owner', 'manager', 'billing_staff']}
            redirectTo="/staff-login"
          >
            <CustomersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="credit"
        element={
          <ProtectedRoute requiredPermission="credit.view" redirectTo="/staff-login">
            <CreditUdharPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="expenses"
        element={
          <ProtectedRoute requiredPermission="expenses.manage" redirectTo="/staff-login">
            <ExpensesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="orders"
        element={
          <ProtectedRoute requiredPermission="orders.manage" redirectTo="/staff-login">
            <OrdersManagementPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="returns"
        element={
          <ProtectedRoute requiredPermission="returns.process" redirectTo="/staff-login">
            <ReturnsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="reports"
        element={
          <ProtectedRoute allowedRoles={['owner', 'manager']} redirectTo="/staff-login">
            <ReportsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="staff"
        element={
          <ProtectedRoute allowedRoles={['owner']} redirectTo="/staff-login">
            <StaffPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="settings"
        element={
          <ProtectedRoute requiredPermission="settings.manage" redirectTo="/staff-login">
            <SettingsPage />
          </ProtectedRoute>
        }
      />
    </Route>

    {/* Mobile-First Delivery Staff Portal */}
    <Route
      path="/delivery"
      element={
        <ProtectedRoute
          allowedRoles={['owner', 'manager', 'delivery_staff']}
          redirectTo="/staff-login"
        >
          <AdminLayout />
        </ProtectedRoute>
      }
    >
      <Route index element={<DeliveryQueuePage />} />
    </Route>

    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

export function App() {
  return (
    <BrowserRouter>
      <LanguageProvider>
        <ToastProvider>
          <StoreSettingsProvider>
            <AuthProvider>
              <CartProvider>
                <AppRoutes />
              </CartProvider>
            </AuthProvider>
          </StoreSettingsProvider>
        </ToastProvider>
      </LanguageProvider>
    </BrowserRouter>
  );
}

export default App;

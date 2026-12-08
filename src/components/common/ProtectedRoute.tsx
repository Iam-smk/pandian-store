import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import type { RoleSlug } from '@/types/database';
import { SkeletonBlock } from '@/components/ui/Skeleton';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: RoleSlug[];
  requiredPermission?: string;
  redirectTo?: string;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  allowedRoles,
  requiredPermission,
  redirectTo = '/login',
}) => {
  const { user, profile, roleSlug, loading, hasPermission, isConfigured } = useAuth();
  const location = useLocation();

  if (!isConfigured) {
    return (
      <div className="max-w-2xl mx-auto my-12 p-6 rounded-2xl border border-amber-200 bg-white shadow-soft text-center">
        <ShieldAlert className="w-10 h-10 text-amber-600 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-900">Firebase Backend Not Configured</h2>
        <p className="mt-2 text-sm text-slate-600">
          Authentication and role-protected routes require valid{' '}
          <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">VITE_FIREBASE_API_KEY</code>{' '}
          and{' '}
          <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">
            VITE_FIREBASE_PROJECT_ID
          </code>{' '}
          credentials in <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">.env</code>. No simulated login bypass is permitted.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto p-6 space-y-4">
        <SkeletonBlock className="h-10 w-64" />
        <SkeletonBlock className="h-48 w-full" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to={redirectTo} state={{ from: location.pathname }} replace />;
  }

  if (profile && !profile.is_active) {
    return (
      <div className="max-w-lg mx-auto my-16 p-6 rounded-2xl bg-white border border-red-200 text-center shadow-soft">
        <ShieldAlert className="w-10 h-10 text-chili-600 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-900">Account Deactivated</h2>
        <p className="text-sm text-slate-600 mt-1">
          Your account is currently disabled. Please contact the Pandian Store owner.
        </p>
      </div>
    );
  }

  if (allowedRoles && (!roleSlug || !allowedRoles.includes(roleSlug))) {
    return (
      <div className="max-w-lg mx-auto my-16 p-6 rounded-2xl bg-white border border-amber-200 text-center shadow-soft">
        <ShieldAlert className="w-10 h-10 text-harvest-600 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-900">Access Restricted</h2>
        <p className="text-sm text-slate-600 mt-1">
          Your current role ({roleSlug ?? 'guest'}) does not have access to this module.
        </p>
      </div>
    );
  }

  if (requiredPermission && !hasPermission(requiredPermission)) {
    return (
      <div className="max-w-lg mx-auto my-16 p-6 rounded-2xl bg-white border border-amber-200 text-center shadow-soft">
        <ShieldAlert className="w-10 h-10 text-harvest-600 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-900">Permission Required</h2>
        <p className="text-sm text-slate-600 mt-1">
          You need the <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">{requiredPermission}</code>{' '}
          permission to view this section.
        </p>
      </div>
    );
  }

  return <>{children}</>;
};

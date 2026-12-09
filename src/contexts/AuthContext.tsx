import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged, signOut as firebaseSignOut, type User } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '@/lib/firebase';
import { getRoleInfo, ROLE_DEFAULT_PERMISSIONS } from '@/utils/permissions';
import type { RoleSlug, UserProfile } from '@/types/database';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  roleSlug: RoleSlug | null;
  permissions: string[];
  loading: boolean;
  isConfigured: boolean;
  isStaffUser: boolean;
  hasPermission: (code: string) => boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);

  const loadUserProfile = useCallback(async (firebaseUser: User) => {
    if (!db) return;
    const userRef = doc(db, 'users', firebaseUser.uid);
    const snap = await getDoc(userRef);

    if (!snap.exists()) {
      const syntheticPhone = firebaseUser.email?.endsWith('@phone.pandianstore.app')
        ? firebaseUser.email.slice(2, 12)
        : null;
      const publicEmail =
        firebaseUser.email && !firebaseUser.email.endsWith('@phone.pandianstore.app')
          ? firebaseUser.email
          : null;

      // Ensure every newly authenticated user gets a default customer profile document
      const defaultDoc = {
        full_name: firebaseUser.displayName || 'Pandian Customer',
        phone: firebaseUser.phoneNumber || syntheticPhone || null,
        email: publicEmail,
        role: 'customer' as RoleSlug,
        permissions: [] as string[],
        preferred_language: 'en' as const,
        avatar_url: firebaseUser.photoURL || null,
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      await setDoc(userRef, defaultDoc);
      setProfile({
        id: firebaseUser.uid,
        full_name: defaultDoc.full_name,
        phone: defaultDoc.phone,
        email: defaultDoc.email,
        role_id: 'customer',
        preferred_language: defaultDoc.preferred_language,
        avatar_url: defaultDoc.avatar_url,
        is_active: defaultDoc.is_active,
        role: getRoleInfo('customer'),
        permissions: [],
      });
      setPermissions([]);
      return;
    }

    const data = snap.data() as {
      full_name?: string;
      phone?: string | null;
      email?: string | null;
      role?: RoleSlug;
      permissions?: string[];
      preferred_language?: 'en' | 'ta';
      avatar_url?: string | null;
      is_active?: boolean;
    };

    const roleSlug: RoleSlug = data.role ?? 'customer';
    const rolePerms =
      data.permissions && data.permissions.length > 0
        ? data.permissions
        : ROLE_DEFAULT_PERMISSIONS[roleSlug] ?? [];

    const publicEmail =
      data.email ??
      (firebaseUser.email && !firebaseUser.email.endsWith('@phone.pandianstore.app')
        ? firebaseUser.email
        : null);

    setProfile({
      id: firebaseUser.uid,
      full_name: data.full_name ?? firebaseUser.displayName ?? 'User',
      phone: data.phone ?? firebaseUser.phoneNumber ?? null,
      email: publicEmail,
      role_id: roleSlug,
      preferred_language: data.preferred_language ?? 'en',
      avatar_url: data.avatar_url ?? null,
      is_active: data.is_active ?? true,
      role: getRoleInfo(roleSlug),
      permissions: rolePerms,
    });
    setPermissions(rolePerms);
  }, []);

  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        try {
          await loadUserProfile(nextUser);
        } catch {
          setProfile(null);
          setPermissions([]);
        }
      } else {
        setProfile(null);
        setPermissions([]);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [loadUserProfile]);

  const refreshProfile = useCallback(async () => {
    if (auth?.currentUser) {
      await loadUserProfile(auth.currentUser);
    }
  }, [loadUserProfile]);

  const signOut = useCallback(async () => {
    if (!auth) return;
    await firebaseSignOut(auth);
    setUser(null);
    setProfile(null);
    setPermissions([]);
  }, []);

  const roleSlug = profile?.role?.slug ?? null;
  const isStaffUser =
    Boolean(roleSlug) &&
    ['owner', 'manager', 'billing_staff', 'inventory_staff', 'delivery_staff'].includes(
      roleSlug as string
    );

  const hasPermission = useCallback(
    (code: string) => {
      if (!profile?.is_active) return false;
      if (roleSlug === 'owner') return true;
      return permissions.includes(code);
    },
    [profile?.is_active, roleSlug, permissions]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        roleSlug,
        permissions,
        loading,
        isConfigured: isFirebaseConfigured,
        isStaffUser,
        hasPermission,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

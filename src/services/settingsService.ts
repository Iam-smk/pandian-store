import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { requireAuth, requireDb, withSecondaryAuth } from '@/lib/firebase';
import { resolveAuthEmail, normalizeIndianPhone } from '@/utils/authIdentifier';
import { compressImageToDataUrl } from '@/utils/imageStorage';
import { getRoleInfo, ROLE_DEFAULT_PERMISSIONS, SYSTEM_ROLES } from '@/utils/permissions';
import type {
  CustomerAddress,
  Role,
  RoleSlug,
  StoreSettings,
  UserProfile,
} from '@/types/database';

export async function updateStoreSettings(patch: Partial<StoreSettings>): Promise<void> {
  const db = requireDb();
  const auth = requireAuth();
  await setDoc(
    doc(db, 'store_settings', 'main'),
    {
      ...patch,
      updated_by: auth.currentUser?.uid ?? null,
      updated_at: new Date().toISOString(),
    },
    { merge: true }
  );
}

export async function uploadStoreAsset(file: File, _prefix: 'logo' | 'upi-qr'): Promise<string> {
  return compressImageToDataUrl(file, 480, 0.82);
}

export async function fetchRoles(): Promise<Role[]> {
  return SYSTEM_ROLES;
}

export async function fetchStaffMembers(): Promise<UserProfile[]> {
  const db = requireDb();
  const snap = await getDocs(
    query(
      collection(db, 'users'),
      where('role', 'in', ['owner', 'manager', 'billing_staff', 'inventory_staff', 'delivery_staff'])
    )
  );
  const list: UserProfile[] = [];
  snap.forEach((d) => {
    const data = d.data() as {
      full_name?: string;
      phone?: string | null;
      email?: string | null;
      role?: RoleSlug;
      permissions?: string[];
      preferred_language?: 'en' | 'ta';
      avatar_url?: string | null;
      is_active?: boolean;
    };
    const roleSlug: RoleSlug = data.role ?? 'billing_staff';
    list.push({
      id: d.id,
      full_name: data.full_name ?? 'Staff',
      phone: data.phone ?? null,
      email: data.email ?? null,
      role_id: roleSlug,
      preferred_language: data.preferred_language ?? 'en',
      avatar_url: data.avatar_url ?? null,
      is_active: data.is_active ?? true,
      role: getRoleInfo(roleSlug),
      permissions: data.permissions ?? ROLE_DEFAULT_PERMISSIONS[roleSlug],
    });
  });
  return list.sort((a, b) => a.full_name.localeCompare(b.full_name));
}

export async function updateUserRoleOrActive(
  profileId: string,
  updates: { role_id?: string; is_active?: boolean; full_name?: string; phone?: string }
): Promise<void> {
  const db = requireDb();
  const patch: {
    updated_at: string;
    role?: RoleSlug;
    permissions?: string[];
    is_active?: boolean;
    full_name?: string;
    phone?: string;
  } = { updated_at: new Date().toISOString() };
  if (updates.role_id) {
    const slug = updates.role_id as RoleSlug;
    patch.role = slug;
    patch.permissions = ROLE_DEFAULT_PERMISSIONS[slug] ?? [];
  }
  if (updates.is_active !== undefined) patch.is_active = updates.is_active;
  if (updates.full_name !== undefined) patch.full_name = updates.full_name;
  if (updates.phone !== undefined) patch.phone = updates.phone;

  await updateDoc(doc(db, 'users', profileId), patch);
}

export async function createStaffAccountViaFirebase(payload: {
  email?: string;
  password: string;
  full_name: string;
  phone: string;
  role_slug: 'manager' | 'billing_staff' | 'inventory_staff' | 'delivery_staff';
  designation?: string;
  employee_code?: string;
}): Promise<void> {
  const db = requireDb();
  const now = new Date().toISOString();
  const cleanPhone = normalizeIndianPhone(payload.phone);
  const { authEmail } = resolveAuthEmail(payload.email?.trim() || cleanPhone);

  await withSecondaryAuth(async (secondaryAuth) => {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, authEmail, payload.password);
    await updateProfile(cred.user, { displayName: payload.full_name.trim() });

    await setDoc(doc(db, 'users', cred.user.uid), {
      full_name: payload.full_name.trim(),
      phone: cleanPhone || payload.phone.trim(),
      email: payload.email?.trim() || null,
      role: payload.role_slug,
      permissions: ROLE_DEFAULT_PERMISSIONS[payload.role_slug],
      designation: payload.designation?.trim() || payload.role_slug.replace('_', ' '),
      employee_code: payload.employee_code?.trim() || null,
      preferred_language: 'en',
      is_active: true,
      created_at: now,
      updated_at: now,
    });
  });
}

export async function fetchCustomerAddresses(userId: string): Promise<CustomerAddress[]> {
  const db = requireDb();
  const snap = await getDocs(
    query(collection(db, 'customer_addresses'), where('profile_uid', '==', userId))
  );
  const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CustomerAddress, 'id'>) }));
  return list.sort((a, b) => Number(b.is_default) - Number(a.is_default));
}

export async function saveCustomerAddress(
  userId: string,
  input: Omit<CustomerAddress, 'id' | 'customer_id'> & { id?: string }
): Promise<void> {
  const db = requireDb();
  const existing = await fetchCustomerAddresses(userId);
  if (input.is_default) {
    for (const addr of existing) {
      if (addr.is_default) {
        await updateDoc(doc(db, 'customer_addresses', addr.id), { is_default: false });
      }
    }
  }

  const payload = {
    ...input,
    customer_id: `cust-${userId}`,
    profile_uid: userId,
    updated_at: new Date().toISOString(),
  };

  if (input.id) {
    const targetId = input.id;
    const { id: _omitId, ...rest } = payload;
    await updateDoc(doc(db, 'customer_addresses', targetId), rest);
  } else {
    const newId = doc(collection(db, 'customer_addresses')).id;
    await setDoc(doc(db, 'customer_addresses', newId), {
      ...payload,
      created_at: new Date().toISOString(),
    });
  }
}

export async function deleteCustomerAddress(addressId: string): Promise<void> {
  const db = requireDb();
  await deleteDoc(doc(db, 'customer_addresses', addressId));
}

import React, { useState, useEffect, useCallback } from 'react';
import { UserPlus, Shield } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import {
  createStaffAccountViaFirebase,
  fetchRoles,
  fetchStaffMembers,
  updateUserRoleOrActive,
} from '@/services/settingsService';
import { useToast } from '@/contexts/ToastContext';
import type { Role, UserProfile } from '@/types/database';

export const StaffPage: React.FC = () => {
  const { showToast } = useToast();
  const [staff, setStaff] = useState<UserProfile[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    role_slug: 'billing_staff' as 'manager' | 'billing_staff' | 'inventory_staff' | 'delivery_staff',
    designation: '',
  });

  const load = useCallback(async () => {
    try {
      const [staffList, roleList] = await Promise.all([fetchStaffMembers(), fetchRoles()]);
      setStaff(staffList);
      setRoles(roleList.filter((r) => r.slug !== 'customer'));
    } catch (err) {
      showToast('Failed to load staff', 'error', err instanceof Error ? err.message : undefined);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRoleChange = async (profileId: string, roleId: string) => {
    try {
      await updateUserRoleOrActive(profileId, { role_id: roleId });
      showToast('Staff role updated (enforced by Firestore Security Rules)', 'success');
      await load();
    } catch (err) {
      showToast('Role update failed', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const handleToggleActive = async (member: UserProfile) => {
    try {
      await updateUserRoleOrActive(member.id, { is_active: !member.is_active });
      showToast(member.is_active ? 'Staff deactivated' : 'Staff activated', 'info');
      await load();
    } catch (err) {
      showToast('Status update failed', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await createStaffAccountViaFirebase(form);
      showToast('Staff account created successfully', 'success');
      setModalOpen(false);
      setForm({
        full_name: '',
        email: '',
        phone: '',
        password: '',
        role_slug: 'billing_staff',
        designation: '',
      });
      await load();
    } catch (err) {
      showToast(
        'Staff creation failed',
        'error',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Staff & Role Permissions</h1>
          <p className="text-sm text-slate-500">
            Owner, Manager, Billing Staff, Inventory Staff, and Delivery Staff — enforced via Firebase Firestore Security Rules.
          </p>
        </div>
        <Button icon={<UserPlus className="w-4 h-4" />} onClick={() => setModalOpen(true)}>
          Create Staff Account
        </Button>
      </div>

      <Card className="bg-brand-50/60 border-brand-200 text-xs text-brand-900 flex items-start gap-2.5">
        <Shield className="w-4 h-4 text-brand-700 shrink-0 mt-0.5" />
        <div>
          <strong>Backend Security:</strong> Billing staff cannot read wholesale <code className="font-mono bg-white px-1 rounded">product_costs</code> or confidential profit reports; Inventory staff cannot view financial ledgers; Delivery staff see only orders assigned to them. Creating staff accounts uses a secondary Firebase Auth instance so your Owner session stays signed in.
        </div>
      </Card>

      <Card padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-cream-50 border-b border-cream-300 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Staff Member</th>
                <th className="py-3 px-4">Phone / Email</th>
                <th className="py-3 px-4">Assigned Role</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {staff.map((m) => (
                <tr key={m.id}>
                  <td className="py-3 px-4 font-bold text-slate-900">{m.full_name}</td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    <div>{m.phone ?? '—'}</div>
                    <div>{m.email ?? ''}</div>
                  </td>
                  <td className="py-3 px-4">
                    <select
                      value={m.role_id}
                      disabled={m.role?.slug === 'owner'}
                      onChange={(e) => void handleRoleChange(m.id, e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-4">
                    <Badge variant={m.is_active ? 'success' : 'danger'}>
                      {m.is_active ? 'Active' : 'Disabled'}
                    </Badge>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {m.role?.slug !== 'owner' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleToggleActive(m)}
                      >
                        {m.is_active ? 'Deactivate' : 'Activate'}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Staff Account"
        subtitle="Creates a Firebase Auth user and assigns role permissions in Firestore"
      >
        <form onSubmit={handleCreateStaff} className="space-y-3">
          <Input
            label="Full Name"
            required
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="10-Digit Mobile Number"
              type="tel"
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="9876543210"
            />
            <Input
              label="Email (Optional)"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="Optional"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Initial Password"
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
            <Select
              label="Role"
              value={form.role_slug}
              onChange={(e) =>
                setForm({ ...form, role_slug: e.target.value as typeof form.role_slug })
              }
              options={[
                { value: 'manager', label: 'Manager' },
                { value: 'billing_staff', label: 'Billing Staff (POS)' },
                { value: 'inventory_staff', label: 'Inventory Staff' },
                { value: 'delivery_staff', label: 'Delivery Staff' },
              ]}
            />
          </div>
          <Input
            label="Designation (Optional)"
            value={form.designation}
            onChange={(e) => setForm({ ...form, designation: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Create Staff
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

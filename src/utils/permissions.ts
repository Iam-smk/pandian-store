import type { Role, RoleSlug } from '@/types/database';

export const SYSTEM_ROLES: Role[] = [
  {
    id: 'owner',
    slug: 'owner',
    name: 'Owner / Admin',
    description: 'Full control over store operations, financials, staff, and settings',
  },
  {
    id: 'manager',
    slug: 'manager',
    name: 'Manager',
    description: 'Manages daily store billing, inventory, orders, purchases, and reports',
  },
  {
    id: 'billing_staff',
    slug: 'billing_staff',
    name: 'Billing Staff',
    description: 'Fast POS billing, customer lookup/creation, and invoice printing',
  },
  {
    id: 'inventory_staff',
    slug: 'inventory_staff',
    name: 'Inventory Staff',
    description: 'Manages products, stock adjustments, and supplier purchase entries',
  },
  {
    id: 'delivery_staff',
    slug: 'delivery_staff',
    name: 'Delivery Staff',
    description: 'Views and completes assigned local deliveries in Sivakasi',
  },
  {
    id: 'customer',
    slug: 'customer',
    name: 'Customer',
    description: 'Online storefront customer account',
  },
];

export const ALL_PERMISSION_CODES = [
  'pos.view',
  'pos.create_bill',
  'pos.apply_discount',
  'products.manage',
  'inventory.view',
  'inventory.adjust',
  'purchases.view',
  'purchases.manage',
  'credit.view',
  'credit.manage',
  'expenses.manage',
  'orders.manage',
  'returns.process',
  'reports.financial',
  'settings.manage',
] as const;

export const ROLE_DEFAULT_PERMISSIONS: Record<RoleSlug, string[]> = {
  owner: [...ALL_PERMISSION_CODES],
  manager: [
    'pos.view',
    'pos.create_bill',
    'pos.apply_discount',
    'products.manage',
    'inventory.view',
    'inventory.adjust',
    'purchases.view',
    'purchases.manage',
    'credit.view',
    'credit.manage',
    'expenses.manage',
    'orders.manage',
    'returns.process',
    'reports.financial',
  ],
  billing_staff: ['pos.view', 'pos.create_bill', 'credit.view', 'orders.manage'],
  inventory_staff: [
    'products.manage',
    'inventory.view',
    'inventory.adjust',
    'purchases.view',
    'purchases.manage',
  ],
  delivery_staff: [],
  customer: [],
};

export function getRoleInfo(slug: RoleSlug): Role {
  return SYSTEM_ROLES.find((r) => r.slug === slug) ?? SYSTEM_ROLES[SYSTEM_ROLES.length - 1];
}

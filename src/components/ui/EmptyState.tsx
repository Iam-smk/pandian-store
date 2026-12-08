import React from 'react';
import { PackageOpen } from 'lucide-react';

export const EmptyState: React.FC<{
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center text-center py-12 px-6 rounded-2xl border border-dashed border-cream-300 bg-cream-50/70">
    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-100 text-brand-700 mb-3">
      {icon ?? <PackageOpen className="w-6 h-6" />}
    </div>
    <h3 className="text-base font-bold text-slate-800">{title}</h3>
    {description && <p className="mt-1 text-sm text-slate-500 max-w-md">{description}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

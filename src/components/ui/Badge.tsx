import React from 'react';

type BadgeVariant = 'success' | 'warning' | 'danger' | 'neutral' | 'info';

const badgeStyles: Record<BadgeVariant, string> = {
  success: 'bg-brand-100 text-brand-800 border-brand-200',
  warning: 'bg-harvest-100 text-harvest-600 border-amber-200',
  danger: 'bg-chili-50 text-chili-600 border-red-200',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  info: 'bg-sky-50 text-sky-700 border-sky-200',
};

export const Badge: React.FC<{
  variant?: BadgeVariant;
  children: React.ReactNode;
  className?: string;
}> = ({ variant = 'neutral', children, className = '' }) => (
  <span
    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeStyles[variant]} ${className}`}
  >
    {children}
  </span>
);

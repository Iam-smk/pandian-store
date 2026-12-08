import React from 'react';

export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}> = ({ children, className = '', padding = 'md' }) => {
  const padMap = {
    none: '',
    sm: 'p-3.5',
    md: 'p-5',
    lg: 'p-6',
  };
  return (
    <div
      className={`rounded-2xl border border-cream-300/80 bg-white shadow-soft ${padMap[padding]} ${className}`}
    >
      {children}
    </div>
  );
};

import React from 'react';
import { Languages } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';

export const LanguageSwitch: React.FC<{ dark?: boolean }> = ({ dark = false }) => {
  const { language, setLanguage } = useLanguage();

  return (
    <div
      className={`inline-flex items-center rounded-xl p-0.5 text-xs font-semibold border ${
        dark
          ? 'bg-brand-900/70 border-brand-700 text-brand-100'
          : 'bg-cream-200/80 border-cream-300 text-slate-700'
      }`}
      role="group"
      aria-label="Language switcher"
    >
      <Languages className="w-3.5 h-3.5 mx-1.5 opacity-75 shrink-0" />
      <button
        type="button"
        onClick={() => setLanguage('en')}
        className={`px-2.5 py-1 rounded-lg transition-colors ${
          language === 'en'
            ? dark
              ? 'bg-white text-brand-900 shadow-sm'
              : 'bg-brand-700 text-white shadow-sm'
            : 'hover:opacity-80'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLanguage('ta')}
        className={`px-2.5 py-1 rounded-lg transition-colors font-tamil ${
          language === 'ta'
            ? dark
              ? 'bg-white text-brand-900 shadow-sm'
              : 'bg-brand-700 text-white shadow-sm'
            : 'hover:opacity-80'
        }`}
      >
        தமிழ்
      </button>
    </div>
  );
};

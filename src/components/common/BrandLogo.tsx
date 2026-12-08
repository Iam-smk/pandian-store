import React from 'react';
import { useStoreSettings } from '@/contexts/StoreSettingsContext';
import { useLanguage } from '@/contexts/LanguageContext';

interface BrandLogoProps {
  variant?: 'compact' | 'hero' | 'sidebar';
  showTagline?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'compact',
  showTagline = false,
}) => {
  const { settings } = useStoreSettings();
  const { language } = useLanguage();
  const logoSrc = settings.logo_url || '/assets/pandian-store-logo.jpg';
  const displayName = language === 'ta' ? settings.store_name_ta : settings.store_name;

  if (variant === 'hero') {
    return (
      <div className="inline-flex flex-col items-center">
        <div className="rounded-3xl bg-[#07190e] p-2 shadow-card ring-2 ring-brand-500/30">
          <img
            src={logoSrc}
            alt="Pandian Store — Freshness, Quality, Always Near You, Sivakasi"
            className="h-32 sm:h-40 w-auto rounded-2xl object-contain"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <div className="shrink-0 rounded-xl bg-[#07190e] p-1 shadow-sm ring-1 ring-brand-600/30">
        <img
          src={logoSrc}
          alt="Pandian Store logo"
          className={`${variant === 'sidebar' ? 'h-9 w-12' : 'h-10 w-14'} rounded-lg object-cover`}
        />
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span
            className={`font-extrabold tracking-tight truncate ${
              variant === 'sidebar' ? 'text-white text-base' : 'text-brand-900 text-lg'
            }`}
          >
            {displayName}
          </span>
        </div>
        <p
          className={`text-[11px] truncate ${
            variant === 'sidebar' ? 'text-brand-200' : 'text-slate-500'
          }`}
        >
          {showTagline ? settings.tagline : `${settings.city}, ${settings.state}`}
        </p>
      </div>
    </div>
  );
};

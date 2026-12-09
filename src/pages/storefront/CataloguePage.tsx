import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonBlock } from '@/components/ui/Skeleton';
import { ProductCard } from '@/components/storefront/ProductCard';
import { fetchCategories, searchProducts } from '@/services/catalogService';
import { useLanguage } from '@/contexts/LanguageContext';
import { isFirebaseConfigured } from '@/lib/firebase';
import { filterAndRankProducts } from '@/utils/search';
import type { Category, ProductSearchItem } from '@/types/database';

export const CataloguePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { t, language } = useLanguage();

  const initialQuery = searchParams.get('q') ?? '';
  const initialCat = searchParams.get('category') ?? '';

  const [query, setQuery] = useState(initialQuery);
  const [selectedCat, setSelectedCat] = useState<string>(initialCat);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<ProductSearchItem[]>([]);
  const [loading, setLoading] = useState(isFirebaseConfigured);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    let active = true;
    setLoading(true);
    Promise.all([
      fetchCategories(true),
      searchProducts({ query: '', onlineOnly: true, limit: 200 }),
    ])
      .then(([cats, prods]) => {
        if (!active) return;
        setCategories(cats);
        setProducts(prods);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Could not load catalogue.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const q = searchParams.get('q');
    const c = searchParams.get('category');
    if (q !== null) setQuery(q);
    if (c !== null) setSelectedCat(c);
  }, [searchParams]);

  const filtered = useMemo(
    () => filterAndRankProducts(products, query, selectedCat || null),
    [products, query, selectedCat]
  );

  const handleCategoryClick = (catId: string) => {
    setSelectedCat(catId);
    const next = new URLSearchParams(searchParams);
    if (catId) next.set('category', catId);
    else next.delete('category');
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      <div className="space-y-3">
        <h1 className="text-2xl font-extrabold text-slate-900">{t.nav.catalogue}</h1>
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.common.searchPlaceholder}
          leftIcon={<Search className="w-4 h-4" />}
          aria-label="Multilingual catalogue search"
        />

        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
          <button
            type="button"
            onClick={() => handleCategoryClick('')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors ${
              selectedCat === ''
                ? 'bg-brand-700 text-white border-brand-700'
                : 'bg-white text-slate-700 border-cream-300 hover:bg-cream-100'
            }`}
          >
            {t.common.all}
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleCategoryClick(cat.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors ${
                selectedCat === cat.id
                  ? 'bg-brand-700 text-white border-brand-700'
                  : 'bg-white text-slate-700 border-cream-300 hover:bg-cream-100'
              }`}
            >
              {language === 'ta' && cat.name_ta ? cat.name_ta : cat.name_en}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <SkeletonBlock key={i} className="h-64" />
          ))}
        </div>
      ) : loadError ? (
        <EmptyState
          title="Could not read Firestore catalogue"
          description={`${loadError}. Ensure firestore.rules are published in Firebase Console.`}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={t.common.noData}
          description="Try searching in English (Tomato), Tamil (தக்காளி), or Tanglish (Thakkali / Vengayam / Arisi)."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {filtered.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
};

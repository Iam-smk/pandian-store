import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Truck, ShieldCheck, Sparkles, ArrowRight, MapPin } from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';
import { ProductCard } from '@/components/storefront/ProductCard';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SkeletonBlock } from '@/components/ui/Skeleton';
import { fetchCategories, searchProducts } from '@/services/catalogService';
import { fetchDeliveryAreas } from '@/services/orderService';
import { useLanguage } from '@/contexts/LanguageContext';
import { useStoreSettings } from '@/contexts/StoreSettingsContext';
import { isFirebaseConfigured } from '@/lib/firebase';
import { formatINR } from '@/utils/currency';
import type { Category, DeliveryArea, ProductSearchItem } from '@/types/database';

export const HomePage: React.FC = () => {
  const { t, language } = useLanguage();
  const { settings } = useStoreSettings();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<ProductSearchItem[]>([]);
  const [areas, setAreas] = useState<DeliveryArea[]>([]);
  const [loading, setLoading] = useState(isFirebaseConfigured);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    let active = true;
    Promise.all([
      fetchCategories(true),
      searchProducts({ query: '', onlineOnly: true, limit: 60 }),
      fetchDeliveryAreas(true),
    ])
      .then(([cats, prods, areaList]) => {
        if (!active) return;
        setCategories(cats);
        setProducts(prods);
        setAreas(areaList);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load store catalogue.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/shop?q=${encodeURIComponent(query.trim())}`);
  };

  const vegetables = products
    .filter((p) => p.category_name_en.toLowerCase().includes('vegetable'))
    .slice(0, 8);
  const essentials = products
    .filter((p) => !p.category_name_en.toLowerCase().includes('vegetable'))
    .slice(0, 8);

  return (
    <div className="space-y-10 pb-12">
      {/* Hero Banner */}
      <section className="bg-gradient-to-br from-brand-900 via-brand-800 to-brand-950 text-white py-10 sm:py-14 px-4">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full bg-brand-700/70 border border-brand-500/40 px-3.5 py-1 text-xs font-semibold text-brand-100">
              <MapPin className="w-3.5 h-3.5 text-harvest-500" />
              <span>{t.storefront.heroBadge}</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold leading-tight tracking-tight">
              {t.storefront.heroTitle}
            </h1>

            <p className="text-sm sm:text-base text-brand-100/90 max-w-2xl leading-relaxed">
              {t.storefront.heroSubtitle}
            </p>

            {/* Multilingual Search Bar */}
            <form onSubmit={handleSearchSubmit} className="relative max-w-2xl">
              <div className="flex items-center rounded-2xl bg-white p-1.5 shadow-card">
                <Search className="w-5 h-5 text-slate-400 ml-3 shrink-0" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.common.searchPlaceholder}
                  className="w-full px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none bg-transparent"
                  aria-label="Search store products"
                />
                <Button type="submit" variant="harvest" size="md" className="shrink-0">
                  Search
                </Button>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-brand-200">
                <span>Try:</span>
                {['Thakkali', 'தக்காளி', 'Vengayam', 'Urulai', 'Ponni Arisi', 'Thuvaram Paruppu'].map(
                  (sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => navigate(`/shop?q=${encodeURIComponent(sample)}`)}
                      className="rounded-lg bg-brand-800/80 hover:bg-brand-700 px-2 py-0.5 text-brand-50 transition-colors"
                    >
                      {sample}
                    </button>
                  )
                )}
              </div>
            </form>
          </div>

          <div className="lg:col-span-5 flex flex-col items-center justify-center space-y-4">
            <BrandLogo variant="hero" />
            <div className="grid grid-cols-2 gap-3 w-full max-w-sm text-xs">
              <div className="rounded-2xl bg-brand-800/70 border border-brand-700 p-3 flex items-center gap-2.5">
                <Truck className="w-5 h-5 text-harvest-500 shrink-0" />
                <div>
                  <p className="font-bold text-white">Same-Day Sivakasi</p>
                  <p className="text-brand-200">
                    Free above {formatINR(settings.default_free_delivery_threshold)}
                  </p>
                </div>
              </div>
              <div className="rounded-2xl bg-brand-800/70 border border-brand-700 p-3 flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <p className="font-bold text-white">Trusted Quality</p>
                  <p className="text-brand-200">Daily fresh stock</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 space-y-10">
        {loadError && (
          <Card className="border-amber-200 bg-amber-50 text-xs sm:text-sm text-amber-950">
            <strong>Firestore Setup Notice:</strong> {loadError}. Ensure your Cloud Firestore{' '}
            <code className="font-mono bg-amber-100 px-1 rounded">firestore.rules</code> are
            published and starter store data is loaded in <code className="font-mono">/admin</code>.
          </Card>
        )}

        {/* Categories */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-extrabold text-slate-900">Shop by Category</h2>
            <Link
              to="/shop"
              className="inline-flex items-center gap-1 text-sm font-bold text-brand-700 hover:underline"
            >
              {t.common.viewAll} <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {Array.from({ length: 7 }).map((_, i) => (
                <SkeletonBlock key={i} className="h-24" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
              {categories.map((cat) => (
                <Link
                  key={cat.id}
                  to={`/shop?category=${cat.id}`}
                  className="rounded-2xl border border-cream-300 bg-white hover:border-brand-600 hover:shadow-soft p-3.5 text-center transition-all flex flex-col items-center justify-center"
                >
                  <span className="font-bold text-sm text-slate-900">
                    {language === 'ta' && cat.name_ta ? cat.name_ta : cat.name_en}
                  </span>
                  {cat.name_ta && language === 'en' && (
                    <span className="text-[11px] text-brand-700 font-tamil mt-0.5">
                      {cat.name_ta}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Offers Banner */}
        <section className="rounded-3xl bg-gradient-to-r from-harvest-50 to-cream-200 border border-amber-200 p-5 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-2xl bg-harvest-500 text-white shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-900 text-base sm:text-lg">
                {t.storefront.specialOffers}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Use code <code className="font-mono font-bold bg-white px-1.5 py-0.5 rounded">PANDIAN25</code> for ₹25 off orders above ₹400, or <code className="font-mono font-bold bg-white px-1.5 py-0.5 rounded">FRESH5</code> for 5% off above ₹750.
              </p>
            </div>
          </div>
          <Link to="/shop">
            <Button variant="primary" size="md">
              {t.storefront.shopNow}
            </Button>
          </Link>
        </section>

        {/* Popular Vegetables */}
        {vegetables.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-slate-900">
                {t.storefront.popularVegetables}
              </h2>
              <Link to="/shop" className="text-sm font-bold text-brand-700 hover:underline">
                {t.common.viewAll} →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {vegetables.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        )}

        {/* Grocery & Kitchen Essentials */}
        {essentials.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-slate-900">
                {t.storefront.featuredEssentials}
              </h2>
              <Link to="/shop" className="text-sm font-bold text-brand-700 hover:underline">
                {t.common.viewAll} →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {essentials.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        )}

        {/* Sivakasi Serviceable Areas */}
        {areas.length > 0 && (
          <Card className="bg-brand-50/60 border-brand-200">
            <h2 className="text-lg font-extrabold text-brand-900 mb-2">
              {t.storefront.deliveryAreaTitle}
            </h2>
            <p className="text-xs text-slate-600 mb-4">
              Local home delivery is available exclusively across these Sivakasi neighborhoods:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 text-xs">
              {areas.map((area) => (
                <div
                  key={area.id}
                  className="rounded-xl bg-white border border-brand-100 p-3 space-y-1"
                >
                  <p className="font-bold text-slate-900">{area.area_name}</p>
                  {area.area_name_ta && (
                    <p className="font-tamil text-brand-700">{area.area_name_ta}</p>
                  )}
                  <p className="text-slate-500">
                    Fee: {formatINR(area.delivery_fee)} • Free ≥ {formatINR(area.free_delivery_threshold)}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
};

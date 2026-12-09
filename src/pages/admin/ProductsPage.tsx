import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Upload,
  Eye,
  EyeOff,
  Tag,
  FileSpreadsheet,
  Download,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  searchProducts,
  fetchCategories,
  fetchProductUnits,
  saveProduct,
  softDeleteProduct,
  uploadProductImage,
} from '@/services/catalogService';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { formatINR } from '@/utils/currency';
import { filterAndRankProducts } from '@/utils/search';
import { formatStockDisplay } from '@/utils/units';
import { productFormSchema } from '@/utils/validation';
import {
  downloadCsvFile,
  parseProductCsv,
  PRODUCT_CSV_SAMPLE,
} from '@/utils/bulkImport';
import type { Category, ProductSearchItem, ProductUnit } from '@/types/database';

export const ProductsPage: React.FC = () => {
  const { hasPermission, roleSlug } = useAuth();
  const { showToast } = useToast();

  const canManage = hasPermission('products.manage');
  const canViewCost = roleSlug === 'owner' || roleSlug === 'manager' || hasPermission('purchases.view');

  const [products, setProducts] = useState<ProductSearchItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [units, setUnits] = useState<ProductUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProductSearchItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkCsvText, setBulkCsvText] = useState('');
  const [bulkImporting, setBulkImporting] = useState(false);

  const bulkPreview = useMemo(
    () =>
      bulkCsvText.trim()
        ? parseProductCsv(bulkCsvText, categories, units)
        : { validRows: [], errors: [] },
    [bulkCsvText, categories, units]
  );

  const handleBulkCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setBulkCsvText(text);
    } catch (err) {
      showToast('Failed to read CSV file', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      e.target.value = '';
    }
  };

  const handleBulkImport = async () => {
    if (bulkPreview.validRows.length === 0) {
      showToast('No valid product rows to import', 'error');
      return;
    }
    setBulkImporting(true);
    let successCount = 0;
    const failedNames: string[] = [];

    for (const row of bulkPreview.validRows) {
      try {
        await saveProduct({
          category_id: row.category_id,
          sku: row.sku,
          barcode: row.barcode,
          name_en: row.name_en,
          name_ta: row.name_ta,
          selling_unit_id: row.selling_unit_id,
          stock_unit_id: row.stock_unit_id,
          unit_conversion_ratio: 1,
          purchase_price: row.purchase_price,
          selling_price: row.selling_price,
          mrp: row.mrp,
          min_stock_level: row.min_stock_level,
          initial_stock: row.initial_stock,
          image_url: row.image_url,
          is_active: true,
          is_visible_online: row.is_visible_online,
          is_featured: false,
          allow_decimal_qty: row.allow_decimal_qty,
          track_inventory: true,
          tax_rate: 0,
          aliases: row.aliases,
        });
        successCount += 1;
      } catch {
        failedNames.push(row.name_en);
      }
    }

    setBulkImporting(false);
    if (successCount > 0) {
      showToast(
        `Imported ${successCount} product(s) with opening stock`,
        failedNames.length > 0 ? 'info' : 'success',
        failedNames.length > 0 ? `Failed: ${failedNames.join(', ')}` : undefined
      );
      await loadAll();
      if (failedNames.length === 0 && bulkPreview.errors.length === 0) {
        setBulkOpen(false);
        setBulkCsvText('');
      }
    } else {
      showToast('Bulk product import failed', 'error', failedNames.join(', '));
    }
  };

  // Form state
  const [form, setForm] = useState({
    category_id: '',
    sku: '',
    barcode: '',
    name_en: '',
    name_ta: '',
    description_en: '',
    description_ta: '',
    selling_unit_id: '',
    stock_unit_id: '',
    unit_conversion_ratio: '1',
    purchase_price: '0',
    selling_price: '0',
    mrp: '',
    min_stock_level: '5',
    initial_stock: '0',
    image_url: '',
    is_active: true,
    is_visible_online: true,
    is_featured: false,
    allow_decimal_qty: false,
    track_inventory: true,
    tax_rate: '0',
    aliases_raw: '',
  });

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const [prods, cats, unitList] = await Promise.all([
        searchProducts({ query: '', onlineOnly: false, limit: 200, includeCosts: canViewCost }),
        fetchCategories(false),
        fetchProductUnits(),
      ]);
      setProducts(prods);
      setCategories(cats);
      setUnits(unitList);
    } catch (err) {
      showToast('Failed to load products', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filtered = useMemo(
    () => filterAndRankProducts(products, search, catFilter || null),
    [products, search, catFilter]
  );

  const openCreateModal = () => {
    setEditing(null);
    const defaultCat = categories[0]?.id ?? '';
    const kgUnit = units.find((u) => u.code === 'kg')?.id ?? units[0]?.id ?? '';
    setForm({
      category_id: defaultCat,
      sku: '',
      barcode: '',
      name_en: '',
      name_ta: '',
      description_en: '',
      description_ta: '',
      selling_unit_id: kgUnit,
      stock_unit_id: kgUnit,
      unit_conversion_ratio: '1',
      purchase_price: '0',
      selling_price: '0',
      mrp: '',
      min_stock_level: '5',
      initial_stock: '0',
      image_url: '',
      is_active: true,
      is_visible_online: true,
      is_featured: false,
      allow_decimal_qty: true,
      track_inventory: true,
      tax_rate: '0',
      aliases_raw: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (p: ProductSearchItem) => {
    setEditing(p);
    const sellU = units.find((u) => u.code === p.selling_unit_code)?.id ?? units[0]?.id ?? '';
    const stockU = units.find((u) => u.code === p.stock_unit_code)?.id ?? units[0]?.id ?? '';
    setForm({
      category_id: p.category_id,
      sku: p.sku ?? '',
      barcode: p.barcode ?? '',
      name_en: p.name_en,
      name_ta: p.name_ta,
      description_en: p.description_en,
      description_ta: p.description_ta,
      selling_unit_id: sellU,
      stock_unit_id: stockU,
      unit_conversion_ratio: String(p.unit_conversion_ratio),
      purchase_price: String(p.purchase_price ?? 0),
      selling_price: String(p.selling_price),
      mrp: p.mrp ? String(p.mrp) : '',
      min_stock_level: String(p.min_stock_level),
      initial_stock: '0',
      image_url: p.image_url ?? '',
      is_active: p.is_active,
      is_visible_online: p.is_visible_online,
      is_featured: p.is_featured,
      allow_decimal_qty: p.allow_decimal_qty,
      track_inventory: p.track_inventory,
      tax_rate: String(p.tax_rate ?? 0),
      aliases_raw: (p.aliases ?? []).join(', '),
    });
    setModalOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadingImg(true);
      const url = await uploadProductImage(file, form.name_en || 'product');
      setForm((prev) => ({ ...prev, image_url: url }));
      showToast('Image uploaded', 'success');
    } catch (err) {
      showToast('Image upload failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = productFormSchema.safeParse({
      ...form,
      mrp: form.mrp ? Number(form.mrp) : null,
    });
    if (!parsed.success) {
      showToast('Validation error', 'error', parsed.error.errors[0]?.message);
      return;
    }

    try {
      setSaving(true);
      const aliases = form.aliases_raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      await saveProduct({
        id: editing?.id,
        category_id: parsed.data.category_id,
        sku: parsed.data.sku,
        barcode: parsed.data.barcode,
        name_en: parsed.data.name_en,
        name_ta: parsed.data.name_ta ?? '',
        description_en: parsed.data.description_en,
        description_ta: parsed.data.description_ta,
        selling_unit_id: parsed.data.selling_unit_id,
        stock_unit_id: parsed.data.stock_unit_id,
        unit_conversion_ratio: parsed.data.unit_conversion_ratio,
        purchase_price: parsed.data.purchase_price,
        selling_price: parsed.data.selling_price,
        mrp: parsed.data.mrp,
        min_stock_level: parsed.data.min_stock_level,
        initial_stock: editing ? undefined : Number(form.initial_stock || 0),
        image_url: form.image_url || null,
        is_active: parsed.data.is_active,
        is_visible_online: parsed.data.is_visible_online,
        is_featured: parsed.data.is_featured,
        allow_decimal_qty: parsed.data.allow_decimal_qty,
        track_inventory: parsed.data.track_inventory,
        tax_rate: parsed.data.tax_rate,
        aliases,
      });

      showToast(editing ? 'Product updated' : 'Product created', 'success');
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      showToast('Could not save product', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: ProductSearchItem) => {
    if (!window.confirm(`Deactivate and archive "${p.name_en}"?`)) return;
    try {
      await softDeleteProduct(p.id);
      showToast('Product archived', 'info');
      await loadAll();
    } catch (err) {
      showToast('Failed to archive product', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Products & Multilingual Aliases</h1>
          <p className="text-sm text-slate-500">
            Manage grocery items, selling units, stock conversions, and English / Tamil / Tanglish aliases.
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              icon={<FileSpreadsheet className="w-4 h-4" />}
              onClick={() => setBulkOpen(true)}
            >
              Bulk CSV Upload
            </Button>
            <Button icon={<Plus className="w-4 h-4" />} onClick={openCreateModal}>
              Add Product
            </Button>
          </div>
        )}
      </div>

      <Card padding="sm" className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by English, Tamil, Tanglish alias, or barcode..."
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>
        <div className="sm:w-60">
          <Select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            placeholder="All Categories"
            options={categories.map((c) => ({ value: c.id, label: c.name_en }))}
          />
        </div>
      </Card>

      <Card padding="none" className="overflow-hidden">
        {loading ? (
          <div className="p-5">
            <TableSkeleton rows={6} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No matching products"
              description="Try another English, Tamil, or Tanglish keyword or add a new product."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-cream-50 border-b border-cream-300 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Price / Unit</th>
                  {canViewCost && <th className="py-3 px-4">Cost</th>}
                  <th className="py-3 px-4">Available Stock</th>
                  <th className="py-3 px-4">Aliases (EN/TA/Tanglish)</th>
                  <th className="py-3 px-4">Online</th>
                  {canManage && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-cream-50/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        {p.image_url ? (
                          <img
                            src={p.image_url}
                            alt={p.name_en}
                            className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-xl bg-brand-100 text-brand-700 font-bold flex items-center justify-center shrink-0">
                            {p.name_en.charAt(0)}
                          </div>
                        )}
                        <div>
                          <div className="font-bold text-slate-900">{p.name_en}</div>
                          {p.name_ta && (
                            <div className="text-xs text-slate-500 font-tamil">{p.name_ta}</div>
                          )}
                          {p.barcode && (
                            <div className="text-[11px] font-mono text-slate-400">{p.barcode}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-700">
                      {p.category_name_en}
                    </td>
                    <td className="py-3 px-4 font-bold text-brand-800">
                      {formatINR(p.selling_price)} / {p.selling_unit_code}
                    </td>
                    {canViewCost && (
                      <td className="py-3 px-4 text-slate-600">
                        {p.purchase_price !== null ? formatINR(p.purchase_price) : '—'}
                      </td>
                    )}
                    <td className="py-3 px-4">
                      <Badge
                        variant={
                          p.available_stock <= 0
                            ? 'danger'
                            : p.available_stock <= p.min_stock_level
                              ? 'warning'
                              : 'success'
                        }
                      >
                        {formatStockDisplay(
                          p.available_stock,
                          p.stock_unit_code,
                          p.selling_unit_code,
                          p.unit_conversion_ratio
                        )}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 max-w-[220px]">
                      <div className="flex flex-wrap gap-1">
                        {(p.aliases ?? []).slice(0, 4).map((a) => (
                          <span
                            key={a}
                            className="inline-flex items-center gap-0.5 rounded-md bg-cream-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-700"
                          >
                            <Tag className="w-2.5 h-2.5 text-brand-600" />
                            {a}
                          </span>
                        ))}
                        {(p.aliases?.length ?? 0) > 4 && (
                          <span className="text-[10px] text-slate-400">
                            +{p.aliases.length - 4} more
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      {p.is_visible_online ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700">
                          <Eye className="w-3.5 h-3.5" /> Visible
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                          <EyeOff className="w-3.5 h-3.5" /> Hidden
                        </span>
                      )}
                    </td>
                    {canManage && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-brand-50 hover:text-brand-700"
                          aria-label={`Edit ${p.name_en}`}
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(p)}
                          className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-chili-600 ml-1"
                          aria-label={`Delete ${p.name_en}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Product Add/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name_en}` : 'Add New Product'}
        subtitle="Configure pricing, units, stock conversion, and multilingual search aliases"
        size="xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="English Name"
              required
              value={form.name_en}
              onChange={(e) => setForm({ ...form, name_en: e.target.value })}
              placeholder="e.g., Nattu Tomato"
            />
            <Input
              label="Tamil Name (தமிழ் பெயர்)"
              value={form.name_ta}
              onChange={(e) => setForm({ ...form, name_ta: e.target.value })}
              placeholder="e.g., நாட்டு தக்காளி"
            />
            <Select
              label="Category"
              required
              value={form.category_id}
              onChange={(e) => setForm({ ...form, category_id: e.target.value })}
              options={categories.map((c) => ({ value: c.id, label: `${c.name_en} (${c.name_ta})` }))}
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                label="SKU"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder="VEG-015"
              />
              <Input
                label="Barcode"
                value={form.barcode}
                onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                placeholder="890..."
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-3.5 rounded-xl bg-cream-50 border border-cream-300">
            <Select
              label="Selling Unit"
              required
              value={form.selling_unit_id}
              onChange={(e) => setForm({ ...form, selling_unit_id: e.target.value })}
              options={units.map((u) => ({ value: u.id, label: `${u.code} (${u.name_en})` }))}
            />
            <Select
              label="Stock Unit"
              required
              value={form.stock_unit_id}
              onChange={(e) => setForm({ ...form, stock_unit_id: e.target.value })}
              options={units.map((u) => ({ value: u.id, label: `${u.code} (${u.name_en})` }))}
            />
            <Input
              label="Stock Units per 1 Selling Unit"
              type="number"
              step="0.0001"
              required
              hint="e.g., 1000 if selling in kg & storing in g"
              value={form.unit_conversion_ratio}
              onChange={(e) => setForm({ ...form, unit_conversion_ratio: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Input
              label="Purchase Price (₹)"
              type="number"
              step="0.01"
              required
              value={form.purchase_price}
              onChange={(e) => setForm({ ...form, purchase_price: e.target.value })}
            />
            <Input
              label="Selling Price (₹)"
              type="number"
              step="0.01"
              required
              value={form.selling_price}
              onChange={(e) => setForm({ ...form, selling_price: e.target.value })}
            />
            <Input
              label="MRP (Optional ₹)"
              type="number"
              step="0.01"
              value={form.mrp}
              onChange={(e) => setForm({ ...form, mrp: e.target.value })}
            />
            <Input
              label="Min Stock Alert (Stock Unit)"
              type="number"
              step="0.001"
              required
              value={form.min_stock_level}
              onChange={(e) => setForm({ ...form, min_stock_level: e.target.value })}
            />
          </div>

          {!editing && (
            <Input
              label="Opening Stock (in Stock Units)"
              type="number"
              step="0.001"
              hint="Logged automatically into inventory transaction history"
              value={form.initial_stock}
              onChange={(e) => setForm({ ...form, initial_stock: e.target.value })}
            />
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Search Aliases (English, தமிழ், Tanglish — comma separated)
            </label>
            <textarea
              rows={2}
              value={form.aliases_raw}
              onChange={(e) => setForm({ ...form, aliases_raw: e.target.value })}
              placeholder="Tomato, Thakkali, Thakali, தக்காளி, Nattu Thakkali"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div className="space-y-2">
              <Input
                label="Product Image Path (Git) or URL"
                value={form.image_url}
                onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                placeholder="/assets/products/tomato.jpg"
                hint="Commit photos to public/assets/products/ in Git, or upload a small photo below."
              />
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-2 cursor-pointer rounded-xl border border-slate-300 bg-white hover:bg-cream-100 px-3 py-2 text-xs font-semibold">
                  <Upload className="w-4 h-4" />
                  <span>{uploadingImg ? 'Processing...' : 'Pick Local Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleImageUpload(e)}
                  />
                </label>
                {form.image_url && (
                  <img
                    src={form.image_url}
                    alt="Preview"
                    className="w-10 h-10 rounded-lg object-cover border"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs font-semibold text-slate-700 pt-2">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  className="rounded text-brand-700"
                />
                Active Product
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.is_visible_online}
                  onChange={(e) => setForm({ ...form, is_visible_online: e.target.checked })}
                  className="rounded text-brand-700"
                />
                Visible Online
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.allow_decimal_qty}
                  onChange={(e) => setForm({ ...form, allow_decimal_qty: e.target.checked })}
                  className="rounded text-brand-700"
                />
                Allow Fractional Qty
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.is_featured}
                  onChange={(e) => setForm({ ...form, is_featured: e.target.checked })}
                  className="rounded text-brand-700"
                />
                Featured Item
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Update Product' : 'Create Product'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Bulk Product & Opening Stock CSV Upload"
        subtitle="Upload multiple groceries, vegetables, units, prices, Tamil/Tanglish aliases, and opening stock at once."
        size="lg"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-cream-50 border border-cream-300 rounded-xl p-3">
            <div className="text-xs text-slate-600">
              <p className="font-semibold text-slate-800">Supported CSV Columns</p>
              <p className="mt-0.5 font-mono text-[11px] text-slate-600">
                name_en, name_ta, category, unit, purchase_price, selling_price, mrp, opening_stock, min_stock_level, sku, barcode, aliases
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              icon={<Download className="w-3.5 h-3.5" />}
              onClick={() => downloadCsvFile('pandian-products-sample.csv', PRODUCT_CSV_SAMPLE)}
            >
              Download Sample CSV
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-brand-700 text-brand-800 text-xs font-semibold cursor-pointer hover:bg-brand-50">
              <Upload className="w-4 h-4" />
              Choose .CSV File
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={handleBulkCsvFile}
              />
            </label>
            <span className="text-xs text-slate-400">or paste CSV rows below:</span>
          </div>

          <textarea
            rows={5}
            value={bulkCsvText}
            onChange={(e) => setBulkCsvText(e.target.value)}
            placeholder={PRODUCT_CSV_SAMPLE}
            className="w-full rounded-xl border border-cream-300 px-3 py-2 text-xs font-mono focus:ring-2 focus:ring-brand-500/30 focus:outline-none"
          />

          {bulkPreview.errors.length > 0 && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 space-y-1 max-h-36 overflow-y-auto">
              <p className="text-xs font-bold text-red-700">
                {bulkPreview.errors.length} Row Issue(s) Found
              </p>
              {bulkPreview.errors.map((err, idx) => (
                <p key={idx} className="text-xs text-red-700">
                  Row {err.rowNumber}
                  {err.identifier ? ` (${err.identifier})` : ''}: {err.message}
                </p>
              ))}
            </div>
          )}

          {bulkPreview.validRows.length > 0 && (
            <div className="border border-cream-300 rounded-xl overflow-hidden">
              <div className="px-3 py-2 bg-brand-50 border-b border-cream-300 text-xs font-bold text-brand-800">
                Preview: {bulkPreview.validRows.length} Valid Product(s) Ready to Import
              </div>
              <div className="max-h-48 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-cream-50 text-slate-500 border-b border-cream-200">
                    <tr>
                      <th className="py-1.5 px-3">Product</th>
                      <th className="py-1.5 px-3">Category</th>
                      <th className="py-1.5 px-3">Unit</th>
                      <th className="py-1.5 px-3 text-right">Sell Price</th>
                      <th className="py-1.5 px-3 text-right">Opening Stock</th>
                      <th className="py-1.5 px-3">Aliases</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cream-100">
                    {bulkPreview.validRows.map((row) => (
                      <tr key={row.rowNumber}>
                        <td className="py-1.5 px-3 font-medium text-slate-900">
                          {row.name_en} <span className="font-tamil text-slate-500">({row.name_ta})</span>
                        </td>
                        <td className="py-1.5 px-3">{row.category_name}</td>
                        <td className="py-1.5 px-3">{row.unit_code}</td>
                        <td className="py-1.5 px-3 text-right font-semibold">{formatINR(row.selling_price)}</td>
                        <td className="py-1.5 px-3 text-right">{row.initial_stock} {row.unit_code}</td>
                        <td className="py-1.5 px-3 text-slate-500">{row.aliases.slice(0, 3).join(', ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button variant="outline" onClick={() => setBulkOpen(false)}>
              Close
            </Button>
            <Button
              type="button"
              loading={bulkImporting}
              disabled={bulkPreview.validRows.length === 0}
              onClick={handleBulkImport}
            >
              Import {bulkPreview.validRows.length} Product(s)
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

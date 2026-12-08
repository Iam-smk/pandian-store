import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Edit2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { fetchCategories, saveCategory } from '@/services/catalogService';
import { useToast } from '@/contexts/ToastContext';
import type { Category } from '@/types/database';

export const CategoriesPage: React.FC = () => {
  const { showToast } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name_en: '',
    name_ta: '',
    description: '',
    sort_order: '1',
    is_active: true,
    show_on_storefront: true,
  });

  const load = useCallback(async () => {
    try {
      const list = await fetchCategories(false);
      setCategories(list);
    } catch (err) {
      showToast('Failed to load categories', 'error', err instanceof Error ? err.message : undefined);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const openModal = (cat?: Category) => {
    if (cat) {
      setEditing(cat);
      setForm({
        name_en: cat.name_en,
        name_ta: cat.name_ta,
        description: cat.description ?? '',
        sort_order: String(cat.sort_order),
        is_active: cat.is_active,
        show_on_storefront: cat.show_on_storefront,
      });
    } else {
      setEditing(null);
      setForm({
        name_en: '',
        name_ta: '',
        description: '',
        sort_order: String(categories.length + 1),
        is_active: true,
        show_on_storefront: true,
      });
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name_en.trim()) return;
    try {
      setSaving(true);
      await saveCategory({
        id: editing?.id,
        name_en: form.name_en,
        name_ta: form.name_ta,
        description: form.description,
        sort_order: Number(form.sort_order) || 1,
        is_active: form.is_active,
        show_on_storefront: form.show_on_storefront,
      });
      showToast(editing ? 'Category updated' : 'Category created', 'success');
      setModalOpen(false);
      await load();
    } catch (err) {
      showToast('Failed to save category', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Categories</h1>
          <p className="text-sm text-slate-500">
            Organize Vegetables, Rice, Dals, Spices & Household products dynamically.
          </p>
        </div>
        <Button icon={<Plus className="w-4 h-4" />} onClick={() => openModal()}>
          New Category
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {categories.map((cat) => (
          <Card key={cat.id} className="flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-slate-900">{cat.name_en}</h3>
                  {cat.name_ta && <p className="text-sm text-brand-700 font-tamil">{cat.name_ta}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => openModal(cat)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-cream-100"
                  aria-label={`Edit ${cat.name_en}`}
                >
                  <Edit2 className="w-4 h-4" />
                </button>
              </div>
              {cat.description && (
                <p className="text-xs text-slate-500 mt-2">{cat.description}</p>
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
              <div className="flex gap-1.5">
                <Badge variant={cat.is_active ? 'success' : 'neutral'}>
                  {cat.is_active ? 'Active' : 'Inactive'}
                </Badge>
                {cat.show_on_storefront && <Badge variant="info">Storefront</Badge>}
              </div>
              <span className="text-slate-400">Order #{cat.sort_order}</span>
            </div>
          </Card>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Category' : 'Add Category'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Category Name (English)"
            required
            value={form.name_en}
            onChange={(e) => setForm({ ...form, name_en: e.target.value })}
          />
          <Input
            label="Category Name (தமிழ்)"
            value={form.name_ta}
            onChange={(e) => setForm({ ...form, name_ta: e.target.value })}
          />
          <Input
            label="Description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <Input
            label="Display Order"
            type="number"
            value={form.sort_order}
            onChange={(e) => setForm({ ...form, sort_order: e.target.value })}
          />
          <div className="flex gap-4 text-xs font-semibold">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              />
              Active
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.show_on_storefront}
                onChange={(e) => setForm({ ...form, show_on_storefront: e.target.checked })}
              />
              Show on Storefront
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Category
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

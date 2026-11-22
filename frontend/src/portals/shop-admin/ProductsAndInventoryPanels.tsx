import React, { useEffect, useState } from 'react';
import {
  Archive,
  Copy,
  PackagePlus,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  FormTemplate,
  InventoryBalance,
  InventoryReservation,
  InventoryTransaction,
  ProductLifecycleStatus,
  ProductWithDetails,
  StockAdjustmentReason,
  StockAvailabilityStatus,
} from '../../../../shared/types/index.js';
import { formatINR, rupeesToPaise } from '../../../../shared/utils/money.js';
import { useCart, useConfig } from '../../contexts/AppContexts';
import { apiRequest } from '../../services/api';
import { StockStatusLabel } from '../../components/common/CommonUI';

const DEFAULT_IMAGES: Record<string, string> = {
  laptops: '/src/assets/images/product_ultrabook_silver_1795331319374.jpg',
  desktops: '/src/assets/images/product_desktop_workstation_1795331319566.jpg',
  monitors: '/src/assets/images/product_monitor_ips_1795331318910.jpg',
  components: '/src/assets/images/product_pc_components_1795331326162.jpg',
  accessories: '/src/assets/images/product_peripherals_combo_1795331319224.jpg',
};

export const AdminProductsPanel: React.FC = () => {
  const { categories, brands } = useConfig();
  const { showToast } = useCart();

  const [products, setProducts] = useState<ProductWithDetails[]>([]);
  const [templates, setTemplates] = useState<FormTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Create Product Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    sku: '',
    categorySlug: 'laptops',
    brandSlug: 'dell',
    modelNumber: '',
    shortDescription: '',
    fullDescription: '',
    warrantySummary: '1 Year Official Manufacturer India Warranty',
    gstRatePercent: 18,
    status: 'published' as ProductLifecycleStatus,
    featured: true,
    isDeal: false,
    imageUrl: DEFAULT_IMAGES.laptops,
    specifications: {} as Record<string, string>,
    variants: [
      {
        sku: '',
        label: '16GB RAM · 512GB SSD',
        mrpRupees: 69999,
        sellingRupees: 59999,
        initialStock: 5,
        lowStockThreshold: 2,
      },
    ],
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set('search', search);
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      const [prodRes, tplRes] = await Promise.all([
        apiRequest<{ items: ProductWithDetails[] }>(`/api/v1/catalog/admin/products?${qs.toString()}`),
        apiRequest<{ templates: FormTemplate[] }>('/api/v1/catalog/form-templates'),
      ]);
      setProducts(prodRes.items);
      setTemplates(tplRes.templates);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const activeTemplate = templates.find((t) => t.categorySlug === form.categorySlug);

  const handleStatusChange = async (productId: string, status: ProductLifecycleStatus) => {
    try {
      await apiRequest(`/api/v1/catalog/admin/products/${productId}/status`, {
        method: 'PATCH',
        body: { status },
      });
      showToast(`Product status changed to ${status}`);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const handleDuplicate = async (productId: string) => {
    try {
      await apiRequest(`/api/v1/catalog/admin/products/${productId}/duplicate`, { method: 'POST' });
      showToast('Product duplicated as Draft with unique SKUs');
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Duplicate failed');
    }
  };

  const handleDelete = async (productId: string, permanent: boolean) => {
    try {
      await apiRequest(`/api/v1/catalog/admin/products/${productId}?permanent=${permanent}`, {
        method: 'DELETE',
      });
      showToast(permanent ? 'Product permanently deleted' : 'Product safely archived');
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete blocked');
    }
  };

  const handleBulkStatus = async (status: ProductLifecycleStatus) => {
    if (selectedIds.length === 0) return;
    try {
      await apiRequest('/api/v1/catalog/admin/products/bulk-status', {
        method: 'POST',
        body: { productIds: selectedIds, status },
      });
      setSelectedIds([]);
      showToast(`Updated ${selectedIds.length} product(s) to ${status}`);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Bulk update failed');
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    setCreating(true);
    try {
      await apiRequest('/api/v1/catalog/admin/products', {
        method: 'POST',
        body: {
          name: form.name,
          sku: form.sku,
          categorySlug: form.categorySlug,
          brandSlug: form.brandSlug,
          modelNumber: form.modelNumber || undefined,
          shortDescription: form.shortDescription,
          fullDescription: form.fullDescription,
          warrantySummary: form.warrantySummary,
          gstRatePercent: form.gstRatePercent,
          status: form.status,
          featured: form.featured,
          isDeal: form.isDeal,
          isBestSeller: false,
          tags: [form.categorySlug, form.brandSlug],
          specifications: form.specifications,
          images: [{ url: form.imageUrl, alt: form.name, isPrimary: true, order: 1 }],
          variants: form.variants.map((v, i) => ({
            sku: v.sku || `${form.sku}-V${i + 1}`,
            label: v.label,
            attributes: { Config: v.label },
            mrpPaise: rupeesToPaise(v.mrpRupees),
            sellingPricePaise: rupeesToPaise(v.sellingRupees),
            initialStock: v.initialStock,
            lowStockThreshold: v.lowStockThreshold,
            active: true,
          })),
        },
      });
      setCreateOpen(false);
      showToast(`Created product "${form.name}"`);
      loadData();
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Unable to create product.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-slate-900">Products &amp; Catalogue</h1>
          <p className="text-sm text-slate-600">
            Manage multi-variant SKUs, dynamic category specifications, and lifecycle states independently
            from live inventory balances.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormErr(null);
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Add Product
        </button>
      </div>

      {/* Filters & Bulk Actions */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadData()}
            placeholder="Search by product name or SKU..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
        </div>
        <button
          type="button"
          onClick={loadData}
          className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50"
        >
          Search
        </button>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">All Lifecycle States</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="unpublished">Unpublished</option>
          <option value="archived">Archived</option>
          <option value="discontinued">Discontinued</option>
        </select>

        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2 ml-auto text-xs">
            <span className="font-semibold text-slate-700">{selectedIds.length} selected:</span>
            <button
              type="button"
              onClick={() => handleBulkStatus('published')}
              className="px-2.5 py-1.5 font-semibold bg-emerald-700 text-white rounded-md"
            >
              Publish
            </button>
            <button
              type="button"
              onClick={() => handleBulkStatus('archived')}
              className="px-2.5 py-1.5 font-semibold border border-slate-300 rounded-md"
            >
              Archive
            </button>
          </div>
        )}
      </div>

      {/* Catalogue Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
              <th className="py-3 px-4 w-8">
                <input
                  type="checkbox"
                  checked={products.length > 0 && selectedIds.length === products.length}
                  onChange={(e) =>
                    setSelectedIds(e.target.checked ? products.map((p) => p.id) : [])
                  }
                />
              </th>
              <th className="py-3 px-4">Product &amp; Parent SKU</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4">Lifecycle</th>
              <th className="py-3 px-4 text-right">Starting Price</th>
              <th className="py-3 px-4">Stock State</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-500">
                  Loading catalogue...
                </td>
              </tr>
            ) : products.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-500">
                  No products match the current filter.
                </td>
              </tr>
            ) : (
              products.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(p.id)}
                      onChange={(e) =>
                        setSelectedIds((prev) =>
                          e.target.checked ? [...prev, p.id] : prev.filter((x) => x !== p.id)
                        )
                      }
                    />
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900">{p.name}</p>
                    <p className="font-mono text-[11px] text-slate-500">
                      {p.sku} · {p.variants.length} variant(s)
                    </p>
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    {p.categoryName} · {p.brandName}
                  </td>
                  <td className="py-3 px-4">
                    <select
                      value={p.status}
                      onChange={(e) =>
                        handleStatusChange(p.id, e.target.value as ProductLifecycleStatus)
                      }
                      className="px-2 py-1 text-xs font-medium border border-slate-300 rounded bg-white capitalize"
                    >
                      <option value="draft">Draft</option>
                      <option value="published">Published</option>
                      <option value="unpublished">Unpublished</option>
                      <option value="archived">Archived</option>
                      <option value="discontinued">Discontinued</option>
                    </select>
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                    {formatINR(p.lowestEffectivePricePaise)}
                  </td>
                  <td className="py-3 px-4">
                    <StockStatusLabel
                      status={p.overallStockStatus}
                      available={p.totalAvailable}
                      showExactCount
                    />
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDuplicate(p.id)}
                        title="Duplicate product"
                        className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded hover:bg-slate-100"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(p.id, false)}
                        title="Archive product"
                        className="p-1.5 text-slate-600 hover:text-amber-700 border border-slate-200 rounded hover:bg-amber-50"
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(p.id, true)}
                        title="Permanent delete (blocked if referenced by orders)"
                        className="p-1.5 text-slate-600 hover:text-red-700 border border-slate-200 rounded hover:bg-red-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create Product Modal with Dynamic Category Spec Template */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-display font-bold text-slate-900">
                Create Product &amp; Dynamic Specifications
              </h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1 text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProduct} className="p-6 overflow-y-auto space-y-5 text-xs">
              {formErr && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 font-medium">
                  {formErr}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Product Name</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. HP Victus 15 Gaming Laptop (RTX 4050)"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Parent SKU</label>
                  <input
                    type="text"
                    required
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
                    placeholder="e.g. SC-LAP-HP-VIC15"
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Initial Lifecycle</label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as ProductLifecycleStatus })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="published">Published (Live)</option>
                    <option value="draft">Draft</option>
                    <option value="unpublished">Unpublished</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={form.categorySlug}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        categorySlug: e.target.value,
                        imageUrl: DEFAULT_IMAGES[e.target.value] || DEFAULT_IMAGES.laptops,
                        specifications: {},
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Brand</label>
                  <select
                    value={form.brandSlug}
                    onChange={(e) => setForm({ ...form, brandSlug: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {brands.map((b) => (
                      <option key={b.id} value={b.slug}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Short Description</label>
                  <input
                    type="text"
                    required
                    value={form.shortDescription}
                    onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                    placeholder="Concise summary for product card..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Full Description</label>
                  <textarea
                    required
                    rows={2}
                    value={form.fullDescription}
                    onChange={(e) => setForm({ ...form, fullDescription: e.target.value })}
                    placeholder="Detailed retail overview, warranty and included accessories..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Dynamic Specification Template Section */}
              {activeTemplate && (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                  <div>
                    <h3 className="font-display font-bold text-slate-900">
                      {activeTemplate.name} (Schema v{activeTemplate.schemaVersion})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Required specifications are validated on the backend when publishing.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {activeTemplate.fields.map((field) => (
                      <div key={field.key}>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {field.label} {field.required && <span className="text-red-600">*</span>}
                        </label>
                        {field.type === 'select' && field.options ? (
                          <select
                            required={field.required && form.status === 'published'}
                            value={form.specifications[field.key] || ''}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                specifications: {
                                  ...form.specifications,
                                  [field.key]: e.target.value,
                                },
                              })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                          >
                            <option value="">Select {field.label}</option>
                            {field.options.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            required={field.required && form.status === 'published'}
                            value={form.specifications[field.key] || ''}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                specifications: {
                                  ...form.specifications,
                                  [field.key]: e.target.value,
                                },
                              })
                            }
                            placeholder={field.placeholder || `Enter ${field.label}`}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Variants & Initial Stock */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-slate-900">Variants, Pricing (₹) &amp; Stock</h3>
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        variants: [
                          ...form.variants,
                          {
                            sku: '',
                            label: '32GB RAM · 1TB SSD',
                            mrpRupees: 79999,
                            sellingRupees: 68999,
                            initialStock: 3,
                            lowStockThreshold: 2,
                          },
                        ],
                      })
                    }
                    className="text-blue-800 font-semibold hover:underline"
                  >
                    + Add Variant
                  </button>
                </div>

                {form.variants.map((v, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 border border-slate-200 rounded-lg grid grid-cols-2 sm:grid-cols-6 gap-2.5"
                  >
                    <div className="col-span-2">
                      <label className="block text-[11px] text-slate-500">Variant SKU</label>
                      <input
                        type="text"
                        required
                        value={v.sku}
                        onChange={(e) => {
                          const next = [...form.variants];
                          next[idx].sku = e.target.value.toUpperCase();
                          setForm({ ...form, variants: next });
                        }}
                        placeholder="SC-LAP-V1"
                        className="w-full px-2 py-1.5 font-mono border border-slate-300 rounded"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[11px] text-slate-500">Configuration Label</label>
                      <input
                        type="text"
                        required
                        value={v.label}
                        onChange={(e) => {
                          const next = [...form.variants];
                          next[idx].label = e.target.value;
                          setForm({ ...form, variants: next });
                        }}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500">MRP (₹)</label>
                      <input
                        type="number"
                        required
                        min={1}
                        value={v.mrpRupees}
                        onChange={(e) => {
                          const next = [...form.variants];
                          next[idx].mrpRupees = Number(e.target.value);
                          setForm({ ...form, variants: next });
                        }}
                        className="w-full px-2 py-1.5 font-mono border border-slate-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500">Selling (₹)</label>
                      <input
                        type="number"
                        required
                        min={1}
                        value={v.sellingRupees}
                        onChange={(e) => {
                          const next = [...form.variants];
                          next[idx].sellingRupees = Number(e.target.value);
                          setForm({ ...form, variants: next });
                        }}
                        className="w-full px-2 py-1.5 font-mono border border-slate-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500">Opening Stock</label>
                      <input
                        type="number"
                        required
                        min={0}
                        value={v.initialStock}
                        onChange={(e) => {
                          const next = [...form.variants];
                          next[idx].initialStock = Number(e.target.value);
                          setForm({ ...form, variants: next });
                        }}
                        className="w-full px-2 py-1.5 font-mono border border-slate-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500">Low Threshold</label>
                      <input
                        type="number"
                        required
                        min={0}
                        value={v.lowStockThreshold}
                        onChange={(e) => {
                          const next = [...form.variants];
                          next[idx].lowStockThreshold = Number(e.target.value);
                          setForm({ ...form, variants: next });
                        }}
                        className="w-full px-2 py-1.5 font-mono border border-slate-300 rounded"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 font-semibold border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-5 py-2 font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                >
                  {creating ? 'Creating...' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

// ==================== INVENTORY & STOCK LEDGER PANEL ====================

interface BalanceRow extends InventoryBalance {
  available: number;
  stockStatus: StockAvailabilityStatus;
  productName: string;
  productStatus: string;
  variantLabel: string;
}

export const AdminInventoryPanel: React.FC = () => {
  const { showToast } = useCart();
  const [tab, setTab] = useState<'balances' | 'ledger' | 'reservations'>('balances');
  const [balances, setBalances] = useState<BalanceRow[]>([]);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [reservations, setReservations] = useState<InventoryReservation[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');

  const [adjustTarget, setAdjustTarget] = useState<BalanceRow | null>(null);
  const [delta, setDelta] = useState(5);
  const [reason, setReason] = useState<StockAdjustmentReason>('purchase_receipt');
  const [note, setNote] = useState('');
  const [newThreshold, setNewThreshold] = useState(3);

  const loadAll = async () => {
    const [bRes, tRes, rRes] = await Promise.all([
      apiRequest<{ items: BalanceRow[] }>(`/api/v1/inventory/balances?status=${statusFilter}`),
      apiRequest<{ transactions: InventoryTransaction[] }>('/api/v1/inventory/transactions?limit=80'),
      apiRequest<{ reservations: InventoryReservation[] }>('/api/v1/inventory/reservations'),
    ]);
    setBalances(bRes.items);
    setTransactions(tRes.transactions);
    setReservations(rRes.reservations);
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    try {
      await apiRequest('/api/v1/inventory/adjust', {
        method: 'POST',
        body: {
          productId: adjustTarget.productId,
          variantId: adjustTarget.variantId,
          delta: Number(delta),
          reason,
          note: note || undefined,
          lowStockThreshold: Number(newThreshold),
        },
      });
      showToast(`Stock adjusted (${delta > 0 ? `+${delta}` : delta}) for ${adjustTarget.sku}`);
      setAdjustTarget(null);
      setNote('');
      loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Stock adjustment failed');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-slate-900">Inventory &amp; Stock Ledger</h1>
          <p className="text-sm text-slate-600">
            SKU-level branch balances (On-Hand, Active Reservations, Available-to-Sell) with immutable
            audit history.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-300 bg-white rounded-lg hover:bg-slate-50"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Ledger
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs font-medium">
          {(
            [
              { id: 'balances', label: `SKU Balances (${balances.length})` },
              { id: 'ledger', label: `Movement Ledger (${transactions.length})` },
              { id: 'reservations', label: `Reservations (${reservations.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1.5 rounded-md transition-colors ${
                tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'balances' && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">All Stock States</option>
            <option value="in_stock">In Stock</option>
            <option value="low_stock">Low Stock</option>
            <option value="out_of_stock">Out of Stock</option>
          </select>
        )}
      </div>

      {tab === 'balances' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                <th className="py-3 px-4">SKU &amp; Product</th>
                <th className="py-3 px-4 text-right">On-Hand</th>
                <th className="py-3 px-4 text-right">Reserved</th>
                <th className="py-3 px-4 text-right">Available</th>
                <th className="py-3 px-4 text-right">Low Threshold</th>
                <th className="py-3 px-4">Derived State</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {balances.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900">{b.productName}</p>
                    <p className="font-mono text-[11px] text-slate-500">
                      {b.sku} · {b.variantLabel}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">{b.onHand}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">{b.reserved}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                    {b.available}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                    ≤ {b.lowStockThreshold}
                  </td>
                  <td className="py-3 px-4">
                    <StockStatusLabel status={b.stockStatus} />
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setAdjustTarget(b);
                        setDelta(5);
                        setReason('purchase_receipt');
                        setNewThreshold(b.lowStockThreshold);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-800 border border-slate-300 rounded-md hover:bg-slate-100 whitespace-nowrap"
                    >
                      <PackagePlus className="w-3.5 h-3.5" />
                      Receive / Adjust
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'ledger' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">SKU</th>
                <th className="py-3 px-4 text-right">Delta</th>
                <th className="py-3 px-4 text-right">On-Hand (Before → After)</th>
                <th className="py-3 px-4 text-right">Reserved</th>
                <th className="py-3 px-4">Reason &amp; Note</th>
                <th className="py-3 px-4">Staff / Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.map((t) => (
                <tr key={t.id}>
                  <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                    {new Date(t.createdAt).toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 px-4 font-mono font-semibold text-slate-800">{t.sku}</td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono font-bold tabular-nums ${
                      t.delta > 0 ? 'text-emerald-700' : t.delta < 0 ? 'text-red-700' : 'text-slate-600'
                    }`}
                  >
                    {t.delta > 0 ? `+${t.delta}` : t.delta}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                    {t.previousOnHand} → {t.newOnHand}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-700">
                    {t.previousReserved} → {t.newReserved}
                  </td>
                  <td className="py-2.5 px-4">
                    <span className="font-semibold text-slate-800">{t.reason.replace(/_/g, ' ')}</span>
                    {t.note && <p className="text-[11px] text-slate-500">{t.note}</p>}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">{t.actorName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'reservations' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                <th className="py-3 px-4">Reservation ID</th>
                <th className="py-3 px-4">Order ID</th>
                <th className="py-3 px-4">SKU</th>
                <th className="py-3 px-4 text-right">Qty</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Expires At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reservations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No checkout inventory reservations recorded yet.
                  </td>
                </tr>
              ) : (
                reservations.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 px-4 font-mono">{r.id}</td>
                    <td className="py-2.5 px-4 font-mono">{r.orderId}</td>
                    <td className="py-2.5 px-4 font-mono font-semibold">{r.sku}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{r.quantity}</td>
                    <td className="py-2.5 px-4 capitalize font-semibold">{r.status}</td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500">
                      {new Date(r.expiresAt).toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Controlled Stock Adjustment Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h2 className="text-sm font-display font-bold text-slate-900">
                Controlled Stock Adjustment
              </h2>
              <button type="button" onClick={() => setAdjustTarget(null)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleAdjustSubmit} className="p-5 space-y-4 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <p className="font-semibold text-slate-900">{adjustTarget.productName}</p>
                <p className="font-mono text-slate-500">
                  SKU: {adjustTarget.sku} · On-Hand: {adjustTarget.onHand} · Reserved:{' '}
                  {adjustTarget.reserved} · Available: {adjustTarget.available}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Quantity Delta (+ / −)
                  </label>
                  <input
                    type="number"
                    required
                    value={delta}
                    onChange={(e) => setDelta(Number(e.target.value))}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Low Stock Threshold</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={newThreshold}
                    onChange={(e) => setNewThreshold(Number(e.target.value))}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mandatory Reason Code</label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value as StockAdjustmentReason)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="purchase_receipt">Purchase / Stock Receipt (+)</option>
                  <option value="manual_stock_count">Manual Stock Count Correction</option>
                  <option value="damaged_goods">Damaged / Unsellable Goods (−)</option>
                  <option value="loss_shrinkage">Loss / Shrinkage (−)</option>
                  <option value="return_inspected_restock">Returned &amp; Inspected Sellable (+)</option>
                  <option value="correction">Administrative Correction</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Audit Note</label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Received distributor invoice #INV-409"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="px-4 py-2 font-semibold border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                >
                  Record Stock Movement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

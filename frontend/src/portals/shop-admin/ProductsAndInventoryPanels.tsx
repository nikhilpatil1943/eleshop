import React, { useEffect, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  ImagePlus,
  PackagePlus,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  FormTemplate,
  InventoryBalance,
  InventoryReservation,
  InventoryTransaction,
  MediaAssetRecord,
  ProductImage,
  ProductLifecycleStatus,
  ProductWithDetails,
  StockAdjustmentReason,
  StockAvailabilityStatus,
} from '../../../../shared/types/index.js';
import { formatINR, rupeesToPaise } from '../../../../shared/utils/money.js';
import { useCart, useConfig } from '../../contexts/AppContexts';
import { apiRequest, getAuthToken } from '../../services/api';
import { StockStatusLabel } from '../../components/common/CommonUI';

const DEFAULT_IMAGES: Record<string, string> = {
  laptops: '/src/assets/images/product_ultrabook_silver_1795331319374.jpg',
  desktops: '/src/assets/images/product_desktop_workstation_1795331319566.jpg',
  monitors: '/src/assets/images/product_monitor_ips_1795331318910.jpg',
  components: '/src/assets/images/product_pc_components_1795331326162.jpg',
  accessories: '/src/assets/images/product_peripherals_combo_1795331319224.jpg',
};

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

interface EditableVariant {
  id?: string;
  sku: string;
  label: string;
  mrpRupees: number;
  sellingRupees: number;
  initialStock: number;
  lowStockThreshold: number;
}

export const AdminProductsPanel: React.FC = () => {
  const { categories, brands } = useConfig();
  const { showToast } = useCart();

  const [products, setProducts] = useState<ProductWithDetails[]>([]);
  const [templates, setTemplates] = useState<FormTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Create / Edit Product Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  const emptyForm = {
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
    specifications: {} as Record<string, string>,
    images: [
      {
        id: 'img-default-1',
        url: DEFAULT_IMAGES.laptops,
        alt: 'Product preview image',
        isPrimary: true,
        order: 1,
      },
    ] as ProductImage[],
    variants: [
      {
        sku: '',
        label: '16GB RAM · 512GB SSD',
        mrpRupees: 69999,
        sellingRupees: 59999,
        initialStock: 5,
        lowStockThreshold: 2,
      },
    ] as EditableVariant[],
  };

  const [form, setForm] = useState(emptyForm);

  // CSV Bulk Import Modal
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState(
    'sku,name,categorySlug,brandSlug,status,variantSku,variantLabel,mrpInr,sellingPriceInr,initialStock,gstRatePercent,warrantySummary,shortDescription\nSC-ACC-CSV1,Logitech MX Keys S Wireless Keyboard,accessories,logitech,draft,SC-ACC-CSV1-BLK,Graphite Backlit,12995,10995,6,18,1 Year Brand Warranty,Illuminated wireless keyboard for developers and creators'
  );
  const [csvImporting, setCsvImporting] = useState(false);
  const [csvResult, setCsvResult] = useState<{
    totalRows: number;
    importedCount: number;
    errorCount: number;
    errors: Array<{ row: number; sku: string; message: string }>;
  } | null>(null);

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

  const openCreateModal = () => {
    setEditingProductId(null);
    setForm(emptyForm);
    setFormErr(null);
    setModalOpen(true);
  };

  const openEditModal = (product: ProductWithDetails) => {
    setEditingProductId(product.id);
    setFormErr(null);
    const stringSpecs: Record<string, string> = {};
    for (const [k, v] of Object.entries(product.specifications || {})) {
      stringSpecs[k] = Array.isArray(v) ? v.join(', ') : String(v ?? '');
    }
    setForm({
      name: product.name,
      sku: product.sku,
      categorySlug: product.categorySlug,
      brandSlug: product.brandSlug,
      modelNumber: product.modelNumber || '',
      shortDescription: product.shortDescription,
      fullDescription: product.fullDescription,
      warrantySummary: product.warrantySummary,
      gstRatePercent: product.gstRatePercent,
      status: product.status,
      featured: product.featured,
      isDeal: product.isDeal,
      specifications: stringSpecs,
      images:
        product.images.length > 0
          ? product.images
          : [
              {
                id: 'img-1',
                url: DEFAULT_IMAGES[product.categorySlug] || DEFAULT_IMAGES.laptops,
                alt: product.name,
                isPrimary: true,
                order: 1,
              },
            ],
      variants: product.variants.map((v) => ({
        id: v.id,
        sku: v.sku,
        label: v.label,
        mrpRupees: Math.round(v.mrpPaise / 100),
        sellingRupees: Math.round(v.sellingPricePaise / 100),
        initialStock: v.onHand,
        lowStockThreshold: v.lowStockThreshold,
      })),
    });
    setModalOpen(true);
  };

  const handleUploadImageFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingImage(true);
    setFormErr(null);
    try {
      const uploaded: ProductImage[] = [];
      for (const file of Array.from(files)) {
        const dataBase64 = await fileToBase64(file);
        const res = await apiRequest<{ asset: MediaAssetRecord }>('/api/v1/media/upload', {
          method: 'POST',
          body: {
            filename: file.name,
            mimeType: file.type || 'image/jpeg',
            dataBase64,
            alt: form.name || file.name,
          },
        });
        uploaded.push({
          id: res.asset.id,
          url: res.asset.url,
          alt: res.asset.alt || form.name || 'Product image',
          isPrimary: false,
          order: form.images.length + uploaded.length + 1,
        });
      }
      setForm((prev) => {
        const combined = [...prev.images, ...uploaded];
        if (!combined.some((i) => i.isPrimary) && combined.length > 0) {
          combined[0].isPrimary = true;
        }
        return { ...prev, images: combined.map((img, i) => ({ ...img, order: i + 1 })) };
      });
      showToast(`Uploaded ${uploaded.length} image(s) successfully`);
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingImage(false);
    }
  };

  const setCoverImage = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      images: prev.images.map((img, i) => ({ ...img, isPrimary: i === idx })),
    }));
  };

  const moveImage = (idx: number, dir: -1 | 1) => {
    setForm((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.images.length) return prev;
      const copy = [...prev.images];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return { ...prev, images: copy.map((img, i) => ({ ...img, order: i + 1 })) };
    });
  };

  const removeImage = (idx: number) => {
    setForm((prev) => {
      const next = prev.images.filter((_, i) => i !== idx);
      if (next.length > 0 && !next.some((i) => i.isPrimary)) {
        next[0].isPrimary = true;
      }
      return { ...prev, images: next.map((img, i) => ({ ...img, order: i + 1 })) };
    });
  };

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

  const handleExportCsv = async () => {
    try {
      const token = getAuthToken();
      const res = await fetch('/api/v1/catalog/admin/products/export-csv', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (!res.ok) throw new Error('CSV export failed.');
      const text = await res.text();
      const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'sarwadnya-products.csv';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Exported product catalogue CSV');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed');
    }
  };

  const handleImportCsv = async () => {
    setCsvImporting(true);
    setCsvResult(null);
    try {
      const res = await apiRequest<{
        totalRows: number;
        importedCount: number;
        errorCount: number;
        errors: Array<{ row: number; sku: string; message: string }>;
      }>('/api/v1/catalog/admin/products/import-csv', {
        method: 'POST',
        body: { csvText },
      });
      setCsvResult(res);
      showToast(`Imported ${res.importedCount} of ${res.totalRows} row(s)`);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'CSV import failed');
    } finally {
      setCsvImporting(false);
    }
  };

  const downloadErrorReport = () => {
    if (!csvResult || csvResult.errors.length === 0) return;
    const lines = ['row,sku,error', ...csvResult.errors.map((e) => `${e.row},"${e.sku}","${e.message.replace(/"/g, '""')}"`)];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'csv-import-errors.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    if (form.images.length === 0) {
      setFormErr('Please upload or include at least one product image.');
      return;
    }
    setSaving(true);
    try {
      const orderedImages = [...form.images]
        .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.order - b.order)
        .map((img, i) => ({ ...img, isPrimary: i === 0, order: i + 1 }));

      const payload = {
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
        images: orderedImages,
        variants: form.variants.map((v, i) => ({
          id: v.id,
          sku: v.sku || `${form.sku}-V${i + 1}`,
          label: v.label,
          attributes: { Config: v.label },
          mrpPaise: rupeesToPaise(v.mrpRupees),
          sellingPricePaise: rupeesToPaise(v.sellingRupees),
          initialStock: v.initialStock,
          lowStockThreshold: v.lowStockThreshold,
          active: true,
        })),
      };

      if (editingProductId) {
        await apiRequest(`/api/v1/catalog/admin/products/${editingProductId}`, {
          method: 'PUT',
          body: payload,
        });
        showToast(`Updated product "${form.name}"`);
      } else {
        await apiRequest('/api/v1/catalog/admin/products', {
          method: 'POST',
          body: payload,
        });
        showToast(`Created product "${form.name}"`);
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-display font-bold text-slate-900">Products &amp; Catalogue</h1>
          <p className="text-sm text-slate-600">
            Create, edit, upload local images, manage lifecycle states, or bulk import/export via CSV.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setCsvResult(null);
              setCsvOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
          >
            <Upload className="w-3.5 h-3.5" />
            Bulk CSV Import
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#102A43] hover:bg-[#1B4F9C] rounded-lg whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        </div>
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

      {/* Mobile Card List (Zero Horizontal Overflow on Phones) */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
            Loading catalogue...
          </div>
        ) : (
          products.map((p) => (
            <div key={p.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 text-sm">{p.name}</p>
                  <p className="font-mono text-[11px] text-slate-500">
                    {p.sku} · {p.categoryName} · {p.variants.length} variant(s)
                  </p>
                </div>
                <span className="font-mono font-bold tabular-nums text-slate-900 shrink-0">
                  {formatINR(p.lowestEffectivePricePaise)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <StockStatusLabel status={p.overallStockStatus} available={p.totalAvailable} showExactCount />
                <select
                  value={p.status}
                  onChange={(e) => handleStatusChange(p.id, e.target.value as ProductLifecycleStatus)}
                  className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded bg-white capitalize"
                >
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="unpublished">Unpublished</option>
                  <option value="archived">Archived</option>
                  <option value="discontinued">Discontinued</option>
                </select>
              </div>
              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => openEditModal(p)}
                  className="flex-1 py-2 font-semibold border border-slate-300 rounded-lg inline-flex items-center justify-center gap-1"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicate(p.id)}
                  className="flex-1 py-2 font-semibold border border-slate-300 rounded-lg inline-flex items-center justify-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(p.id, false)}
                  className="px-3 py-2 font-semibold border border-amber-300 text-amber-800 rounded-lg"
                >
                  Archive
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Catalogue Table */}
      <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-x-auto">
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
                    <div className="flex items-center gap-2.5">
                      {p.images[0]?.url && (
                        <img
                          src={p.images[0].url}
                          alt={p.name}
                          className="w-10 h-8 object-cover rounded border border-slate-200 shrink-0"
                        />
                      )}
                      <div>
                        <p className="font-semibold text-slate-900">{p.name}</p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {p.sku} · {p.variants.length} variant(s) · {p.images.length} img
                        </p>
                      </div>
                    </div>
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
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(p)}
                        title="Edit product"
                        className="p-1.5 text-slate-600 hover:text-[#1B4F9C] border border-slate-200 rounded hover:bg-blue-50"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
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

      {/* Create / Edit Product Modal with Multi-Image Local Upload & Dynamic Specs */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-2xl max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-display font-bold text-slate-900">
                {editingProductId ? 'Edit Product Details & Media' : 'Create Product & Dynamic Specifications'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-6 overflow-y-auto space-y-5 text-xs">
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
                  <label className="block font-semibold text-slate-700 mb-1">Lifecycle State</label>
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
                    <option value="archived">Archived</option>
                    <option value="discontinued">Discontinued</option>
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
                        specifications: editingProductId ? form.specifications : {},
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
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Multi-Image Local/Cloudinary Upload Manager */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display font-bold text-slate-900">
                      Product Gallery ({form.images.length})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Upload JPG, PNG, WebP, or SVG (max 5 MB). Saved to local storage automatically (or
                      Cloudinary when configured).
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-white bg-[#102A43] hover:bg-[#1B4F9C] rounded-lg cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5" />
                    {uploadingImage ? 'Uploading...' : 'Upload Images'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/svg+xml"
                      multiple
                      disabled={uploadingImage}
                      onChange={(e) => handleUploadImageFiles(e.target.files)}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="space-y-2">
                  {form.images.map((img, idx) => (
                    <div
                      key={`${img.id}-${idx}`}
                      className="flex flex-wrap sm:flex-nowrap items-center gap-3 p-2.5 bg-white border border-slate-200 rounded-lg"
                    >
                      <img
                        src={img.url}
                        alt={img.alt}
                        className="w-14 h-11 object-cover rounded border border-slate-200 shrink-0"
                      />
                      <div className="flex-1 min-w-0 space-y-1">
                        <input
                          type="text"
                          value={img.alt}
                          onChange={(e) => {
                            const next = [...form.images];
                            next[idx] = { ...img, alt: e.target.value };
                            setForm({ ...form, images: next });
                          }}
                          placeholder="Image alt text"
                          className="w-full px-2 py-1 text-[11px] border border-slate-300 rounded"
                        />
                        <p className="text-[10px] font-mono text-slate-400 truncate">{img.url}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setCoverImage(idx)}
                          title="Set as cover image"
                          className={`px-2 py-1 text-[11px] font-semibold rounded border ${
                            img.isPrimary
                              ? 'bg-amber-50 border-amber-300 text-amber-800'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <Star className={`w-3 h-3 inline mr-0.5 ${img.isPrimary ? 'fill-amber-500' : ''}`} />
                          {img.isPrimary ? 'Cover' : 'Set Cover'}
                        </button>
                        <button
                          type="button"
                          onClick={() => moveImage(idx, -1)}
                          className="p-1 border border-slate-200 rounded hover:bg-slate-50"
                          aria-label="Move image up"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveImage(idx, 1)}
                          className="p-1 border border-slate-200 rounded hover:bg-slate-50"
                          aria-label="Move image down"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeImage(idx)}
                          className="p-1 border border-red-200 text-red-600 rounded hover:bg-red-50"
                          aria-label="Remove image"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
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

              {/* Variants & Pricing */}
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
                    className="text-[#1B4F9C] font-semibold hover:underline"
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
                    {!editingProductId && (
                      <>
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
                      </>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 font-semibold border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingImage}
                  className="px-5 py-2 font-semibold text-white bg-[#102A43] rounded-lg hover:bg-[#1B4F9C] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingProductId ? 'Save Changes' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk CSV Import Modal */}
      {csvOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-display font-bold text-slate-900">
                Bulk Product CSV Import
              </h2>
              <button type="button" onClick={() => setCsvOpen(false)} className="p-1 text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <p className="text-slate-600">
                Upload a CSV file or paste rows below. Required columns: <code className="font-mono">sku, name, mrpInr, sellingPriceInr</code>. Duplicate SKUs are detected safely and returned in a downloadable row-level error report.
              </p>

              <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer hover:bg-slate-50">
                <Upload className="w-3.5 h-3.5" />
                Load .csv File
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setCsvText(await f.text());
                  }}
                />
              </label>

              <textarea
                rows={7}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full p-3 font-mono text-[11px] border border-slate-300 rounded-lg"
              />

              {csvResult && (
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-slate-900">
                      Imported {csvResult.importedCount} / {csvResult.totalRows} row(s) ·{' '}
                      <span className={csvResult.errorCount > 0 ? 'text-red-700' : 'text-emerald-700'}>
                        {csvResult.errorCount} error(s)
                      </span>
                    </p>
                    {csvResult.errorCount > 0 && (
                      <button
                        type="button"
                        onClick={downloadErrorReport}
                        className="inline-flex items-center gap-1 px-2.5 py-1 font-semibold border border-red-300 text-red-700 rounded hover:bg-red-50"
                      >
                        <Download className="w-3 h-3" />
                        Download Error Report CSV
                      </button>
                    )}
                  </div>
                  {csvResult.errors.length > 0 && (
                    <ul className="space-y-1 text-[11px] text-red-700 max-h-32 overflow-y-auto">
                      {csvResult.errors.map((err, i) => (
                        <li key={i}>
                          Row {err.row} ({err.sku}): {err.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setCsvOpen(false)}
                  className="px-4 py-2 font-semibold border border-slate-300 rounded-lg"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={csvImporting}
                  onClick={handleImportCsv}
                  className="px-5 py-2 font-semibold text-white bg-[#102A43] hover:bg-[#1B4F9C] rounded-lg disabled:opacity-60"
                >
                  {csvImporting ? 'Importing...' : 'Run Bulk Import'}
                </button>
              </div>
            </div>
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
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs font-medium">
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
        <>
          <div className="md:hidden space-y-3">
            {balances.map((b) => (
              <div key={b.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">{b.productName}</p>
                    <p className="font-mono text-[11px] text-slate-500">
                      {b.sku} · {b.variantLabel}
                    </p>
                  </div>
                  <StockStatusLabel status={b.stockStatus} />
                </div>
                <div className="grid grid-cols-3 gap-2 p-2.5 bg-slate-50 rounded-lg text-center font-mono">
                  <div>
                    <p className="text-[10px] text-slate-500">On-Hand</p>
                    <p className="font-bold text-slate-900">{b.onHand}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">Reserved</p>
                    <p className="font-bold text-amber-700">{b.reserved}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">Available</p>
                    <p className="font-bold text-emerald-700">{b.available}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAdjustTarget(b);
                    setDelta(5);
                    setReason('purchase_receipt');
                    setNewThreshold(b.lowStockThreshold);
                  }}
                  className="w-full py-2 font-semibold border border-slate-300 rounded-lg inline-flex items-center justify-center gap-1.5"
                >
                  <PackagePlus className="w-3.5 h-3.5" />
                  Receive / Adjust Stock
                </button>
              </div>
            ))}
          </div>

          <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-x-auto">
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
        </>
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
                  <label className="block font-semibold text-slate-700 mb-1">Low-Stock Alert ≤</label>
                  <input
                    type="number"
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
                  <option value="purchase_receipt">Purchase Receipt (New Stock Inward)</option>
                  <option value="manual_stock_count">Manual Stock Count Reconciliation</option>
                  <option value="return_inspected_restock">Inspected Return Restock</option>
                  <option value="damaged_goods">Damaged Goods Write-Off</option>
                  <option value="loss_shrinkage">Loss / Shrinkage</option>
                  <option value="correction">Inventory Correction</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Audit Note (Optional)</label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Supplier invoice # or inspection remark..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="px-4 py-2 font-semibold border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 font-semibold text-white bg-[#102A43] rounded-lg hover:bg-[#1B4F9C]"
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

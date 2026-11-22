import type {
  Product,
  ProductLifecycleStatus,
  ProductWithDetails,
  StockAvailabilityStatus,
  UserRole,
  VariantWithStock,
} from '../../../shared/types/index.js';
import { storeRepo, type DatabaseState } from '../repositories/store.repository.js';
import { generateId, slugify } from '../utils/crypto.js';
import { AppError } from './errors.js';
import { deriveAvailableQuantity, deriveStockStatus, expireStaleReservationsInState } from './inventory.service.js';
import { calculateVariantPrice } from './pricing.service.js';

export function enrichProduct(product: Product, state: DatabaseState): ProductWithDetails {
  const category = state.categories.find((c) => c.slug === product.categorySlug);
  const brand = state.brands.find((b) => b.slug === product.brandSlug);

  const variants: VariantWithStock[] = product.variants.map((variant) => {
    const balance = state.inventoryBalances.find(
      (b) => b.productId === product.id && b.variantId === variant.id
    );
    const onHand = balance?.onHand ?? 0;
    const reserved = balance?.reserved ?? 0;
    const lowStockThreshold = balance?.lowStockThreshold ?? 3;
    const available = balance ? deriveAvailableQuantity(balance) : 0;
    const stockStatus: StockAvailabilityStatus = balance ? deriveStockStatus(balance) : 'out_of_stock';
    const effectivePrice = calculateVariantPrice(
      product,
      variant,
      state.campaigns,
      state.businessConfig
    );

    return {
      ...variant,
      onHand,
      reserved,
      available,
      lowStockThreshold,
      stockStatus,
      effectivePrice,
    };
  });

  const activeVariants = variants.filter((v) => v.active);
  const pool = activeVariants.length > 0 ? activeVariants : variants;

  const lowestEffectivePricePaise =
    pool.length > 0 ? Math.min(...pool.map((v) => v.effectivePrice.finalUnitPricePaise)) : 0;
  const highestMrpPaise = pool.length > 0 ? Math.max(...pool.map((v) => v.mrpPaise)) : 0;
  const totalAvailable = pool.reduce((sum, v) => sum + v.available, 0);

  let overallStockStatus: StockAvailabilityStatus = 'out_of_stock';
  if (pool.some((v) => v.stockStatus === 'in_stock')) {
    overallStockStatus = 'in_stock';
  } else if (pool.some((v) => v.stockStatus === 'low_stock')) {
    overallStockStatus = 'low_stock';
  }

  const approvedReviews = state.reviews.filter((r) => r.productId === product.id && r.approved);
  const reviewCount = approvedReviews.length;
  const averageRating =
    reviewCount > 0
      ? Number((approvedReviews.reduce((s, r) => s + r.rating, 0) / reviewCount).toFixed(1))
      : 0;

  return {
    ...product,
    categoryName: category?.name || product.categorySlug,
    brandName: brand?.name || product.brandSlug,
    variants,
    lowestEffectivePricePaise,
    highestMrpPaise,
    overallStockStatus,
    totalAvailable,
    averageRating,
    reviewCount,
  };
}

function validateSpecsAgainstTemplate(
  state: DatabaseState,
  categorySlug: string,
  specifications: Record<string, unknown>,
  strictRequired: boolean
): number {
  const template = state.formTemplates.find((t) => t.categorySlug === categorySlug);
  if (!template) return 1;

  if (strictRequired) {
    const missing: string[] = [];
    for (const field of template.fields) {
      if (field.required) {
        const val = specifications[field.key];
        if (val === undefined || val === null || val === '') {
          missing.push(field.label);
        }
      }
    }
    if (missing.length > 0) {
      throw new AppError(
        400,
        'MISSING_REQUIRED_SPECS',
        `Missing required ${template.name} specification(s): ${missing.join(', ')}.`,
        { missingFields: missing }
      );
    }
  }
  return template.schemaVersion;
}

export const catalogService = {
  async listPublicProducts(filters: {
    search?: string;
    category?: string;
    brand?: string;
    minPricePaise?: number;
    maxPricePaise?: number;
    availability?: 'in_stock' | 'all';
    featured?: boolean;
    deals?: boolean;
    sort?: 'featured' | 'price_asc' | 'price_desc' | 'newest';
    page?: number;
    limit?: number;
  }) {
    return storeRepo.mutate((state) => {
      expireStaleReservationsInState(state);

      const refurbishedEnabled =
        state.businessConfig.features.platformAllowed.refurbishedProducts &&
        state.businessConfig.features.shopEnabled.refurbishedProducts;

      let items = state.products
        .filter((p) => p.status === 'published')
        .filter((p) => (p.isRefurbished ? refurbishedEnabled : true))
        .map((p) => enrichProduct(p, state));

      if (filters.category && filters.category !== 'all') {
        items = items.filter((p) => p.categorySlug === filters.category);
      }
      if (filters.brand && filters.brand !== 'all') {
        items = items.filter((p) => p.brandSlug === filters.brand);
      }
      if (filters.featured) {
        items = items.filter((p) => p.featured);
      }
      if (filters.deals) {
        items = items.filter(
          (p) =>
            p.isDeal ||
            p.variants.some((v) => v.effectivePrice.campaignDiscountPaise > 0)
        );
      }
      if (filters.search && filters.search.trim()) {
        const q = filters.search.trim().toLowerCase();
        items = items.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.shortDescription.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            (p.brandName || '').toLowerCase().includes(q) ||
            (p.categoryName || '').toLowerCase().includes(q) ||
            p.tags.some((t) => t.toLowerCase().includes(q)) ||
            Object.values(p.specifications).some((v) => String(v).toLowerCase().includes(q))
        );
      }
      if (filters.availability === 'in_stock') {
        items = items.filter((p) => p.overallStockStatus !== 'out_of_stock');
      }
      if (typeof filters.minPricePaise === 'number') {
        items = items.filter((p) => p.lowestEffectivePricePaise >= filters.minPricePaise!);
      }
      if (typeof filters.maxPricePaise === 'number') {
        items = items.filter((p) => p.lowestEffectivePricePaise <= filters.maxPricePaise!);
      }

      switch (filters.sort) {
        case 'price_asc':
          items.sort((a, b) => a.lowestEffectivePricePaise - b.lowestEffectivePricePaise);
          break;
        case 'price_desc':
          items.sort((a, b) => b.lowestEffectivePricePaise - a.lowestEffectivePricePaise);
          break;
        case 'newest':
          items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          break;
        default:
          items.sort((a, b) => Number(b.featured) - Number(a.featured) || Number(b.isBestSeller) - Number(a.isBestSeller));
      }

      const page = Math.max(1, filters.page || 1);
      const limit = Math.min(48, Math.max(1, filters.limit || 24));
      const total = items.length;
      const start = (page - 1) * limit;
      return {
        items: items.slice(start, start + limit),
        pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      };
    });
  },

  async getPublicProductBySlug(slugOrId: string) {
    return storeRepo.mutate((state) => {
      expireStaleReservationsInState(state);
      const product = state.products.find(
        (p) => (p.slug === slugOrId || p.id === slugOrId) && p.status === 'published'
      );
      if (!product) {
        throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found or currently unavailable.');
      }
      const enriched = enrichProduct(product, state);
      const reviews = state.reviews.filter((r) => r.productId === product.id && r.approved);
      const related = state.products
        .filter((p) => p.id !== product.id && p.status === 'published' && p.categorySlug === product.categorySlug)
        .slice(0, 3)
        .map((p) => enrichProduct(p, state));
      return { product: enriched, reviews, related };
    });
  },

  async listAdminProducts(filters: {
    search?: string;
    category?: string;
    brand?: string;
    status?: ProductLifecycleStatus | 'all';
    stockStatus?: StockAvailabilityStatus | 'all';
  }) {
    return storeRepo.mutate((state) => {
      expireStaleReservationsInState(state);
      let items = state.products.map((p) => enrichProduct(p, state));

      if (filters.category && filters.category !== 'all') {
        items = items.filter((p) => p.categorySlug === filters.category);
      }
      if (filters.brand && filters.brand !== 'all') {
        items = items.filter((p) => p.brandSlug === filters.brand);
      }
      if (filters.status && filters.status !== 'all') {
        items = items.filter((p) => p.status === filters.status);
      }
      if (filters.stockStatus && filters.stockStatus !== 'all') {
        items = items.filter((p) => p.overallStockStatus === filters.stockStatus);
      }
      if (filters.search && filters.search.trim()) {
        const q = filters.search.trim().toLowerCase();
        items = items.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            p.variants.some((v) => v.sku.toLowerCase().includes(q))
        );
      }

      items.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      return items;
    });
  },

  async createProduct(
    input: {
      sku: string;
      slug?: string;
      name: string;
      shortDescription: string;
      fullDescription: string;
      categorySlug: string;
      brandSlug: string;
      modelNumber?: string;
      tags: string[];
      status: ProductLifecycleStatus;
      featured: boolean;
      isDeal: boolean;
      isBestSeller: boolean;
      isRefurbished?: boolean;
      refurbishedGrade?: 'A+' | 'A' | 'B';
      warrantySummary: string;
      gstRatePercent: number;
      weightGrams?: number;
      specifications: Record<string, string | number | boolean | string[]>;
      images: Array<{ id?: string; url: string; alt: string; caption?: string; isPrimary: boolean; order: number }>;
      variants: Array<{
        id?: string;
        sku: string;
        label: string;
        attributes: Record<string, string>;
        mrpPaise: number;
        sellingPricePaise: number;
        promoPricePaise?: number | null;
        barcode?: string;
        imageUrl?: string;
        allowBackorder?: boolean;
        active?: boolean;
        initialStock?: number;
        lowStockThreshold?: number;
      }>;
    },
    actor: { id: string; name: string; role: UserRole }
  ) {
    return storeRepo.mutate((state) => {
      const normalizedParentSku = input.sku.trim().toUpperCase();
      if (state.products.some((p) => p.sku.toUpperCase() === normalizedParentSku)) {
        throw new AppError(409, 'DUPLICATE_SKU', `A product with SKU "${normalizedParentSku}" already exists.`);
      }

      // Check variant SKU uniqueness globally and within payload
      const existingVariantSkus = new Set(
        state.products.flatMap((p) => p.variants.map((v) => v.sku.toUpperCase()))
      );
      const localSkus = new Set<string>();
      for (const v of input.variants) {
        const vSku = v.sku.trim().toUpperCase();
        if (localSkus.has(vSku) || existingVariantSkus.has(vSku)) {
          throw new AppError(409, 'DUPLICATE_VARIANT_SKU', `Variant SKU "${vSku}" is already in use.`);
        }
        localSkus.add(vSku);
      }

      const templateVersion = validateSpecsAgainstTemplate(
        state,
        input.categorySlug,
        input.specifications,
        input.status === 'published'
      );

      const now = new Date().toISOString();
      const baseSlug = slugify(input.slug || input.name);
      const uniqueSlug = state.products.some((p) => p.slug === baseSlug)
        ? `${baseSlug}-${generateId('s').slice(-4)}`
        : baseSlug;

      const productId = generateId('prod');
      const branchId = state.businessConfig.branch.branchId;

      const variants: Product['variants'] = [];
      for (const v of input.variants) {
        const variantId = v.id || generateId('var');
        const variantSku = v.sku.trim().toUpperCase();
        const initialStock = Math.max(0, v.initialStock ?? 0);
        const lowStockThreshold = Math.max(0, v.lowStockThreshold ?? 3);

        variants.push({
          id: variantId,
          sku: variantSku,
          label: v.label,
          attributes: v.attributes || {},
          mrpPaise: v.mrpPaise,
          sellingPricePaise: v.sellingPricePaise,
          promoPricePaise: v.promoPricePaise ?? null,
          barcode: v.barcode,
          imageUrl: v.imageUrl,
          allowBackorder: Boolean(v.allowBackorder),
          active: v.active ?? true,
        });

        state.inventoryBalances.push({
          id: `inv-${variantId}`,
          productId,
          variantId,
          sku: variantSku,
          branchId,
          onHand: initialStock,
          reserved: 0,
          damaged: 0,
          lowStockThreshold,
          updatedAt: now,
        });

        state.inventoryTransactions.unshift({
          id: generateId('txn'),
          productId,
          variantId,
          sku: variantSku,
          branchId,
          delta: initialStock,
          previousOnHand: 0,
          newOnHand: initialStock,
          previousReserved: 0,
          newReserved: 0,
          reason: 'opening_stock',
          note: `Opening stock recorded on product creation (${input.name})`,
          actorId: actor.id,
          actorName: actor.name,
          createdAt: now,
        });
      }

      const product: Product = {
        id: productId,
        sku: normalizedParentSku,
        slug: uniqueSlug,
        name: input.name,
        shortDescription: input.shortDescription,
        fullDescription: input.fullDescription,
        categorySlug: input.categorySlug,
        brandSlug: input.brandSlug,
        modelNumber: input.modelNumber,
        tags: input.tags || [],
        status: input.status,
        featured: input.featured,
        isDeal: input.isDeal,
        isBestSeller: input.isBestSeller,
        isRefurbished: input.isRefurbished,
        refurbishedGrade: input.refurbishedGrade,
        warrantySummary: input.warrantySummary,
        gstRatePercent: input.gstRatePercent,
        weightGrams: input.weightGrams,
        specTemplateVersion: templateVersion,
        specifications: input.specifications,
        images: input.images.map((img, i) => ({
          id: img.id || generateId('img'),
          url: img.url,
          alt: img.alt,
          caption: img.caption,
          isPrimary: i === 0 ? true : img.isPrimary,
          order: img.order ?? i + 1,
        })),
        variants,
        createdAt: now,
        updatedAt: now,
        archivedAt: input.status === 'archived' ? now : null,
      };

      state.products.unshift(product);
      state.auditLogs.unshift({
        id: generateId('aud'),
        action: 'PRODUCT_CREATED',
        entityType: 'Product',
        entityId: product.id,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        details: { name: product.name, sku: product.sku, status: product.status, variantCount: variants.length },
        createdAt: now,
      });

      return enrichProduct(product, state);
    });
  },

  async updateProduct(
    productId: string,
    updates: Partial<Product>,
    actor: { id: string; name: string; role: UserRole }
  ) {
    return storeRepo.mutate((state) => {
      const product = state.products.find((p) => p.id === productId);
      if (!product) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');

      const nextStatus = updates.status ?? product.status;
      const nextSpecs = updates.specifications ?? product.specifications;
      const nextCat = updates.categorySlug ?? product.categorySlug;

      if (nextStatus === 'published') {
        validateSpecsAgainstTemplate(state, nextCat, nextSpecs, true);
      }

      const now = new Date().toISOString();
      Object.assign(product, {
        ...updates,
        id: product.id,
        createdAt: product.createdAt,
        updatedAt: now,
        archivedAt: nextStatus === 'archived' ? product.archivedAt || now : null,
      });

      state.auditLogs.unshift({
        id: generateId('aud'),
        action: 'PRODUCT_UPDATED',
        entityType: 'Product',
        entityId: product.id,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        details: { status: product.status, name: product.name },
        createdAt: now,
      });

      return enrichProduct(product, state);
    });
  },

  async updateProductStatus(
    productId: string,
    status: ProductLifecycleStatus,
    actor: { id: string; name: string; role: UserRole }
  ) {
    return this.updateProduct(productId, { status }, actor);
  },

  async duplicateProduct(productId: string, actor: { id: string; name: string; role: UserRole }) {
    return storeRepo.mutate((state) => {
      const source = state.products.find((p) => p.id === productId);
      if (!source) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');

      const suffix = generateId('dup').slice(-4).toUpperCase();
      const now = new Date().toISOString();
      const newId = generateId('prod');
      const branchId = state.businessConfig.branch.branchId;

      const clonedVariants = source.variants.map((v) => {
        const newVarId = generateId('var');
        const newSku = `${v.sku}-COPY-${suffix}`;
        state.inventoryBalances.push({
          id: `inv-${newVarId}`,
          productId: newId,
          variantId: newVarId,
          sku: newSku,
          branchId,
          onHand: 0,
          reserved: 0,
          damaged: 0,
          lowStockThreshold: 3,
          updatedAt: now,
        });
        return { ...v, id: newVarId, sku: newSku };
      });

      const cloned: Product = {
        ...source,
        id: newId,
        sku: `${source.sku}-COPY-${suffix}`,
        slug: `${source.slug}-copy-${suffix.toLowerCase()}`,
        name: `${source.name} (Copy)`,
        status: 'draft',
        featured: false,
        variants: clonedVariants,
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
      };

      state.products.unshift(cloned);
      state.auditLogs.unshift({
        id: generateId('aud'),
        action: 'PRODUCT_DUPLICATED',
        entityType: 'Product',
        entityId: cloned.id,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        details: { sourceProductId: source.id, newSku: cloned.sku },
        createdAt: now,
      });

      return enrichProduct(cloned, state);
    });
  },

  async deleteOrArchiveProduct(
    productId: string,
    permanent: boolean,
    actor: { id: string; name: string; role: UserRole }
  ) {
    return storeRepo.mutate((state) => {
      const idx = state.products.findIndex((p) => p.id === productId);
      if (idx === -1) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
      const product = state.products[idx];

      const referencedInOrders = state.orders.some((o) =>
        o.items.some((item) => item.productId === productId)
      );

      if (permanent && referencedInOrders) {
        throw new AppError(
          409,
          'PRODUCT_REFERENCED_BY_ORDERS',
          'This product is referenced by historical orders and cannot be permanently deleted. Archive it instead to preserve invoice integrity.'
        );
      }

      const now = new Date().toISOString();
      if (!permanent) {
        product.status = 'archived';
        product.archivedAt = now;
        product.updatedAt = now;
        state.auditLogs.unshift({
          id: generateId('aud'),
          action: 'PRODUCT_ARCHIVED',
          entityType: 'Product',
          entityId: product.id,
          actorId: actor.id,
          actorName: actor.name,
          actorRole: actor.role,
          details: { sku: product.sku },
          createdAt: now,
        });
        return { action: 'archived', product: enrichProduct(product, state) };
      }

      state.products.splice(idx, 1);
      state.inventoryBalances = state.inventoryBalances.filter((b) => b.productId !== productId);
      state.auditLogs.unshift({
        id: generateId('aud'),
        action: 'PRODUCT_DELETED_PERMANENT',
        entityType: 'Product',
        entityId: product.id,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        details: { sku: product.sku, name: product.name },
        createdAt: now,
      });
      return { action: 'deleted', productId };
    });
  },
};

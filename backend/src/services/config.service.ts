import type {
  BusinessConfig,
  FeatureKey,
  HomepageSectionConfig,
  ThemeTokens,
  UserRole,
} from '../../../shared/types/index.js';
import { evaluateThemeContrast } from '../../../shared/utils/contrast.js';
import { storeRepo } from '../repositories/store.repository.js';
import { generateId } from '../utils/crypto.js';
import { AppError } from './errors.js';
import { deriveAvailableQuantity, deriveStockStatus, expireStaleReservationsInState } from './inventory.service.js';

export const configService = {
  async getPublicConfig() {
    return storeRepo.read((state) => {
      const cfg = state.businessConfig;
      return {
        config: cfg,
        categories: state.categories.filter((c) => c.active).sort((a, b) => a.order - b.order),
        brands: state.brands.filter((b) => b.active),
        storageMode: storeRepo.getStorageMode(),
      };
    });
  },

  async updateThemeDraftOrPublish(
    input: {
      tokens: ThemeTokens;
      activePresetId?: string;
      mode: 'draft' | 'publish';
    },
    actor: { id: string; name: string; role: UserRole }
  ) {
    return storeRepo.mutate((state) => {
      const now = new Date().toISOString();
      const contrastChecks = evaluateThemeContrast(input.tokens);

      if (input.activePresetId) {
        state.businessConfig.theme.activePresetId = input.activePresetId;
      }

      if (input.mode === 'draft') {
        state.businessConfig.theme.draft = input.tokens;
      } else {
        state.businessConfig.theme.published = input.tokens;
        state.businessConfig.theme.draft = null;
      }

      state.businessConfig.theme.updatedAt = now;
      state.businessConfig.theme.updatedBy = actor.name;
      state.businessConfig.updatedAt = now;

      state.auditLogs.unshift({
        id: generateId('aud'),
        action: input.mode === 'publish' ? 'THEME_PUBLISHED' : 'THEME_DRAFT_SAVED',
        entityType: 'BusinessConfig',
        entityId: state.businessConfig.configId,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        details: {
          presetId: state.businessConfig.theme.activePresetId,
          primary: input.tokens.primary,
          contrastWarnings: contrastChecks.filter((c) => !c.passesAA).length,
        },
        createdAt: now,
      });

      return { theme: state.businessConfig.theme, contrastChecks };
    });
  },

  async resetThemeToPreset(presetId: string | undefined, actor: { id: string; name: string; role: UserRole }) {
    return storeRepo.mutate((state) => {
      const presets = state.businessConfig.theme.presets;
      const target =
        presets.find((p) => p.id === presetId) ||
        presets.find((p) => p.recommended) ||
        presets[0];

      if (!target) {
        throw new AppError(404, 'PRESET_NOT_FOUND', 'No default theme preset found.');
      }

      const now = new Date().toISOString();
      state.businessConfig.theme.activePresetId = target.id;
      state.businessConfig.theme.published = { ...target.tokens };
      state.businessConfig.theme.draft = null;
      state.businessConfig.theme.updatedAt = now;
      state.businessConfig.theme.updatedBy = actor.name;
      state.businessConfig.updatedAt = now;

      state.auditLogs.unshift({
        id: generateId('aud'),
        action: 'THEME_RESET',
        entityType: 'BusinessConfig',
        entityId: state.businessConfig.configId,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        details: { presetId: target.id },
        createdAt: now,
      });

      return { theme: state.businessConfig.theme };
    });
  },

  async updateShopSettings(
    updates: {
      businessName?: string;
      tagline?: string;
      announcementText?: string;
      announcementEnabled?: boolean;
      homepageSections?: HomepageSectionConfig[];
      pricingSettings?: Partial<BusinessConfig['pricingSettings']>;
      inventorySettings?: Partial<BusinessConfig['inventorySettings']>;
      branch?: Partial<BusinessConfig['branch']>;
      policies?: Partial<BusinessConfig['policies']>;
      codEnabled?: boolean;
    },
    actor: { id: string; name: string; role: UserRole }
  ) {
    return storeRepo.mutate((state) => {
      const cfg = state.businessConfig;
      const now = new Date().toISOString();

      if (updates.businessName) cfg.businessName = updates.businessName;
      if (updates.tagline !== undefined) cfg.tagline = updates.tagline;
      if (updates.announcementText !== undefined) cfg.announcementText = updates.announcementText;
      if (updates.announcementEnabled !== undefined) cfg.announcementEnabled = updates.announcementEnabled;
      if (updates.homepageSections) {
        cfg.homepageSections = updates.homepageSections.sort((a, b) => a.order - b.order);
      }
      if (updates.pricingSettings) {
        cfg.pricingSettings = { ...cfg.pricingSettings, ...updates.pricingSettings };
      }
      if (updates.inventorySettings) {
        cfg.inventorySettings = { ...cfg.inventorySettings, ...updates.inventorySettings };
      }
      if (updates.branch) {
        cfg.branch = { ...cfg.branch, ...updates.branch };
      }
      if (updates.policies) {
        cfg.policies = { ...cfg.policies, ...updates.policies };
      }
      if (typeof updates.codEnabled === 'boolean') {
        cfg.integrations.codEnabled = updates.codEnabled;
      }

      cfg.updatedAt = now;
      state.auditLogs.unshift({
        id: generateId('aud'),
        action: 'SHOP_SETTINGS_UPDATED',
        entityType: 'BusinessConfig',
        entityId: cfg.configId,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        details: { keys: Object.keys(updates) },
        createdAt: now,
      });
      return cfg;
    });
  },

  async updateShopFeatureFlags(
    shopEnabled: Partial<Record<FeatureKey, boolean>>,
    actor: { id: string; name: string; role: UserRole }
  ) {
    return storeRepo.mutate((state) => {
      const allowed = state.businessConfig.features.platformAllowed;
      for (const [k, val] of Object.entries(shopEnabled) as Array<[FeatureKey, boolean]>) {
        if (val && !allowed[k]) {
          throw new AppError(
            403,
            'PLATFORM_FEATURE_LOCKED',
            `Feature "${k}" is not enabled at the Platform level. Contact Platform Super-Admin.`
          );
        }
        state.businessConfig.features.shopEnabled[k] = val;
      }

      const now = new Date().toISOString();
      state.businessConfig.updatedAt = now;
      state.auditLogs.unshift({
        id: generateId('aud'),
        action: 'SHOP_FEATURES_UPDATED',
        entityType: 'FeatureFlags',
        entityId: state.businessConfig.configId,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        details: shopEnabled as Record<string, unknown>,
        createdAt: now,
      });

      return state.businessConfig.features;
    });
  },

  async updatePlatformFeatureAvailability(
    platformAllowed: Partial<Record<FeatureKey, boolean>>,
    actor: { id: string; name: string; role: UserRole }
  ) {
    return storeRepo.mutate((state) => {
      for (const [k, val] of Object.entries(platformAllowed) as Array<[FeatureKey, boolean]>) {
        state.businessConfig.features.platformAllowed[k] = val;
        // If platform disables a module, shop cannot keep it active (preserves existing DB data safely)
        if (!val) {
          state.businessConfig.features.shopEnabled[k] = false;
        }
      }

      const now = new Date().toISOString();
      state.businessConfig.updatedAt = now;
      state.auditLogs.unshift({
        id: generateId('aud'),
        action: 'PLATFORM_FEATURES_UPDATED',
        entityType: 'FeatureFlags',
        entityId: state.businessConfig.configId,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        details: platformAllowed as Record<string, unknown>,
        createdAt: now,
      });

      return state.businessConfig.features;
    });
  },

  async getDashboardAnalytics() {
    return storeRepo.mutate((state) => {
      expireStaleReservationsInState(state);

      const nonCancelled = state.orders.filter((o) => o.status !== 'cancelled');
      const totalSalesPaise = nonCancelled.reduce((sum, o) => sum + o.grandTotalPaise, 0);
      const pendingOrders = state.orders.filter((o) =>
        ['pending_payment', 'placed', 'confirmed', 'packed'].includes(o.status)
      ).length;
      const completedOrders = state.orders.filter((o) => o.status === 'delivered').length;
      const cancelledOrders = state.orders.filter((o) => o.status === 'cancelled').length;

      const lowStockAlerts = state.inventoryBalances
        .map((bal) => {
          const product = state.products.find((p) => p.id === bal.productId);
          const variant = product?.variants.find((v) => v.id === bal.variantId);
          const status = deriveStockStatus(bal);
          return {
            ...bal,
            available: deriveAvailableQuantity(bal),
            stockStatus: status,
            productName: product?.name || bal.sku,
            variantLabel: variant?.label || '',
            productStatus: product?.status || 'draft',
          };
        })
        .filter((b) => b.productStatus === 'published' && b.stockStatus !== 'in_stock');

      const categorySalesMap = new Map<string, number>();
      for (const order of nonCancelled) {
        for (const item of order.items) {
          const prod = state.products.find((p) => p.id === item.productId);
          const cat = prod?.categorySlug || 'other';
          categorySalesMap.set(cat, (categorySalesMap.get(cat) || 0) + item.lineTotalPaise);
        }
      }

      const categoryBreakdown = Array.from(categorySalesMap.entries()).map(([categorySlug, revenuePaise]) => ({
        categorySlug,
        categoryName: state.categories.find((c) => c.slug === categorySlug)?.name || categorySlug,
        revenuePaise,
      }));

      return {
        kpis: {
          totalOrders: state.orders.length,
          totalSalesPaise,
          pendingOrders,
          completedOrders,
          cancelledOrders,
          publishedProducts: state.products.filter((p) => p.status === 'published').length,
          totalCustomers: state.users.filter((u) => u.role === 'customer').length,
          lowStockCount: lowStockAlerts.length,
          activeCampaigns: state.campaigns.filter((c) => c.active).length,
          openEnquiries: state.enquiries.filter((e) => e.status === 'new').length,
        },
        recentOrders: state.orders.slice(0, 8),
        lowStockAlerts,
        activeCampaigns: state.campaigns.filter((c) => c.active),
        recentEnquiries: state.enquiries.slice(0, 5),
        categoryBreakdown,
        storageMode: storeRepo.getStorageMode(),
      };
    });
  },
};

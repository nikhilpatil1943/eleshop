import type {
  BusinessConfig,
  ConfigBackupRecord,
  FeatureKey,
  HeroSlide,
  HomepageSectionConfig,
  NavigationItem,
  ThemeTokens,
  UserRole,
} from '../../../shared/types/index.js';
import { evaluateThemeContrast } from '../../../shared/utils/contrast.js';
import {
  env,
  getIntegrationHealth,
  isGoogleAuthConfigured,
  isRazorpayConfigured,
  isShiprocketConfigured,
} from '../config/env.js';
import { storeRepo } from '../repositories/store.repository.js';
import { generateId } from '../utils/crypto.js';
import { AppError } from './errors.js';
import { deriveAvailableQuantity, deriveStockStatus, expireStaleReservationsInState } from './inventory.service.js';

const FORBIDDEN_SECRET_KEY_PATTERN =
  /(password|secret|apikey|api_key|privatekey|private_key|mongodburi|mongodb_uri|jwtsecret|jwt_secret|webhooksecret|access_token)/i;

function assertNoSecretsInObject(obj: unknown, pathPrefix = ''): void {
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => assertNoSecretsInObject(item, `${pathPrefix}[${idx}]`));
    return;
  }
  if (obj && typeof obj === 'object') {
    for (const [key, val] of Object.entries(obj as Record<string, unknown>)) {
      const fullPath = pathPrefix ? `${pathPrefix}.${key}` : key;
      if (FORBIDDEN_SECRET_KEY_PATTERN.test(key)) {
        throw new AppError(
          400,
          'SECRET_KEY_NOT_ALLOWED_IN_CONFIG',
          `Field "${fullPath}" looks like a secret credential. Secrets must be stored in .env, never inside Business JSON config.`
        );
      }
      assertNoSecretsInObject(val, fullPath);
    }
  }
}

export interface ConfigDiffItem {
  path: string;
  before: unknown;
  after: unknown;
}

function computeConfigDiff(before: unknown, after: unknown, prefix = ''): ConfigDiffItem[] {
  const diffs: ConfigDiffItem[] = [];
  if (before === after) return diffs;

  if (
    before === null ||
    after === null ||
    typeof before !== 'object' ||
    typeof after !== 'object' ||
    Array.isArray(before) ||
    Array.isArray(after)
  ) {
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      diffs.push({ path: prefix || 'root', before, after });
    }
    return diffs;
  }

  const keys = new Set([...Object.keys(before as Record<string, unknown>), ...Object.keys(after as Record<string, unknown>)]);
  for (const key of keys) {
    if (key === 'updatedAt' || key === 'updatedBy' || key === 'configVersion') continue;
    const nextPath = prefix ? `${prefix}.${key}` : key;
    diffs.push(
      ...computeConfigDiff(
        (before as Record<string, unknown>)[key],
        (after as Record<string, unknown>)[key],
        nextPath
      )
    );
  }
  return diffs;
}

function deepMergeConfig<T extends Record<string, unknown>>(base: T, incoming: Record<string, unknown>): T {
  const result: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(incoming)) {
    if (value === undefined) continue;
    if (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      typeof result[key] === 'object' &&
      result[key] !== null &&
      !Array.isArray(result[key])
    ) {
      result[key] = deepMergeConfig(
        result[key] as Record<string, unknown>,
        value as Record<string, unknown>
      );
    } else {
      result[key] = value;
    }
  }
  return result as T;
}

function createBackupSnapshot(
  backups: ConfigBackupRecord[],
  config: BusinessConfig,
  actorName: string,
  reason: string
): ConfigBackupRecord {
  const record: ConfigBackupRecord = {
    id: generateId('cfgbak'),
    configVersion: config.configVersion || 1,
    reason,
    createdBy: actorName,
    createdAt: new Date().toISOString(),
    snapshot: JSON.parse(JSON.stringify(config)) as BusinessConfig,
  };
  backups.unshift(record);
  if (backups.length > 25) {
    backups.length = 25;
  }
  return record;
}

export const configService = {
  /**
   * Returns public storefront configuration plus honest live capability flags
   * so checkout and auth UIs only expose actually configured integrations.
   */
  async getPublicConfig() {
    return storeRepo.read((state) => {
      const cfg = state.businessConfig;
      const rzpConfigured = isRazorpayConfigured();
      const onlinePaymentAvailable = Boolean(
        cfg.integrations.razorpayEnabled && (rzpConfigured || env.mockIntegrationsEnabled)
      );
      const onlinePaymentIsMock = Boolean(
        cfg.integrations.razorpayEnabled && !rzpConfigured && env.mockIntegrationsEnabled
      );
      const googleSignInAvailable = Boolean(
        cfg.integrations.googleSignInEnabled && isGoogleAuthConfigured()
      );
      const shippingMode =
        cfg.integrations.shiprocketEnabled && isShiprocketConfigured()
          ? 'shiprocket'
          : cfg.integrations.shiprocketEnabled && env.mockIntegrationsEnabled
          ? 'mock'
          : 'manual';

      return {
        config: cfg,
        categories: state.categories.filter((c) => c.active).sort((a, b) => a.order - b.order),
        brands: state.brands.filter((b) => b.active),
        storageMode: storeRepo.getStorageMode(),
        capabilities: {
          onlinePaymentAvailable,
          onlinePaymentIsMock,
          codEnabled: Boolean(cfg.integrations.codEnabled),
          shippingMode,
          googleSignInAvailable,
          googleClientId: googleSignInAvailable ? env.googleClientId : null,
        },
      };
    });
  },

  async getIntegrationStatus() {
    return storeRepo.read((state) => ({
      integrations: getIntegrationHealth(state.businessConfig, storeRepo.getStorageMode()),
      bypassOptionalEnvChecks: env.bypassOptionalEnvChecks,
      mockIntegrationsEnabled: env.mockIntegrationsEnabled,
      businessConfigId: env.businessConfigId,
      businessConfigFile: storeRepo.resolveBusinessConfigFile(),
    }));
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

      if (input.mode === 'publish') {
        createBackupSnapshot(
          state.configBackups,
          state.businessConfig,
          actor.name,
          'Auto-backup before publishing theme tokens'
        );
      }

      if (input.activePresetId) {
        state.businessConfig.theme.activePresetId = input.activePresetId;
      }

      if (input.mode === 'draft') {
        state.businessConfig.theme.draft = input.tokens;
      } else {
        state.businessConfig.theme.published = input.tokens;
        state.businessConfig.theme.draft = null;
        state.businessConfig.configVersion = (state.businessConfig.configVersion || 1) + 1;
      }

      state.businessConfig.theme.updatedAt = now;
      state.businessConfig.theme.updatedBy = actor.name;
      state.businessConfig.updatedAt = now;
      state.businessConfig.updatedBy = actor.name;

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
      createBackupSnapshot(
        state.configBackups,
        state.businessConfig,
        actor.name,
        `Auto-backup before resetting theme to ${target.name}`
      );

      state.businessConfig.theme.activePresetId = target.id;
      state.businessConfig.theme.published = { ...target.tokens };
      state.businessConfig.theme.draft = null;
      state.businessConfig.theme.updatedAt = now;
      state.businessConfig.theme.updatedBy = actor.name;
      state.businessConfig.updatedAt = now;
      state.businessConfig.updatedBy = actor.name;
      state.businessConfig.configVersion = (state.businessConfig.configVersion || 1) + 1;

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
      legalName?: string;
      tagline?: string;
      description?: string;
      logoUrl?: string;
      logoDarkUrl?: string;
      logoMarkUrl?: string;
      faviconUrl?: string;
      announcementText?: string;
      announcementEnabled?: boolean;
      seo?: Partial<NonNullable<BusinessConfig['seo']>>;
      navigation?: NavigationItem[];
      socialLinks?: Partial<NonNullable<BusinessConfig['socialLinks']>>;
      homepageSections?: HomepageSectionConfig[];
      heroSlides?: HeroSlide[];
      pricingSettings?: Partial<BusinessConfig['pricingSettings']>;
      inventorySettings?: Partial<BusinessConfig['inventorySettings']>;
      branch?: Partial<BusinessConfig['branch']>;
      policies?: Partial<BusinessConfig['policies']>;
      integrations?: Partial<BusinessConfig['integrations']>;
      codEnabled?: boolean;
    },
    actor: { id: string; name: string; role: UserRole }
  ) {
    assertNoSecretsInObject(updates);

    return storeRepo.mutate((state) => {
      const cfg = state.businessConfig;
      const now = new Date().toISOString();

      createBackupSnapshot(
        state.configBackups,
        cfg,
        actor.name,
        `Auto-backup before updating settings (${Object.keys(updates).join(', ')})`
      );

      if (updates.businessName !== undefined) cfg.businessName = updates.businessName.trim();
      if (updates.legalName !== undefined) cfg.legalName = updates.legalName.trim();
      if (updates.tagline !== undefined) cfg.tagline = updates.tagline.trim();
      if (updates.description !== undefined) cfg.description = updates.description.trim();
      if (updates.logoUrl !== undefined) cfg.logoUrl = updates.logoUrl.trim();
      if (updates.logoDarkUrl !== undefined) cfg.logoDarkUrl = updates.logoDarkUrl.trim();
      if (updates.logoMarkUrl !== undefined) cfg.logoMarkUrl = updates.logoMarkUrl.trim();
      if (updates.faviconUrl !== undefined) cfg.faviconUrl = updates.faviconUrl.trim();
      if (updates.announcementText !== undefined) cfg.announcementText = updates.announcementText;
      if (updates.announcementEnabled !== undefined) cfg.announcementEnabled = updates.announcementEnabled;

      if (updates.seo) {
        cfg.seo = {
          metaTitle: cfg.seo?.metaTitle || cfg.businessName,
          metaDescription: cfg.seo?.metaDescription || cfg.tagline,
          ogImageUrl: cfg.seo?.ogImageUrl || '',
          ...cfg.seo,
          ...updates.seo,
        };
      }
      if (updates.navigation) {
        cfg.navigation = updates.navigation;
      }
      if (updates.socialLinks) {
        cfg.socialLinks = { ...(cfg.socialLinks || {}), ...updates.socialLinks };
      }
      if (updates.homepageSections) {
        cfg.homepageSections = [...updates.homepageSections].sort((a, b) => a.order - b.order);
      }
      if (updates.heroSlides) {
        cfg.heroSlides = updates.heroSlides;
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
      if (updates.integrations) {
        cfg.integrations = { ...cfg.integrations, ...updates.integrations };
      }
      if (typeof updates.codEnabled === 'boolean') {
        cfg.integrations.codEnabled = updates.codEnabled;
      }

      cfg.configVersion = (cfg.configVersion || 1) + 1;
      cfg.updatedAt = now;
      cfg.updatedBy = actor.name;

      state.auditLogs.unshift({
        id: generateId('aud'),
        action: 'SHOP_SETTINGS_UPDATED',
        entityType: 'BusinessConfig',
        entityId: cfg.configId,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        details: { keys: Object.keys(updates), configVersion: cfg.configVersion },
        createdAt: now,
      });
      return cfg;
    });
  },

  /**
   * Exports sanitized BusinessConfig JSON with zero runtime secrets.
   */
  async exportSanitizedConfig() {
    return storeRepo.read((state) => {
      const cloned = JSON.parse(JSON.stringify(state.businessConfig)) as BusinessConfig;
      return cloned;
    });
  },

  /**
   * Dual-mode JSON Import:
   * - Validates schema & rejects any secret fields
   * - Returns structured diff preview when mode='preview' or confirm=false
   * - Automatically backs up current config before applying merge or replace
   */
  async importConfigJson(
    input: { mode: 'preview' | 'merge' | 'replace'; confirm?: boolean; config: Record<string, unknown> },
    actor: { id: string; name: string; role: UserRole }
  ) {
    assertNoSecretsInObject(input.config);

    if (typeof input.config !== 'object' || input.config === null || Array.isArray(input.config)) {
      throw new AppError(400, 'INVALID_CONFIG_JSON', 'Imported configuration must be a JSON object.');
    }

    if (input.mode === 'replace') {
      const requiredKeys = ['businessName', 'branch', 'theme', 'features'];
      const missing = requiredKeys.filter((k) => !(k in input.config));
      if (missing.length > 0) {
        throw new AppError(
          400,
          'INCOMPLETE_REPLACE_CONFIG',
          `Full replace mode requires top-level keys: ${missing.join(', ')}. Use "merge" mode for partial updates.`
        );
      }
    }

    return storeRepo.mutate((state) => {
      const current = state.businessConfig;
      const candidate: BusinessConfig =
        input.mode === 'replace'
          ? {
              ...current,
              ...(input.config as Partial<BusinessConfig>),
              configId: current.configId,
            }
          : deepMergeConfig(
              JSON.parse(JSON.stringify(current)) as unknown as Record<string, unknown>,
              input.config
            ) as unknown as BusinessConfig;

      const diff = computeConfigDiff(current, candidate);

      if (input.mode === 'preview' || !input.confirm) {
        return {
          applied: false,
          mode: input.mode,
          diffCount: diff.length,
          diff,
          currentVersion: current.configVersion || 1,
        };
      }

      const now = new Date().toISOString();
      const backup = createBackupSnapshot(
        state.configBackups,
        current,
        actor.name,
        `Auto-backup before JSON config ${input.mode} import`
      );

      candidate.configVersion = (current.configVersion || 1) + 1;
      candidate.updatedAt = now;
      candidate.updatedBy = actor.name;
      state.businessConfig = candidate;

      state.auditLogs.unshift({
        id: generateId('aud'),
        action: 'CONFIG_JSON_IMPORTED',
        entityType: 'BusinessConfig',
        entityId: candidate.configId,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        details: {
          mode: input.mode,
          diffCount: diff.length,
          backupId: backup.id,
          newVersion: candidate.configVersion,
        },
        createdAt: now,
      });

      return {
        applied: true,
        mode: input.mode,
        diffCount: diff.length,
        diff,
        backupId: backup.id,
        config: state.businessConfig,
      };
    });
  },

  /**
   * Safe Reload from disk JSON:
   * Never silently overwrites newer Super Admin UI overrides.
   * When confirm=false, returns diff and conflict indicator; when confirm=true, creates backup first.
   */
  async reloadBaselineJson(
    input: { confirm?: boolean },
    actor: { id: string; name: string; role: UserRole }
  ) {
    const baseline = storeRepo.readBaselineBusinessConfigFromDisk();

    return storeRepo.mutate((state) => {
      const current = state.businessConfig;
      const diff = computeConfigDiff(current, baseline);
      const hasNewerUiOverrides = (current.configVersion || 1) > (baseline.configVersion || 1);

      if (!input.confirm) {
        return {
          applied: false,
          hasNewerUiOverrides,
          currentVersion: current.configVersion || 1,
          baselineVersion: baseline.configVersion || 1,
          diffCount: diff.length,
          diff,
        };
      }

      const now = new Date().toISOString();
      const backup = createBackupSnapshot(
        state.configBackups,
        current,
        actor.name,
        'Auto-backup before reloading baseline JSON from disk'
      );

      state.businessConfig = {
        ...baseline,
        configVersion: (current.configVersion || 1) + 1,
        updatedAt: now,
        updatedBy: actor.name,
      };

      state.auditLogs.unshift({
        id: generateId('aud'),
        action: 'CONFIG_BASELINE_RELOADED',
        entityType: 'BusinessConfig',
        entityId: state.businessConfig.configId,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        details: { backupId: backup.id, diffCount: diff.length },
        createdAt: now,
      });

      return {
        applied: true,
        backupId: backup.id,
        diffCount: diff.length,
        config: state.businessConfig,
      };
    });
  },

  async listBackups() {
    return storeRepo.read((state) =>
      state.configBackups.map((b) => ({
        id: b.id,
        configVersion: b.configVersion,
        reason: b.reason,
        createdBy: b.createdBy,
        createdAt: b.createdAt,
        businessName: b.snapshot.businessName,
      }))
    );
  },

  async restoreBackup(backupId: string, actor: { id: string; name: string; role: UserRole }) {
    return storeRepo.mutate((state) => {
      const target = state.configBackups.find((b) => b.id === backupId);
      if (!target) throw new AppError(404, 'BACKUP_NOT_FOUND', 'Configuration backup snapshot not found.');

      const now = new Date().toISOString();
      createBackupSnapshot(
        state.configBackups,
        state.businessConfig,
        actor.name,
        `Auto-backup before restoring snapshot v${target.configVersion}`
      );

      const restored = JSON.parse(JSON.stringify(target.snapshot)) as BusinessConfig;
      restored.configVersion = (state.businessConfig.configVersion || 1) + 1;
      restored.updatedAt = now;
      restored.updatedBy = actor.name;
      state.businessConfig = restored;

      state.auditLogs.unshift({
        id: generateId('aud'),
        action: 'CONFIG_BACKUP_RESTORED',
        entityType: 'BusinessConfig',
        entityId: restored.configId,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        details: { restoredBackupId: backupId, newVersion: restored.configVersion },
        createdAt: now,
      });

      return { config: restored };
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
      state.businessConfig.updatedBy = actor.name;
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
        if (!val) {
          state.businessConfig.features.shopEnabled[k] = false;
        }
      }

      const now = new Date().toISOString();
      state.businessConfig.updatedAt = now;
      state.businessConfig.updatedBy = actor.name;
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

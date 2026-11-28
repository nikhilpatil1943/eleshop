import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import type {
  AuditLog,
  Brand,
  BusinessConfig,
  Campaign,
  Category,
  ConfigBackupRecord,
  Coupon,
  Enquiry,
  FormTemplate,
  InventoryBalance,
  InventoryReservation,
  InventoryTransaction,
  MediaAssetRecord,
  Order,
  PaymentRecord,
  Product,
  Review,
  UserPublic,
} from '../../../shared/types/index.js';
import {
  env,
  resolveSafeBusinessConfigDir,
  validateOptionalIntegrationsOrThrow,
} from '../config/env.js';
import { StateSnapshotModel } from '../models/mongoose.models.js';
import { generateId, hashPassword } from '../utils/crypto.js';

export interface StoredUser extends UserPublic {
  passwordHash: string;
}

export interface DatabaseState {
  businessConfig: BusinessConfig;
  configBackups: ConfigBackupRecord[];
  mediaAssets: MediaAssetRecord[];
  users: StoredUser[];
  categories: Category[];
  brands: Brand[];
  formTemplates: FormTemplate[];
  products: Product[];
  inventoryBalances: InventoryBalance[];
  inventoryReservations: InventoryReservation[];
  inventoryTransactions: InventoryTransaction[];
  campaigns: Campaign[];
  coupons: Coupon[];
  orders: Order[];
  payments: PaymentRecord[];
  reviews: Review[];
  enquiries: Enquiry[];
  auditLogs: AuditLog[];
}

const WORKSPACE_ROOT = process.cwd();
const DATA_DIR = env.isVercel
  ? path.resolve('/tmp', 'sarwadnya-data')
  : path.resolve(WORKSPACE_ROOT, '.data');
const LOCAL_DB_FILE = path.resolve(DATA_DIR, `${env.businessConfigId}-db.json`);

/**
 * In-process async mutex guaranteeing atomic multi-step mutations (such as
 * concurrent last-unit checkout stock reservations) even under local JSON storage.
 */
class AsyncMutex {
  private queue: Array<() => void> = [];
  private locked = false;

  async runExclusive<T>(fn: () => Promise<T> | T): Promise<T> {
    await this.acquire();
    try {
      return await fn();
    } finally {
      this.release();
    }
  }

  private acquire(): Promise<void> {
    if (!this.locked) {
      this.locked = true;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.queue.push(resolve);
    });
  }

  private release(): void {
    const next = this.queue.shift();
    if (next) {
      next();
    } else {
      this.locked = false;
    }
  }
}

export class StoreRepository {
  private state: DatabaseState | null = null;
  private mutex = new AsyncMutex();
  private storageMode: 'mongodb' | 'local_json' = 'local_json';
  private initialized = false;

  getStorageMode(): 'mongodb' | 'local_json' {
    return this.storageMode;
  }

  /**
   * Resolves the active business JSON file strictly inside BUSINESS_CONFIG_DIR
   * (e.g. ./config/businesses/sarwadnya-computer.json), with safe fallback to
   * business-configs/<id>/store.config.json for backward compatibility.
   */
  resolveBusinessConfigFile(): string {
    const primaryDir = resolveSafeBusinessConfigDir();
    const primaryFile = path.resolve(primaryDir, `${env.businessConfigId}.json`);
    if (!primaryFile.startsWith(primaryDir + path.sep)) {
      throw new Error('Blocked invalid business configuration path.');
    }
    if (fs.existsSync(primaryFile)) {
      return primaryFile;
    }

    const legacyBase = path.resolve(WORKSPACE_ROOT, 'business-configs', env.businessConfigId);
    const legacyFile = path.resolve(legacyBase, 'store.config.json');
    if (!legacyFile.startsWith(legacyBase + path.sep) || !fs.existsSync(legacyFile)) {
      throw new Error(
        `Business config file not found at "${primaryFile}". Set BUSINESS_CONFIG_DIR and BUSINESS_CONFIG_ID correctly in .env.`
      );
    }
    return legacyFile;
  }

  /**
   * Reads the baseline BusinessConfig JSON directly from disk (precedence layer #2).
   */
  readBaselineBusinessConfigFromDisk(): BusinessConfig {
    const configPath = this.resolveBusinessConfigFile();
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as BusinessConfig;
    return {
      ...parsed,
      configVersion: parsed.configVersion || 1,
    };
  }

  private resolveSeedCatalogPath(): string {
    const baseDir = path.resolve(WORKSPACE_ROOT, 'business-configs', env.businessConfigId);
    const resolved = path.resolve(baseDir, 'seed-data/catalog.json');
    if (!resolved.startsWith(baseDir + path.sep)) {
      throw new Error('Blocked invalid seed catalog path.');
    }
    return resolved;
  }

  /**
   * Ensures the bootstrap Super Admin from .env (ADMIN_USERNAME / ADMIN_EMAIL / ADMIN_PASSWORD)
   * is created ONCE if no super_admin account exists yet. Never resets an existing admin's password on restart.
   */
  private ensureBootstrapSuperAdmin(state: DatabaseState): boolean {
    if (!env.adminPassword || (!env.adminEmail && !env.adminUsername)) {
      return false;
    }
    const existingSuperAdmin = state.users.find((u) => u.role === 'super_admin');
    if (existingSuperAdmin) {
      return false;
    }

    const now = new Date().toISOString();
    const email = env.adminEmail || `${env.adminUsername}@${env.businessConfigId}.local`;
    const username = env.adminUsername || email.split('@')[0];

    const bootstrapAdmin: StoredUser = {
      id: 'usr-bootstrap-superadmin',
      username,
      email,
      name: `${state.businessConfig.businessName} Super Admin`,
      role: 'super_admin',
      isActive: true,
      mustChangePassword: false,
      passwordHash: hashPassword(env.adminPassword),
      addresses: [],
      wishlistProductIds: [],
      createdAt: now,
      updatedAt: now,
    };
    state.users.push(bootstrapAdmin);
    state.auditLogs.unshift({
      id: generateId('aud'),
      action: 'BOOTSTRAP_ADMIN_CREATED',
      entityType: 'User',
      entityId: bootstrapAdmin.id,
      actorId: 'system',
      actorName: 'Bootstrap Initializer',
      actorRole: 'super_admin',
      details: { email: bootstrapAdmin.email, username: bootstrapAdmin.username },
      createdAt: now,
    });
    return true;
  }

  /**
   * Applies forward-compatible migrations to any loaded state so older snapshots
   * never lose data when new fields (configBackups, mediaAssets, isActive) are added.
   */
  private normalizeLoadedState(loaded: DatabaseState): DatabaseState {
    if (!Array.isArray(loaded.configBackups)) loaded.configBackups = [];
    if (!Array.isArray(loaded.mediaAssets)) loaded.mediaAssets = [];
    if (!loaded.businessConfig.configVersion) loaded.businessConfig.configVersion = 1;
    for (const u of loaded.users) {
      if (u.isActive === undefined) u.isActive = true;
      if (u.mustChangePassword === undefined) u.mustChangePassword = false;
    }
    return loaded;
  }

  loadSeedStateFromBusinessConfig(): DatabaseState {
    const rawConfig = this.readBaselineBusinessConfigFromDisk();
    const catalogPath = this.resolveSeedCatalogPath();
    const rawCatalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8')) as {
      categories: Category[];
      brands: Brand[];
      formTemplates: FormTemplate[];
      products: Array<
        Omit<Product, 'createdAt' | 'updatedAt' | 'variants'> & {
          variants: Array<
            Product['variants'][number] & { initialStock?: number; lowStockThreshold?: number }
          >;
        }
      >;
      campaigns: Array<Omit<Campaign, 'createdAt'>>;
      coupons: Array<Omit<Coupon, 'createdAt'>>;
      reviews: Review[];
    };

    const now = new Date().toISOString();
    const branchId = rawConfig.branch.branchId;

    const products: Product[] = [];
    const inventoryBalances: InventoryBalance[] = [];
    const inventoryTransactions: InventoryTransaction[] = [];

    for (const p of rawCatalog.products) {
      const cleanVariants: Product['variants'] = [];
      for (const v of p.variants) {
        const { initialStock = 0, lowStockThreshold = 3, ...variantFields } = v;
        cleanVariants.push(variantFields);

        inventoryBalances.push({
          id: `inv-${variantFields.id}`,
          productId: p.id,
          variantId: variantFields.id,
          sku: variantFields.sku,
          branchId,
          onHand: initialStock,
          reserved: 0,
          damaged: 0,
          lowStockThreshold,
          updatedAt: now,
        });

        inventoryTransactions.push({
          id: generateId('txn'),
          productId: p.id,
          variantId: variantFields.id,
          sku: variantFields.sku,
          branchId,
          delta: initialStock,
          previousOnHand: 0,
          newOnHand: initialStock,
          previousReserved: 0,
          newReserved: 0,
          reason: 'opening_stock',
          note: `Initial seeded branch stock for ${rawConfig.businessName} (${rawConfig.branch.city})`,
          actorId: 'system-seed',
          actorName: 'System Seed',
          createdAt: now,
        });
      }

      products.push({
        ...p,
        variants: cleanVariants,
        createdAt: now,
        updatedAt: now,
        archivedAt: p.status === 'archived' ? now : null,
      });
    }

    const sampleOrderId = 'ord-sample-1001';
    const sampleProduct = products[0];
    const sampleVariant = sampleProduct.variants[0];
    const sampleOrder: Order = {
      id: sampleOrderId,
      orderNumber: 'SC-2026-1001',
      customerId: 'usr-demo-customer',
      customerName: 'Prashant Deshmukh',
      customerEmail: 'prashant.demo@example.com',
      branchId,
      items: [
        {
          productId: sampleProduct.id,
          variantId: sampleVariant.id,
          sku: sampleVariant.sku,
          productName: sampleProduct.name,
          variantLabel: sampleVariant.label,
          imageUrl: sampleProduct.images[0]?.url || '',
          quantity: 1,
          mrpPaise: sampleVariant.mrpPaise,
          unitPricePaise: 5889900,
          campaignDiscountPaise: 310000,
          appliedCampaignName: 'Chalisgaon Tech Upgrade — 5% OFF Laptops',
          gstRatePercent: sampleProduct.gstRatePercent,
          lineTotalPaise: 5889900,
        },
      ],
      shippingAddress: {
        id: 'addr-demo-1',
        fullName: 'Prashant Deshmukh',
        phone: '+91-98000-00001',
        line1: 'Station Road, Chalisgaon',
        city: 'Chalisgaon',
        state: 'Maharashtra',
        pincode: '424101',
        isDefault: true,
      },
      subtotalPaise: 5889900,
      campaignSavingsPaise: 310000,
      couponCode: 'WELCOME500',
      couponDiscountPaise: 50000,
      shippingFeePaise: 0,
      taxPaise: 890832,
      grandTotalPaise: 5839900,
      status: 'delivered',
      paymentMethod: 'cod',
      paymentStatus: 'paid',
      paymentId: 'pay-sample-1001',
      shipment: {
        id: 'shp-sample-1001',
        orderId: sampleOrderId,
        provider: 'manual',
        isSimulated: false,
        awbCode: 'BRANCH-LOCAL-1001',
        courierName: 'Branch Local Handover (Manual Fulfilment)',
        status: 'delivered',
        estimatedDeliveryDate: '2026-11-12',
        trackingEvents: [
          {
            timestamp: '2026-11-09T10:15:00.000Z',
            status: 'label_created',
            location: 'Chalisgaon Branch',
            note: 'Packed with GST tax invoice',
          },
          {
            timestamp: '2026-11-10T14:30:00.000Z',
            status: 'delivered',
            location: 'Chalisgaon 424101',
            note: 'Delivered to customer',
          },
        ],
        createdAt: '2026-11-09T10:15:00.000Z',
      },
      stockDeducted: true,
      internalNotes: [
        {
          id: 'note-1',
          note: 'Demonstration seeded order for historical invoice integrity and reporting.',
          authorName: 'System Seed',
          createdAt: '2026-11-09T10:00:00.000Z',
        },
      ],
      statusHistory: [
        { status: 'placed', note: 'Order placed', actorName: 'Prashant Deshmukh', timestamp: '2026-11-09T09:00:00.000Z' },
        { status: 'dispatched', note: 'Dispatched from branch', actorName: 'Shop Staff', timestamp: '2026-11-09T16:00:00.000Z' },
        { status: 'delivered', note: 'Delivered to customer', actorName: 'Shop Staff', timestamp: '2026-11-10T14:30:00.000Z' },
      ],
      createdAt: '2026-11-09T09:00:00.000Z',
      updatedAt: '2026-11-10T14:30:00.000Z',
    };

    const samplePayment: PaymentRecord = {
      id: 'pay-sample-1001',
      orderId: sampleOrderId,
      method: 'cod',
      provider: 'cod',
      isTestMode: false,
      amountPaise: 5839900,
      currency: 'INR',
      status: 'paid',
      paymentSubMethod: 'cod',
      createdAt: '2026-11-09T09:00:00.000Z',
      updatedAt: '2026-11-10T14:30:00.000Z',
    };

    const sampleEnquiry: Enquiry = {
      id: 'enq-sample-1',
      type: 'product_enquiry',
      customerName: 'Amol Jadhav',
      customerEmail: 'amol.demo@example.com',
      customerPhone: '+91-98000-00002',
      productId: 'prod-sarwadnya-workstation-r7',
      productName: 'Sarwadnya Pro Workstation Tower (Ryzen 7 · RTX 4060)',
      subject: 'Question about upgrading to 64GB DDR5 RAM',
      message: 'Can the Chalisgaon branch install 64GB DDR5 before dispatch and provide a single GST invoice?',
      status: 'new',
      createdAt: now,
    };

    const seeded: DatabaseState = {
      businessConfig: rawConfig,
      configBackups: [],
      mediaAssets: [],
      users: [],
      categories: rawCatalog.categories,
      brands: rawCatalog.brands,
      formTemplates: rawCatalog.formTemplates,
      products,
      inventoryBalances,
      inventoryReservations: [],
      inventoryTransactions,
      campaigns: rawCatalog.campaigns.map((c) => ({ ...c, createdAt: now })),
      coupons: rawCatalog.coupons.map((c) => ({ ...c, createdAt: now })),
      orders: [sampleOrder],
      payments: [samplePayment],
      reviews: rawCatalog.reviews,
      enquiries: [sampleEnquiry],
      auditLogs: [
        {
          id: generateId('aud'),
          action: 'SYSTEM_SEED_LOADED',
          entityType: 'BusinessConfig',
          entityId: rawConfig.configId,
          actorId: 'system',
          actorName: 'System Initializer',
          actorRole: 'super_admin',
          details: { businessName: rawConfig.businessName, branch: rawConfig.branch.city },
          createdAt: now,
        },
      ],
    };

    this.ensureBootstrapSuperAdmin(seeded);
    return seeded;
  }

  /**
   * Initializes storage.
   * - If MONGODB_URI is configured, connects to MongoDB Atlas (and surfaces a clear actionable
   *   startup error if the URI is malformed or unreachable).
   * - If REQUIRE_MONGODB=true and MONGODB_URI is blank, fails immediately with clear instructions.
   * - Otherwise uses atomic local JSON file storage so AI Studio preview and local dev run smoothly.
   */
  async init(forceReset = false): Promise<void> {
    if (this.initialized && !forceReset) return;

    if (!env.mongodbUri && env.requireMongoDb) {
      throw new Error(
        'Missing required environment variable MONGODB_URI. Create a free MongoDB Atlas cluster, copy the Node.js connection string into .env, and restart. (BYPASS_OPTIONAL_ENV_CHECKS never bypasses MongoDB.)'
      );
    }

    if (env.mongodbUri) {
      try {
        if (mongoose.connection.readyState === 0) {
          await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8000 });
        }
        this.storageMode = 'mongodb';
        const existing = await StateSnapshotModel.findById(env.businessConfigId).lean();
        if (!existing || forceReset) {
          this.state = this.loadSeedStateFromBusinessConfig();
          await this.persist();
        } else {
          this.state = this.normalizeLoadedState(
            (existing as unknown as { payload: DatabaseState }).payload
          );
          if (this.ensureBootstrapSuperAdmin(this.state)) {
            await this.persist();
          }
        }
        validateOptionalIntegrationsOrThrow(this.state.businessConfig);
        this.initialized = true;
        return;
      } catch (err) {
        throw new Error(
          `MongoDB Atlas connection failed for MONGODB_URI: ${(err as Error).message}. Verify your Atlas username, password, database name, and Network Access IP allowlist (0.0.0.0/0 for Vercel/dev).`
        );
      }
    }

    // Local development / temporary preview fallback when MONGODB_URI is intentionally blank
    this.storageMode = 'local_json';
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    if (!forceReset && fs.existsSync(LOCAL_DB_FILE)) {
      try {
        this.state = this.normalizeLoadedState(
          JSON.parse(fs.readFileSync(LOCAL_DB_FILE, 'utf8')) as DatabaseState
        );
        if (this.ensureBootstrapSuperAdmin(this.state)) {
          await this.persist();
        }
        validateOptionalIntegrationsOrThrow(this.state.businessConfig);
        this.initialized = true;
        return;
      } catch (err) {
        if ((err as Error).message.startsWith('Configuration error')) {
          throw err;
        }
        // Corrupt local dev snapshot; regenerate cleanly
      }
    }

    this.state = this.loadSeedStateFromBusinessConfig();
    validateOptionalIntegrationsOrThrow(this.state.businessConfig);
    await this.persist();
    this.initialized = true;
  }

  async resetToBusinessConfig(): Promise<DatabaseState> {
    return this.mutex.runExclusive(async () => {
      const existingUsers = this.state?.users || [];
      const fresh = this.loadSeedStateFromBusinessConfig();
      if (existingUsers.length > 0 && fresh.users.length === 0) {
        fresh.users = existingUsers;
      }
      this.state = fresh;
      await this.persist();
      return this.state;
    });
  }

  getState(): DatabaseState {
    if (!this.state) {
      throw new Error('StoreRepository not initialized. Call init() before accessing state.');
    }
    return this.state;
  }

  async mutate<T>(fn: (state: DatabaseState) => Promise<T> | T): Promise<T> {
    return this.mutex.runExclusive(async () => {
      const state = this.getState();
      const result = await fn(state);
      await this.persist();
      return result;
    });
  }

  async read<T>(fn: (state: DatabaseState) => Promise<T> | T): Promise<T> {
    return this.mutex.runExclusive(async () => {
      return await fn(this.getState());
    });
  }

  private async persist(): Promise<void> {
    if (!this.state) return;
    if (this.storageMode === 'mongodb' && mongoose.connection.readyState === 1) {
      await StateSnapshotModel.findByIdAndUpdate(
        env.businessConfigId,
        { _id: env.businessConfigId, payload: this.state },
        { upsert: true, new: true }
      );
      return;
    }

    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tempFile = `${LOCAL_DB_FILE}.tmp`;
    fs.writeFileSync(tempFile, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tempFile, LOCAL_DB_FILE);
  }
}

export const storeRepo = new StoreRepository();

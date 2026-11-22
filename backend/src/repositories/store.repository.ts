import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import type {
  AuditLog,
  Brand,
  BusinessConfig,
  Campaign,
  Category,
  Coupon,
  Enquiry,
  FormTemplate,
  InventoryBalance,
  InventoryReservation,
  InventoryTransaction,
  Order,
  PaymentRecord,
  Product,
  Review,
  UserPublic,
} from '../../../shared/types/index.js';
import { env } from '../config/env.js';
import { StateSnapshotModel } from '../models/mongoose.models.js';
import { generateId, hashPassword } from '../utils/crypto.js';

export interface StoredUser extends UserPublic {
  passwordHash: string;
}

export interface DatabaseState {
  businessConfig: BusinessConfig;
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
const DATA_DIR = path.resolve(WORKSPACE_ROOT, '.data');
const LOCAL_DB_FILE = path.resolve(DATA_DIR, `${env.businessConfigId}-db.json`);

/**
 * Simple in-process async mutex to guarantee atomic multi-step mutations
 * (especially concurrent last-unit inventory reservations).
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

  private resolveBusinessConfigPath(relativePath: string): string {
    const baseDir = path.resolve(WORKSPACE_ROOT, 'business-configs', env.businessConfigId);
    const resolved = path.resolve(baseDir, relativePath);
    if (!resolved.startsWith(baseDir + path.sep) && resolved !== baseDir) {
      throw new Error('Blocked invalid business configuration path.');
    }
    return resolved;
  }

  loadSeedStateFromBusinessConfig(): DatabaseState {
    const configPath = this.resolveBusinessConfigPath('store.config.json');
    const catalogPath = this.resolveBusinessConfigPath('seed-data/catalog.json');

    const rawConfig = JSON.parse(fs.readFileSync(configPath, 'utf8')) as BusinessConfig;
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

    const users: StoredUser[] = [];
    // If INITIAL_OWNER_EMAIL & INITIAL_OWNER_PASSWORD are provided via .env, seed owner securely
    if (env.initialOwnerEmail && env.initialOwnerPassword) {
      users.push({
        id: 'usr-env-owner',
        email: env.initialOwnerEmail,
        name: `${rawConfig.businessName} Owner`,
        role: 'super_admin',
        passwordHash: hashPassword(env.initialOwnerPassword),
        addresses: [],
        wishlistProductIds: [],
        createdAt: now,
      });
    }

    // Create one realistic sample completed order so Dashboard & Historical Order Integrity work immediately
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
        line1: 'Station Road, Near Municipal Garden',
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
      paymentMethod: 'razorpay_test',
      paymentStatus: 'paid',
      paymentId: 'pay-sample-1001',
      shipment: {
        id: 'shp-sample-1001',
        orderId: sampleOrderId,
        provider: 'mock_adapter',
        isSimulated: true,
        awbCode: 'MOCK-AWB-424101-1001',
        courierName: 'Simulated Local Express (Dev Adapter)',
        status: 'delivered',
        estimatedDeliveryDate: '2026-11-12',
        trackingEvents: [
          {
            timestamp: '2026-11-09T10:15:00.000Z',
            status: 'label_created',
            location: 'Chalisgaon Main Branch',
            note: 'Packed and GST tax invoice enclosed',
          },
          {
            timestamp: '2026-11-10T14:30:00.000Z',
            status: 'delivered',
            location: 'Chalisgaon 424101',
            note: 'Delivered and signed by customer',
          },
        ],
        createdAt: '2026-11-09T10:15:00.000Z',
      },
      stockDeducted: true,
      internalNotes: [
        {
          id: 'note-1',
          note: 'Demo seeded order for initial analytics and historical invoice verification.',
          authorName: 'System Seed',
          createdAt: '2026-11-09T10:00:00.000Z',
        },
      ],
      statusHistory: [
        { status: 'placed', note: 'Order placed via Razorpay Test Mode', actorName: 'Prashant Deshmukh', timestamp: '2026-11-09T09:00:00.000Z' },
        { status: 'dispatched', note: 'Dispatched via Mock Shipping Adapter', actorName: 'Shop Staff', timestamp: '2026-11-09T16:00:00.000Z' },
        { status: 'delivered', note: 'Delivered to customer', actorName: 'Shop Staff', timestamp: '2026-11-10T14:30:00.000Z' },
      ],
      createdAt: '2026-11-09T09:00:00.000Z',
      updatedAt: '2026-11-10T14:30:00.000Z',
    };

    const samplePayment: PaymentRecord = {
      id: 'pay-sample-1001',
      orderId: sampleOrderId,
      method: 'razorpay_test',
      provider: 'razorpay_test',
      isTestMode: true,
      amountPaise: 5839900,
      currency: 'INR',
      status: 'paid',
      razorpayOrderId: 'order_test_demo1001',
      razorpayPaymentId: 'pay_test_demo1001',
      razorpaySignatureVerified: true,
      paymentSubMethod: 'upi',
      createdAt: '2026-11-09T09:00:00.000Z',
      updatedAt: '2026-11-09T09:01:00.000Z',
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
      message: 'Can the Chalisgaon branch install 64GB DDR5 before dispatch and provide a single GST invoice for my studio?',
      status: 'new',
      createdAt: now,
    };

    return {
      businessConfig: rawConfig,
      users,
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
  }

  async init(forceReset = false): Promise<void> {
    if (this.initialized && !forceReset) return;

    if (env.mongodbUri) {
      try {
        if (mongoose.connection.readyState === 0) {
          await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 5000 });
        }
        this.storageMode = 'mongodb';
        const existing = await StateSnapshotModel.findById(env.businessConfigId).lean();
        if (!existing || forceReset) {
          this.state = this.loadSeedStateFromBusinessConfig();
          await this.persist();
        } else {
          this.state = (existing as unknown as { payload: DatabaseState }).payload;
        }
        this.initialized = true;
        return;
      } catch (err) {
        console.warn('[StoreRepository] MongoDB Atlas connection failed; falling back to local JSON repository:', (err as Error).message);
      }
    }

    this.storageMode = 'local_json';
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    if (!forceReset && fs.existsSync(LOCAL_DB_FILE)) {
      try {
        this.state = JSON.parse(fs.readFileSync(LOCAL_DB_FILE, 'utf8')) as DatabaseState;
        this.initialized = true;
        return;
      } catch {
        // Corrupt file; regenerate cleanly from business config
      }
    }

    this.state = this.loadSeedStateFromBusinessConfig();
    await this.persist();
    this.initialized = true;
  }

  async resetToBusinessConfig(): Promise<DatabaseState> {
    return this.mutex.runExclusive(async () => {
      // Preserve existing registered users so owner doesn't get locked out during live demo reset,
      // unless reset is invoked from CLI script with empty users.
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

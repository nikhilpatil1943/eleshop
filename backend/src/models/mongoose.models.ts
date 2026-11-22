import mongoose, { Schema } from 'mongoose';

/**
 * Production Mongoose Schemas for MongoDB Atlas.
 * Used automatically whenever MONGODB_URI is provided in .env.
 */

const KeyValueDocSchema = new Schema(
  {
    _id: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true, versionKey: false }
);

const UserSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    email: { type: String, required: true, unique: true, lowercase: true, index: true },
    name: { type: String, required: true },
    phone: { type: String },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ['super_admin', 'owner', 'admin', 'product_manager', 'order_manager', 'staff', 'customer'],
      default: 'customer',
      index: true,
    },
    addresses: { type: [Schema.Types.Mixed], default: [] },
    wishlistProductIds: { type: [String], default: [] },
  },
  { timestamps: true }
);

const ProductSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    sku: { type: String, required: true, unique: true, index: true },
    slug: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, index: 'text' },
    categorySlug: { type: String, required: true, index: true },
    brandSlug: { type: String, required: true, index: true },
    status: {
      type: String,
      enum: ['draft', 'published', 'unpublished', 'archived', 'discontinued'],
      default: 'draft',
      index: true,
    },
    payload: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

const InventoryBalanceSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    productId: { type: String, required: true, index: true },
    variantId: { type: String, required: true, index: true },
    sku: { type: String, required: true, unique: true, index: true },
    branchId: { type: String, required: true, index: true },
    onHand: { type: Number, required: true, min: 0 },
    reserved: { type: Number, required: true, min: 0 },
    damaged: { type: Number, default: 0, min: 0 },
    lowStockThreshold: { type: Number, default: 3, min: 0 },
    updatedAt: { type: String, required: true },
  },
  { timestamps: false }
);

const InventoryTransactionSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    productId: { type: String, required: true, index: true },
    variantId: { type: String, required: true, index: true },
    sku: { type: String, required: true, index: true },
    branchId: { type: String, required: true },
    delta: { type: Number, required: true },
    previousOnHand: { type: Number, required: true },
    newOnHand: { type: Number, required: true },
    previousReserved: { type: Number, required: true },
    newReserved: { type: Number, required: true },
    reason: { type: String, required: true },
    note: { type: String },
    referenceId: { type: String },
    actorId: { type: String, required: true },
    actorName: { type: String, required: true },
    createdAt: { type: String, required: true, index: true },
  },
  { timestamps: false }
);

const OrderSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    orderNumber: { type: String, required: true, unique: true, index: true },
    customerId: { type: String, required: true, index: true },
    status: { type: String, required: true, index: true },
    paymentStatus: { type: String, required: true, index: true },
    payload: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

export const StateSnapshotModel =
  mongoose.models.StateSnapshot || mongoose.model('StateSnapshot', KeyValueDocSchema, 'platform_state');
export const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);
export const ProductModel = mongoose.models.Product || mongoose.model('Product', ProductSchema);
export const InventoryBalanceModel =
  mongoose.models.InventoryBalance || mongoose.model('InventoryBalance', InventoryBalanceSchema);
export const InventoryTransactionModel =
  mongoose.models.InventoryTransaction || mongoose.model('InventoryTransaction', InventoryTransactionSchema);
export const OrderModel = mongoose.models.Order || mongoose.model('Order', OrderSchema);

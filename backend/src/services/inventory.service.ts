import type {
  InventoryBalance,
  InventoryReservation,
  InventoryTransaction,
  StockAdjustmentReason,
  StockAvailabilityStatus,
} from '../../../shared/types/index.js';
import type { DatabaseState } from '../repositories/store.repository.js';
import { generateId } from '../utils/crypto.js';
import { AppError } from './errors.js';

export function deriveAvailableQuantity(balance: InventoryBalance): number {
  return Math.max(0, balance.onHand - balance.reserved);
}

export function deriveStockStatus(balance: InventoryBalance): StockAvailabilityStatus {
  const available = deriveAvailableQuantity(balance);
  if (available <= 0) return 'out_of_stock';
  if (available <= balance.lowStockThreshold) return 'low_stock';
  return 'in_stock';
}

/**
 * Releases any expired active checkout reservations so abandoned unpaid orders never lock stock forever.
 */
export function expireStaleReservationsInState(state: DatabaseState, now = new Date()): number {
  let releasedCount = 0;
  const nowIso = now.toISOString();

  for (const res of state.inventoryReservations) {
    if (res.status === 'active' && new Date(res.expiresAt) <= now) {
      const balance = state.inventoryBalances.find(
        (b) => b.productId === res.productId && b.variantId === res.variantId
      );
      if (balance) {
        const prevReserved = balance.reserved;
        const releaseQty = Math.min(balance.reserved, res.quantity);
        balance.reserved = Math.max(0, balance.reserved - releaseQty);
        balance.updatedAt = nowIso;

        state.inventoryTransactions.unshift({
          id: generateId('txn'),
          productId: res.productId,
          variantId: res.variantId,
          sku: res.sku,
          branchId: res.branchId,
          delta: 0,
          previousOnHand: balance.onHand,
          newOnHand: balance.onHand,
          previousReserved: prevReserved,
          newReserved: balance.reserved,
          reason: 'order_reservation_released',
          note: `Expired unpaid checkout reservation auto-released for order ${res.orderId}`,
          referenceId: res.orderId,
          actorId: 'system-expiry',
          actorName: 'Reservation Expiry Worker',
          createdAt: nowIso,
        });
      }
      res.status = 'expired';
      res.updatedAt = nowIso;
      releasedCount++;
    }
  }
  return releasedCount;
}

/**
 * Atomically reserves stock for all items in an order. If any single item lacks sufficient
 * available stock, throws 409 Conflict without mutating any balance (all-or-nothing).
 */
export function reserveOrderItemsInState(
  state: DatabaseState,
  orderId: string,
  items: Array<{ productId: string; variantId: string; sku: string; quantity: number; allowBackorder?: boolean }>,
  actor: { id: string; name: string }
): InventoryReservation[] {
  expireStaleReservationsInState(state);

  const branchId = state.businessConfig.branch.branchId;
  const ttlMinutes = state.businessConfig.inventorySettings.reservationTtlMinutes || 15;
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAt = new Date(now.getTime() + ttlMinutes * 60 * 1000).toISOString();

  // Pass 1: Validate every item has sufficient available stock (all-or-nothing check)
  for (const item of items) {
    const balance = state.inventoryBalances.find(
      (b) => b.productId === item.productId && b.variantId === item.variantId
    );
    if (!balance) {
      throw new AppError(404, 'INVENTORY_NOT_FOUND', `Inventory record not found for SKU ${item.sku}.`);
    }
    const available = deriveAvailableQuantity(balance);
    if (available < item.quantity && !item.allowBackorder) {
      throw new AppError(
        409,
        'INSUFFICIENT_STOCK',
        available === 0
          ? `SKU ${item.sku} is currently out of stock.`
          : `Only ${available} unit(s) available for SKU ${item.sku}; requested ${item.quantity}.`,
        { sku: item.sku, available, requested: item.quantity }
      );
    }
  }

  // Pass 2: Apply reservations & record immutable ledger entries
  const created: InventoryReservation[] = [];
  for (const item of items) {
    const balance = state.inventoryBalances.find(
      (b) => b.productId === item.productId && b.variantId === item.variantId
    )!;
    const prevReserved = balance.reserved;
    balance.reserved += item.quantity;
    balance.updatedAt = nowIso;

    const reservation: InventoryReservation = {
      id: generateId('rsv'),
      orderId,
      productId: item.productId,
      variantId: item.variantId,
      sku: item.sku,
      branchId,
      quantity: item.quantity,
      status: 'active',
      expiresAt,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    state.inventoryReservations.push(reservation);
    created.push(reservation);

    state.inventoryTransactions.unshift({
      id: generateId('txn'),
      productId: item.productId,
      variantId: item.variantId,
      sku: item.sku,
      branchId,
      delta: 0,
      previousOnHand: balance.onHand,
      newOnHand: balance.onHand,
      previousReserved: prevReserved,
      newReserved: balance.reserved,
      reason: 'order_reserved',
      note: `Reserved ${item.quantity} unit(s) for order ${orderId}`,
      referenceId: orderId,
      actorId: actor.id,
      actorName: actor.name,
      createdAt: nowIso,
    });
  }

  return created;
}

/**
 * Releases active reservations for a cancelled or payment-failed order (idempotent).
 */
export function releaseOrderReservationsInState(
  state: DatabaseState,
  orderId: string,
  reasonNote: string,
  actor: { id: string; name: string }
): void {
  const nowIso = new Date().toISOString();
  const activeReservations = state.inventoryReservations.filter(
    (r) => r.orderId === orderId && r.status === 'active'
  );

  for (const res of activeReservations) {
    const balance = state.inventoryBalances.find(
      (b) => b.productId === res.productId && b.variantId === res.variantId
    );
    if (balance) {
      const prevReserved = balance.reserved;
      balance.reserved = Math.max(0, balance.reserved - res.quantity);
      balance.updatedAt = nowIso;

      state.inventoryTransactions.unshift({
        id: generateId('txn'),
        productId: res.productId,
        variantId: res.variantId,
        sku: res.sku,
        branchId: res.branchId,
        delta: 0,
        previousOnHand: balance.onHand,
        newOnHand: balance.onHand,
        previousReserved: prevReserved,
        newReserved: balance.reserved,
        reason: 'order_reservation_released',
        note: reasonNote,
        referenceId: orderId,
        actorId: actor.id,
        actorName: actor.name,
        createdAt: nowIso,
      });
    }
    res.status = 'released';
    res.updatedAt = nowIso;
  }
}

/**
 * Converts active reservations into actual physical on-hand stock deduction on dispatch (idempotent).
 */
export function consumeOrderReservationsOnDispatchInState(
  state: DatabaseState,
  orderId: string,
  actor: { id: string; name: string }
): void {
  const nowIso = new Date().toISOString();
  const activeReservations = state.inventoryReservations.filter(
    (r) => r.orderId === orderId && r.status === 'active'
  );

  for (const res of activeReservations) {
    const balance = state.inventoryBalances.find(
      (b) => b.productId === res.productId && b.variantId === res.variantId
    );
    if (balance) {
      const prevOnHand = balance.onHand;
      const prevReserved = balance.reserved;
      balance.onHand = Math.max(0, balance.onHand - res.quantity);
      balance.reserved = Math.max(0, balance.reserved - res.quantity);
      balance.updatedAt = nowIso;

      state.inventoryTransactions.unshift({
        id: generateId('txn'),
        productId: res.productId,
        variantId: res.variantId,
        sku: res.sku,
        branchId: res.branchId,
        delta: -res.quantity,
        previousOnHand: prevOnHand,
        newOnHand: balance.onHand,
        previousReserved: prevReserved,
        newReserved: balance.reserved,
        reason: 'order_dispatched',
        note: `Dispatched order ${orderId}: converted reservation into physical stock deduction`,
        referenceId: orderId,
        actorId: actor.id,
        actorName: actor.name,
        createdAt: nowIso,
      });
    }
    res.status = 'consumed';
    res.updatedAt = nowIso;
  }
}

/**
 * Performs a controlled manual stock adjustment (receive stock, damaged goods, stock count, inspected return)
 * and appends an immutable record to inventoryTransactions.
 */
export function adjustStockInState(
  state: DatabaseState,
  input: {
    productId: string;
    variantId: string;
    delta: number;
    reason: StockAdjustmentReason;
    note?: string;
    lowStockThreshold?: number;
    referenceId?: string;
  },
  actor: { id: string; name: string }
): { balance: InventoryBalance; transaction: InventoryTransaction } {
  expireStaleReservationsInState(state);

  const balance = state.inventoryBalances.find(
    (b) => b.productId === input.productId && b.variantId === input.variantId
  );
  if (!balance) {
    throw new AppError(404, 'INVENTORY_NOT_FOUND', 'Inventory balance not found for this product variant.');
  }

  const prevOnHand = balance.onHand;
  const nextOnHand = prevOnHand + input.delta;

  if (nextOnHand < 0) {
    throw new AppError(400, 'NEGATIVE_STOCK_BLOCKED', 'Stock adjustment cannot reduce on-hand quantity below zero.');
  }
  if (nextOnHand < balance.reserved) {
    throw new AppError(
      400,
      'BELOW_RESERVED_BLOCKED',
      `Cannot reduce on-hand stock (${nextOnHand}) below active reservations (${balance.reserved}).`
    );
  }

  const nowIso = new Date().toISOString();
  balance.onHand = nextOnHand;
  if (input.reason === 'damaged_goods' || input.reason === 'return_damaged_unsellable') {
    balance.damaged += Math.abs(input.delta);
  }
  if (typeof input.lowStockThreshold === 'number' && input.lowStockThreshold >= 0) {
    balance.lowStockThreshold = input.lowStockThreshold;
  }
  balance.updatedAt = nowIso;

  const transaction: InventoryTransaction = {
    id: generateId('txn'),
    productId: balance.productId,
    variantId: balance.variantId,
    sku: balance.sku,
    branchId: balance.branchId,
    delta: input.delta,
    previousOnHand: prevOnHand,
    newOnHand: balance.onHand,
    previousReserved: balance.reserved,
    newReserved: balance.reserved,
    reason: input.reason,
    note: input.note || `Stock adjustment (${input.reason})`,
    referenceId: input.referenceId,
    actorId: actor.id,
    actorName: actor.name,
    createdAt: nowIso,
  };

  state.inventoryTransactions.unshift(transaction);
  return { balance, transaction };
}

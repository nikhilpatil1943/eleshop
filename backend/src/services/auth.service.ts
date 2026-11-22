import type { Address, UserPublic, UserRole } from '../../../shared/types/index.js';
import { env } from '../config/env.js';
import { storeRepo, type StoredUser } from '../repositories/store.repository.js';
import { generateId, hashPassword, signJwt, verifyPassword } from '../utils/crypto.js';
import { AppError } from './errors.js';

export function toPublicUser(u: StoredUser): UserPublic {
  const { passwordHash: _ignored, ...pub } = u;
  return pub;
}

export const SHOP_STAFF_ROLES: UserRole[] = [
  'super_admin',
  'owner',
  'admin',
  'product_manager',
  'order_manager',
  'staff',
];

export const authService = {
  async getBootstrapStatus() {
    return storeRepo.read((state) => {
      const hasOwner = state.users.some((u) => u.role === 'super_admin' || u.role === 'owner');
      return {
        needsOwnerSetup: !hasOwner,
        googleSignInEnabled: state.businessConfig.integrations.googleSignInEnabled,
        businessName: state.businessConfig.businessName,
      };
    });
  },

  /**
   * One-time secure first-run owner claim when no owner/super_admin exists yet.
   * Locks itself automatically once the first owner account is created.
   */
  async bootstrapOwner(input: { name: string; email: string; password: string; phone?: string }) {
    return storeRepo.mutate((state) => {
      const hasOwner = state.users.some((u) => u.role === 'super_admin' || u.role === 'owner');
      if (hasOwner) {
        throw new AppError(403, 'OWNER_ALREADY_CLAIMED', 'An owner account already exists. Please sign in.');
      }

      const email = input.email.trim().toLowerCase();
      if (state.users.some((u) => u.email === email)) {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
      }

      const now = new Date().toISOString();
      const user: StoredUser = {
        id: generateId('usr'),
        email,
        name: input.name.trim(),
        phone: input.phone?.trim(),
        role: 'super_admin',
        passwordHash: hashPassword(input.password),
        addresses: [],
        wishlistProductIds: [],
        createdAt: now,
      };

      state.users.push(user);
      state.auditLogs.unshift({
        id: generateId('aud'),
        action: 'OWNER_ACCOUNT_CLAIMED',
        entityType: 'User',
        entityId: user.id,
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        details: { email: user.email },
        createdAt: now,
      });

      const token = signJwt(
        { sub: user.id, email: user.email, name: user.name, role: user.role },
        env.jwtSecret
      );
      return { user: toPublicUser(user), token };
    });
  },

  async registerCustomer(input: { name: string; email: string; password: string; phone?: string }) {
    return storeRepo.mutate((state) => {
      const email = input.email.trim().toLowerCase();
      if (state.users.some((u) => u.email === email)) {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
      }

      const now = new Date().toISOString();
      const user: StoredUser = {
        id: generateId('usr'),
        email,
        name: input.name.trim(),
        phone: input.phone?.trim(),
        role: 'customer',
        passwordHash: hashPassword(input.password),
        addresses: [],
        wishlistProductIds: [],
        createdAt: now,
      };
      state.users.push(user);

      const token = signJwt(
        { sub: user.id, email: user.email, name: user.name, role: user.role },
        env.jwtSecret
      );
      return { user: toPublicUser(user), token };
    });
  },

  async login(input: { email: string; password: string }) {
    return storeRepo.read((state) => {
      const email = input.email.trim().toLowerCase();
      const user = state.users.find((u) => u.email === email);
      if (!user || !verifyPassword(input.password, user.passwordHash)) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email address or password.');
      }

      const token = signJwt(
        { sub: user.id, email: user.email, name: user.name, role: user.role },
        env.jwtSecret
      );
      return { user: toPublicUser(user), token };
    });
  },

  async getUserById(userId: string): Promise<UserPublic | null> {
    return storeRepo.read((state) => {
      const user = state.users.find((u) => u.id === userId);
      return user ? toPublicUser(user) : null;
    });
  },

  async addAddress(userId: string, address: Omit<Address, 'id'>) {
    return storeRepo.mutate((state) => {
      const user = state.users.find((u) => u.id === userId);
      if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
      const newAddr: Address = { ...address, id: generateId('addr') };
      if (newAddr.isDefault) {
        user.addresses.forEach((a) => (a.isDefault = false));
      }
      user.addresses.push(newAddr);
      return toPublicUser(user);
    });
  },

  async toggleWishlist(userId: string, productId: string) {
    return storeRepo.mutate((state) => {
      if (
        !state.businessConfig.features.platformAllowed.wishlist ||
        !state.businessConfig.features.shopEnabled.wishlist
      ) {
        throw new AppError(403, 'FEATURE_DISABLED', 'Wishlist feature is currently disabled.');
      }
      const user = state.users.find((u) => u.id === userId);
      if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
      const idx = user.wishlistProductIds.indexOf(productId);
      if (idx >= 0) {
        user.wishlistProductIds.splice(idx, 1);
      } else {
        user.wishlistProductIds.push(productId);
      }
      return toPublicUser(user);
    });
  },

  async createStaffAccount(
    input: { name: string; email: string; password: string; role: UserRole; phone?: string },
    actor: { id: string; name: string; role: UserRole }
  ) {
    return storeRepo.mutate((state) => {
      const email = input.email.trim().toLowerCase();
      if (state.users.some((u) => u.email === email)) {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
      }
      if (input.role === 'super_admin' && actor.role !== 'super_admin') {
        throw new AppError(403, 'FORBIDDEN_ROLE', 'Only a super admin can create another super admin.');
      }
      const now = new Date().toISOString();
      const user: StoredUser = {
        id: generateId('usr'),
        email,
        name: input.name.trim(),
        phone: input.phone?.trim(),
        role: input.role,
        passwordHash: hashPassword(input.password),
        addresses: [],
        wishlistProductIds: [],
        createdAt: now,
      };
      state.users.push(user);
      state.auditLogs.unshift({
        id: generateId('aud'),
        action: 'STAFF_ACCOUNT_CREATED',
        entityType: 'User',
        entityId: user.id,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        details: { email: user.email, role: user.role },
        createdAt: now,
      });
      return toPublicUser(user);
    });
  },
};

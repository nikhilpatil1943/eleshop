import type { Address, UserPublic, UserRole } from '../../../shared/types/index.js';
import { env, isGoogleAuthConfigured } from '../config/env.js';
import { storeRepo, type StoredUser } from '../repositories/store.repository.js';
import { generateId, hashPassword, signJwt, verifyPassword } from '../utils/crypto.js';
import { AppError } from './errors.js';

export function toPublicUser(u: StoredUser): UserPublic {
  const { passwordHash: _ignored, ...pub } = u;
  return {
    ...pub,
    isActive: u.isActive !== false,
    mustChangePassword: Boolean(u.mustChangePassword),
  };
}

export const SHOP_STAFF_ROLES: UserRole[] = [
  'super_admin',
  'owner',
  'admin',
  'product_manager',
  'inventory_manager',
  'order_manager',
  'content_manager',
  'staff',
];

export const authService = {
  async getBootstrapStatus() {
    return storeRepo.read((state) => {
      const hasOwner = state.users.some(
        (u) => (u.role === 'super_admin' || u.role === 'owner') && u.isActive !== false
      );
      const googleAvailable = Boolean(
        state.businessConfig.integrations.googleSignInEnabled && isGoogleAuthConfigured()
      );
      return {
        needsOwnerSetup: !hasOwner,
        googleSignInEnabled: googleAvailable,
        googleSignInAvailable: googleAvailable,
        googleClientId: googleAvailable ? env.googleClientId : null,
        businessName: state.businessConfig.businessName,
      };
    });
  },

  /**
   * One-time secure first-run owner claim when no super_admin/owner exists yet.
   * Automatically locks itself once the first Super Admin account is created.
   */
  async bootstrapOwner(input: {
    name: string;
    username?: string;
    email: string;
    password: string;
    phone?: string;
  }) {
    return storeRepo.mutate((state) => {
      const hasOwner = state.users.some((u) => u.role === 'super_admin' || u.role === 'owner');
      if (hasOwner) {
        throw new AppError(403, 'OWNER_ALREADY_CLAIMED', 'An owner account already exists. Please sign in.');
      }

      const email = input.email.trim().toLowerCase();
      const username = (input.username || email.split('@')[0]).trim().toLowerCase();
      if (state.users.some((u) => u.email === email)) {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
      }

      const now = new Date().toISOString();
      const user: StoredUser = {
        id: generateId('usr'),
        username,
        email,
        name: input.name.trim(),
        phone: input.phone?.trim(),
        role: 'super_admin',
        isActive: true,
        mustChangePassword: false,
        passwordHash: hashPassword(input.password),
        addresses: [],
        wishlistProductIds: [],
        createdAt: now,
        updatedAt: now,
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
        details: { email: user.email, username: user.username },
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
        isActive: true,
        mustChangePassword: false,
        passwordHash: hashPassword(input.password),
        addresses: [],
        wishlistProductIds: [],
        createdAt: now,
        updatedAt: now,
      };
      state.users.push(user);

      const token = signJwt(
        { sub: user.id, email: user.email, name: user.name, role: user.role },
        env.jwtSecret
      );
      return { user: toPublicUser(user), token };
    });
  },

  /**
   * Authenticates by email OR username and password using scrypt timing-safe verification.
   * Rejects deactivated accounts cleanly.
   */
  async login(input: { email?: string; identifier?: string; password: string }) {
    return storeRepo.read((state) => {
      const lookup = (input.identifier || input.email || '').trim().toLowerCase();
      if (!lookup) {
        throw new AppError(400, 'MISSING_IDENTIFIER', 'Email address or username is required.');
      }

      const user = state.users.find(
        (u) => u.email.toLowerCase() === lookup || (u.username && u.username.toLowerCase() === lookup)
      );
      if (!user || !verifyPassword(input.password, user.passwordHash)) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email/username or password.');
      }

      if (user.isActive === false) {
        throw new AppError(
          403,
          'ACCOUNT_DEACTIVATED',
          'This account has been deactivated. Contact your shop administrator.'
        );
      }

      const token = signJwt(
        { sub: user.id, email: user.email, name: user.name, role: user.role },
        env.jwtSecret
      );
      return { user: toPublicUser(user), token };
    });
  },

  /**
   * Optional Google Sign-In verification on backend via Google tokeninfo endpoint.
   * Strictly gated by BOTH admin config toggle AND configured GOOGLE_CLIENT_ID.
   */
  async loginWithGoogleIdToken(idToken: string) {
    const cfgState = storeRepo.getState();
    if (!cfgState.businessConfig.integrations.googleSignInEnabled || !isGoogleAuthConfigured()) {
      throw new AppError(403, 'GOOGLE_AUTH_DISABLED', 'Google Sign-In is not enabled for this store.');
    }

    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
    );
    if (!res.ok) {
      throw new AppError(401, 'INVALID_GOOGLE_TOKEN', 'Google identity token verification failed.');
    }

    const payload = (await res.json()) as {
      aud?: string;
      email?: string;
      email_verified?: string;
      name?: string;
    };

    if (payload.aud !== env.googleClientId || payload.email_verified !== 'true' || !payload.email) {
      throw new AppError(401, 'GOOGLE_TOKEN_MISMATCH', 'Google token audience or email verification failed.');
    }

    const email = payload.email.trim().toLowerCase();
    return storeRepo.mutate((state) => {
      let user = state.users.find((u) => u.email === email);
      if (user && user.isActive === false) {
        throw new AppError(403, 'ACCOUNT_DEACTIVATED', 'This account has been deactivated.');
      }
      if (!user) {
        const now = new Date().toISOString();
        user = {
          id: generateId('usr'),
          email,
          name: (payload.name || email.split('@')[0]).trim(),
          role: 'customer',
          isActive: true,
          mustChangePassword: false,
          passwordHash: hashPassword(generateId('google-pwd-')),
          addresses: [],
          wishlistProductIds: [],
          createdAt: now,
          updatedAt: now,
        };
        state.users.push(user);
      }

      const token = signJwt(
        { sub: user.id, email: user.email, name: user.name, role: user.role },
        env.jwtSecret
      );
      return { user: toPublicUser(user), token };
    });
  },

  async changePassword(userId: string, input: { currentPassword: string; newPassword: string }) {
    return storeRepo.mutate((state) => {
      const user = state.users.find((u) => u.id === userId);
      if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
      if (!verifyPassword(input.currentPassword, user.passwordHash)) {
        throw new AppError(401, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect.');
      }
      if (input.currentPassword === input.newPassword) {
        throw new AppError(400, 'SAME_PASSWORD', 'New password must differ from your current password.');
      }

      const now = new Date().toISOString();
      user.passwordHash = hashPassword(input.newPassword);
      user.mustChangePassword = false;
      user.updatedAt = now;

      state.auditLogs.unshift({
        id: generateId('aud'),
        action: 'PASSWORD_CHANGED',
        entityType: 'User',
        entityId: user.id,
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        details: { email: user.email },
        createdAt: now,
      });

      return toPublicUser(user);
    });
  },

  async getUserById(userId: string): Promise<UserPublic | null> {
    return storeRepo.read((state) => {
      const user = state.users.find((u) => u.id === userId);
      if (!user || user.isActive === false) return null;
      return toPublicUser(user);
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
      user.updatedAt = new Date().toISOString();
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
    input: {
      name: string;
      username?: string;
      email: string;
      password: string;
      role: UserRole;
      phone?: string;
      mustChangePassword?: boolean;
    },
    actor: { id: string; name: string; role: UserRole }
  ) {
    return storeRepo.mutate((state) => {
      const email = input.email.trim().toLowerCase();
      const username = input.username?.trim().toLowerCase();

      if (state.users.some((u) => u.email === email)) {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
      }
      if (username && state.users.some((u) => u.username?.toLowerCase() === username)) {
        throw new AppError(409, 'USERNAME_EXISTS', 'An account with this username already exists.');
      }
      if (input.role === 'super_admin' && actor.role !== 'super_admin') {
        throw new AppError(403, 'FORBIDDEN_ROLE', 'Only a Super Admin can create another Super Admin.');
      }

      const now = new Date().toISOString();
      const user: StoredUser = {
        id: generateId('usr'),
        username: username || email.split('@')[0],
        email,
        name: input.name.trim(),
        phone: input.phone?.trim(),
        role: input.role,
        isActive: true,
        mustChangePassword: input.mustChangePassword ?? true,
        passwordHash: hashPassword(input.password),
        addresses: [],
        wishlistProductIds: [],
        createdAt: now,
        updatedAt: now,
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
        details: {
          email: user.email,
          username: user.username,
          role: user.role,
          mustChangePassword: user.mustChangePassword,
        },
        createdAt: now,
      });
      return toPublicUser(user);
    });
  },

  async updateStaffAccount(
    targetUserId: string,
    updates: { name?: string; role?: UserRole; isActive?: boolean; phone?: string },
    actor: { id: string; name: string; role: UserRole }
  ) {
    return storeRepo.mutate((state) => {
      const user = state.users.find((u) => u.id === targetUserId);
      if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'Staff account not found.');

      if (user.role === 'super_admin' && actor.role !== 'super_admin') {
        throw new AppError(403, 'FORBIDDEN_ROLE', 'Only a Super Admin can modify a Super Admin account.');
      }
      if (updates.role === 'super_admin' && actor.role !== 'super_admin') {
        throw new AppError(403, 'FORBIDDEN_ROLE', 'Only a Super Admin can assign the super_admin role.');
      }
      if (targetUserId === actor.id && updates.isActive === false) {
        throw new AppError(400, 'CANNOT_SELF_DEACTIVATE', 'You cannot deactivate your own active session.');
      }

      // Guard against leaving the platform with zero active Super Admins
      if (user.role === 'super_admin' && (updates.isActive === false || (updates.role && updates.role !== 'super_admin'))) {
        const otherActiveSuperAdmins = state.users.filter(
          (u) => u.id !== targetUserId && u.role === 'super_admin' && u.isActive !== false
        );
        if (otherActiveSuperAdmins.length === 0) {
          throw new AppError(
            400,
            'LAST_SUPER_ADMIN',
            'At least one active Super Admin must remain on the platform.'
          );
        }
      }

      const now = new Date().toISOString();
      const prevRole = user.role;
      const prevActive = user.isActive !== false;

      if (updates.name !== undefined) user.name = updates.name.trim();
      if (updates.phone !== undefined) user.phone = updates.phone.trim();
      if (updates.role !== undefined) user.role = updates.role;
      if (updates.isActive !== undefined) user.isActive = updates.isActive;
      user.updatedAt = now;

      state.auditLogs.unshift({
        id: generateId('aud'),
        action: 'STAFF_ACCOUNT_UPDATED',
        entityType: 'User',
        entityId: user.id,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        details: {
          email: user.email,
          roleChange: prevRole !== user.role ? `${prevRole} -> ${user.role}` : undefined,
          activeChange: prevActive !== user.isActive ? `${prevActive} -> ${user.isActive}` : undefined,
        },
        createdAt: now,
      });

      return toPublicUser(user);
    });
  },

  async issueTemporaryPassword(
    targetUserId: string,
    temporaryPassword: string,
    actor: { id: string; name: string; role: UserRole }
  ) {
    return storeRepo.mutate((state) => {
      const user = state.users.find((u) => u.id === targetUserId);
      if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'Account not found.');

      if (user.role === 'super_admin' && actor.role !== 'super_admin') {
        throw new AppError(403, 'FORBIDDEN_ROLE', 'Only a Super Admin can reset a Super Admin password.');
      }

      const now = new Date().toISOString();
      user.passwordHash = hashPassword(temporaryPassword);
      user.mustChangePassword = true;
      user.updatedAt = now;

      state.auditLogs.unshift({
        id: generateId('aud'),
        action: 'STAFF_TEMP_PASSWORD_ISSUED',
        entityType: 'User',
        entityId: user.id,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        details: { email: user.email, mustChangePassword: true },
        createdAt: now,
      });

      return toPublicUser(user);
    });
  },
};

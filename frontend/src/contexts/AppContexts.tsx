import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type {
  Brand,
  BusinessConfig,
  Category,
  FeatureKey,
  ThemeTokens,
  UserPublic,
} from '../../../shared/types/index.js';
import { apiRequest, setAuthToken } from '../services/api';

// ==================== CONFIG & THEME CONTEXT ====================

export interface StoreCapabilities {
  onlinePaymentAvailable: boolean;
  onlinePaymentIsMock: boolean;
  codEnabled: boolean;
  shippingMode: 'shiprocket' | 'mock' | 'manual';
  googleSignInAvailable: boolean;
  googleClientId: string | null;
}

const DEFAULT_CAPABILITIES: StoreCapabilities = {
  onlinePaymentAvailable: false,
  onlinePaymentIsMock: false,
  codEnabled: true,
  shippingMode: 'manual',
  googleSignInAvailable: false,
  googleClientId: null,
};

interface ConfigContextValue {
  config: BusinessConfig | null;
  categories: Category[];
  brands: Brand[];
  capabilities: StoreCapabilities;
  storageMode: 'mongodb' | 'local_json';
  loading: boolean;
  refreshConfig: () => Promise<void>;
  isFeatureActive: (key: FeatureKey) => boolean;
}

const ConfigContext = createContext<ConfigContextValue | null>(null);

function applyThemeTokensToDocument(tokens: ThemeTokens, faviconUrl?: string) {
  const root = document.documentElement;
  root.style.setProperty('--sc-primary', tokens.primary);
  root.style.setProperty('--sc-secondary', tokens.secondary);
  root.style.setProperty('--sc-accent', tokens.accent);
  root.style.setProperty('--sc-bg', tokens.background);
  root.style.setProperty('--sc-surface', tokens.surface);
  root.style.setProperty('--sc-text', tokens.text);
  root.style.setProperty('--sc-text-muted', tokens.textMuted);
  root.style.setProperty('--sc-btn-bg', tokens.buttonBg);
  root.style.setProperty('--sc-btn-text', tokens.buttonText);
  root.style.setProperty('--sc-border', tokens.border);

  if (tokens.fontDisplay) {
    root.style.setProperty('--font-display', `'${tokens.fontDisplay}', system-ui, -apple-system, sans-serif`);
  }
  if (tokens.fontBody) {
    root.style.setProperty('--font-body', `'${tokens.fontBody}', system-ui, -apple-system, sans-serif`);
  }

  const radiusMap = {
    sharp: ['0.25rem', '0.375rem'],
    balanced: ['0.5rem', '0.75rem'],
    rounded: ['0.75rem', '1rem'],
  } as const;
  const [rSm, rLg] = radiusMap[tokens.borderRadius] || radiusMap.balanced;
  root.style.setProperty('--sc-radius', rSm);
  root.style.setProperty('--sc-radius-lg', rLg);

  if (faviconUrl) {
    let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = faviconUrl;
  }
}

export const ConfigProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [config, setConfig] = useState<BusinessConfig | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [capabilities, setCapabilities] = useState<StoreCapabilities>(DEFAULT_CAPABILITIES);
  const [storageMode, setStorageMode] = useState<'mongodb' | 'local_json'>('local_json');
  const [loading, setLoading] = useState(true);

  const refreshConfig = useCallback(async () => {
    try {
      const data = await apiRequest<{
        config: BusinessConfig;
        categories: Category[];
        brands: Brand[];
        storageMode: 'mongodb' | 'local_json';
        capabilities?: StoreCapabilities;
      }>('/api/v1/config/public');
      setConfig(data.config);
      setCategories(data.categories);
      setBrands(data.brands);
      setStorageMode(data.storageMode);
      if (data.capabilities) {
        setCapabilities(data.capabilities);
      }
      applyThemeTokensToDocument(data.config.theme.published, data.config.faviconUrl);
      document.title =
        data.config.seo?.metaTitle || `${data.config.businessName} — ${data.config.tagline}`;
    } catch (err) {
      console.error('Failed to load business config:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshConfig();
  }, [refreshConfig]);

  const isFeatureActive = useCallback(
    (key: FeatureKey) => {
      if (!config) return false;
      return Boolean(config.features.platformAllowed[key] && config.features.shopEnabled[key]);
    },
    [config]
  );

  return (
    <ConfigContext.Provider
      value={{
        config,
        categories,
        brands,
        capabilities,
        storageMode,
        loading,
        refreshConfig,
        isFeatureActive,
      }}
    >
      {children}
    </ConfigContext.Provider>
  );
};

export function useConfig() {
  const ctx = useContext(ConfigContext);
  if (!ctx) throw new Error('useConfig must be used inside ConfigProvider');
  return ctx;
}

// ==================== AUTH CONTEXT ====================

interface AuthContextValue {
  user: UserPublic | null;
  needsOwnerSetup: boolean;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<UserPublic>;
  register: (input: { name: string; email: string; password: string; phone?: string }) => Promise<UserPublic>;
  bootstrapOwner: (input: {
    name: string;
    username?: string;
    email: string;
    password: string;
    phone?: string;
  }) => Promise<UserPublic>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<UserPublic>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUserDirect: (u: UserPublic) => void;
  isShopStaff: boolean;
  isSuperAdmin: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserPublic | null>(null);
  const [needsOwnerSetup, setNeedsOwnerSetup] = useState(false);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const status = await apiRequest<{ needsOwnerSetup: boolean }>('/api/v1/auth/status');
      setNeedsOwnerSetup(status.needsOwnerSetup);
      try {
        const me = await apiRequest<{ user: UserPublic }>('/api/v1/auth/me');
        setUser(me.user);
      } catch {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (identifier: string, password: string) => {
    const res = await apiRequest<{ user: UserPublic; token: string }>('/api/v1/auth/login', {
      method: 'POST',
      body: { identifier, password },
    });
    setAuthToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const register = async (input: { name: string; email: string; password: string; phone?: string }) => {
    const res = await apiRequest<{ user: UserPublic; token: string }>('/api/v1/auth/register', {
      method: 'POST',
      body: input,
    });
    setAuthToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const bootstrapOwner = async (input: {
    name: string;
    username?: string;
    email: string;
    password: string;
    phone?: string;
  }) => {
    const res = await apiRequest<{ user: UserPublic; token: string }>('/api/v1/auth/bootstrap-owner', {
      method: 'POST',
      body: input,
    });
    setAuthToken(res.token);
    setUser(res.user);
    setNeedsOwnerSetup(false);
    return res.user;
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    const res = await apiRequest<{ user: UserPublic }>('/api/v1/auth/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword },
    });
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    await apiRequest('/api/v1/auth/logout', { method: 'POST' }).catch(() => {});
    setAuthToken(null);
    setUser(null);
  };

  const isShopStaff = Boolean(user && user.role !== 'customer');
  const isSuperAdmin = Boolean(user && user.role === 'super_admin');

  return (
    <AuthContext.Provider
      value={{
        user,
        needsOwnerSetup,
        loading,
        login,
        register,
        bootstrapOwner,
        changePassword,
        logout,
        refreshUser,
        setUserDirect: setUser,
        isShopStaff,
        isSuperAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

// ==================== CART CONTEXT ====================

export interface CartItem {
  productId: string;
  variantId: string;
  sku: string;
  productName: string;
  variantLabel: string;
  imageUrl: string;
  unitPricePaise: number;
  mrpPaise: number;
  quantity: number;
  maxAvailable: number;
}

interface CartContextValue {
  items: CartItem[];
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  addItem: (item: Omit<CartItem, 'quantity'>, qty?: number) => void;
  updateQty: (productId: string, variantId: string, qty: number) => void;
  removeItem: (productId: string, variantId: string) => void;
  clearCart: () => void;
  totalCount: number;
  subtotalPaise: number;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItem[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const addItem = useCallback(
    (incoming: Omit<CartItem, 'quantity'>, qty = 1) => {
      setItems((prev) => {
        const idx = prev.findIndex(
          (i) => i.productId === incoming.productId && i.variantId === incoming.variantId
        );
        if (idx >= 0) {
          const next = [...prev];
          const desired = Math.min(incoming.maxAvailable || 20, next[idx].quantity + qty);
          next[idx] = { ...next[idx], quantity: desired, maxAvailable: incoming.maxAvailable };
          return next;
        }
        return [...prev, { ...incoming, quantity: Math.min(incoming.maxAvailable || 20, qty) }];
      });
      showToast(`Added "${incoming.productName}" to cart`);
    },
    [showToast]
  );

  const updateQty = useCallback((productId: string, variantId: string, qty: number) => {
    if (qty <= 0) {
      setItems((prev) => prev.filter((i) => !(i.productId === productId && i.variantId === variantId)));
      return;
    }
    setItems((prev) =>
      prev.map((i) =>
        i.productId === productId && i.variantId === variantId
          ? { ...i, quantity: Math.min(i.maxAvailable || 20, qty) }
          : i
      )
    );
  }, []);

  const removeItem = useCallback((productId: string, variantId: string) => {
    setItems((prev) => prev.filter((i) => !(i.productId === productId && i.variantId === variantId)));
  }, []);

  const clearCart = useCallback(() => setItems([]), []);

  const totalCount = items.reduce((s, i) => s + i.quantity, 0);
  const subtotalPaise = items.reduce((s, i) => s + i.unitPricePaise * i.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        drawerOpen,
        setDrawerOpen,
        addItem,
        updateQty,
        removeItem,
        clearCart,
        totalCount,
        subtotalPaise,
        toastMessage,
        showToast,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}

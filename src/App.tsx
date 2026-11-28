/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  AuthModal,
  ForcePasswordChangeScreen,
  PortalLoginScreen,
} from '../frontend/src/components/auth/AuthModal';
import {
  AuthProvider,
  CartProvider,
  ConfigProvider,
  useAuth,
  useCart,
  useConfig,
} from '../frontend/src/contexts/AppContexts';
import { CustomerPortal } from '../frontend/src/portals/customer/CustomerPortal';
import { PlatformAdminPortal } from '../frontend/src/portals/platform-admin/PlatformAdminPortal';
import { ShopAdminPortal } from '../frontend/src/portals/shop-admin/ShopAdminPortal';

type ActivePortal = 'customer' | 'shop-admin' | 'platform-admin';

function resolvePortalFromPath(pathname: string): ActivePortal {
  const clean = pathname.toLowerCase();
  if (clean === '/admin' || clean.startsWith('/admin/')) return 'platform-admin';
  if (clean === '/shop' || clean.startsWith('/shop/')) return 'shop-admin';
  return 'customer';
}

function setRobotsMetaTag(noindex: boolean) {
  let meta = document.querySelector("meta[name='robots']") as HTMLMetaElement | null;
  if (noindex) {
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'robots';
      document.head.appendChild(meta);
    }
    meta.content = 'noindex, nofollow';
  } else if (meta) {
    meta.remove();
  }
}

const MultiPortalShell: React.FC = () => {
  const { loading: configLoading } = useConfig();
  const { user, loading: authLoading, isShopStaff, isSuperAdmin } = useAuth();
  const { toastMessage } = useCart();

  const [portal, setPortal] = useState<ActivePortal>(() =>
    resolvePortalFromPath(window.location.pathname)
  );
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authDefaultTab, setAuthDefaultTab] = useState<'login' | 'register'>('login');

  useEffect(() => {
    const onPopState = () => {
      setPortal(resolvePortalFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Ensure /shop and /admin are strictly non-indexed by search engines
  useEffect(() => {
    setRobotsMetaTag(portal === 'shop-admin' || portal === 'platform-admin');
  }, [portal]);

  const navigateToPortal = useCallback((target: ActivePortal) => {
    const targetPath =
      target === 'platform-admin' ? '/admin' : target === 'shop-admin' ? '/shop' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setPortal(target);
    window.scrollTo({ top: 0 });
  }, []);

  const handleOpenCustomerAuth = useCallback((tab: 'login' | 'register' = 'login') => {
    setAuthDefaultTab(tab);
    setAuthModalOpen(true);
  }, []);

  if (configLoading || authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8FB] text-[#5B6E82] text-sm">
        Loading platform...
      </div>
    );
  }

  // Enforce mandatory password rotation when an administrator issued a temporary password
  if (user?.mustChangePassword && (portal === 'shop-admin' || portal === 'platform-admin')) {
    return <ForcePasswordChangeScreen />;
  }

  return (
    <>
      {portal === 'customer' && <CustomerPortal onOpenAuth={handleOpenCustomerAuth} />}

      {portal === 'shop-admin' &&
        (isShopStaff ? (
          <ShopAdminPortal onOpenPortal={navigateToPortal} />
        ) : (
          <PortalLoginScreen
            portalType="shop"
            onBackToStorefront={() => navigateToPortal('customer')}
          />
        ))}

      {portal === 'platform-admin' &&
        (isSuperAdmin ? (
          <PlatformAdminPortal onOpenPortal={navigateToPortal} />
        ) : (
          <PortalLoginScreen
            portalType="admin"
            onBackToStorefront={() => navigateToPortal('customer')}
          />
        ))}

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        defaultTab={authDefaultTab}
      />

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-3 text-xs font-semibold text-white bg-[#102A43] rounded-lg shadow-lg border border-slate-700 max-w-sm"
        >
          {toastMessage}
        </div>
      )}
    </>
  );
};

export default function App() {
  return (
    <ConfigProvider>
      <AuthProvider>
        <CartProvider>
          <MultiPortalShell />
        </CartProvider>
      </AuthProvider>
    </ConfigProvider>
  );
}

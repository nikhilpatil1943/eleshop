/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AuthModal } from '../frontend/src/components/auth/AuthModal';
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

const MultiPortalShell: React.FC = () => {
  const { loading: configLoading } = useConfig();
  const { isShopStaff, isSuperAdmin, needsOwnerSetup } = useAuth();
  const { toastMessage } = useCart();

  const [portal, setPortal] = useState<ActivePortal>('customer');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authDefaultTab, setAuthDefaultTab] = useState<'login' | 'register' | 'claim_owner'>('login');
  const [pendingPortal, setPendingPortal] = useState<ActivePortal | null>(null);

  const handleOpenPortal = (target: ActivePortal) => {
    if (target === 'shop-admin' && !isShopStaff) {
      setPendingPortal('shop-admin');
      setAuthDefaultTab(needsOwnerSetup ? 'claim_owner' : 'login');
      setAuthModalOpen(true);
      return;
    }
    if (target === 'platform-admin' && !isSuperAdmin) {
      setPendingPortal('platform-admin');
      setAuthDefaultTab(needsOwnerSetup ? 'claim_owner' : 'login');
      setAuthModalOpen(true);
      return;
    }
    setPortal(target);
    window.scrollTo({ top: 0 });
  };

  const handleOpenAuth = (tab: 'login' | 'register' | 'claim_owner' = 'login') => {
    setPendingPortal(null);
    setAuthDefaultTab(tab);
    setAuthModalOpen(true);
  };

  if (configLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm">
        Loading storefront configuration...
      </div>
    );
  }

  return (
    <>
      {portal === 'customer' && (
        <CustomerPortal onOpenPortal={handleOpenPortal} onOpenAuth={handleOpenAuth} />
      )}

      {portal === 'shop-admin' && isShopStaff && (
        <ShopAdminPortal onOpenPortal={handleOpenPortal} />
      )}

      {portal === 'platform-admin' && isSuperAdmin && (
        <PlatformAdminPortal onOpenPortal={handleOpenPortal} />
      )}

      <AuthModal
        open={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingPortal(null);
        }}
        defaultTab={authDefaultTab}
        onSuccess={(role) => {
          if (pendingPortal === 'shop-admin' && role !== 'customer') {
            setPortal('shop-admin');
          } else if (pendingPortal === 'platform-admin' && role === 'super_admin') {
            setPortal('platform-admin');
          }
          setPendingPortal(null);
        }}
      />

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-3 text-xs font-semibold text-white bg-slate-900 rounded-lg shadow-lg border border-slate-700 max-w-sm"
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

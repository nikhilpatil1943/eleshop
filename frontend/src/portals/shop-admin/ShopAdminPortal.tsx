import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  ExternalLink,
  LayoutDashboard,
  Menu,
  Package,
  Palette,
  Settings2,
  Shield,
  ShoppingBag,
  Sliders,
  Tag,
  Users,
  X,
} from 'lucide-react';
import type { Order } from '../../../../shared/types/index.js';
import { formatINR } from '../../../../shared/utils/money.js';
import { useAuth, useConfig } from '../../contexts/AppContexts';
import { apiRequest } from '../../services/api';
import { StockStatusLabel } from '../../components/common/CommonUI';
import {
  AdminEnquiriesAndStaffPanel,
  AdminOrdersPanel,
  AdminPricingPanel,
  AdminStorefrontAndFeaturesPanel,
} from './OrdersPricingSettingsPanels';
import { AdminInventoryPanel, AdminProductsPanel } from './ProductsAndInventoryPanels';
import { ThemeEditorPanel } from './ThemeEditorPanel';

type AdminTab =
  | 'dashboard'
  | 'products'
  | 'inventory'
  | 'orders'
  | 'pricing'
  | 'appearance'
  | 'storefront'
  | 'enquiries';

interface DashboardData {
  kpis: {
    totalOrders: number;
    totalSalesPaise: number;
    pendingOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    publishedProducts: number;
    totalCustomers: number;
    lowStockCount: number;
    activeCampaigns: number;
    openEnquiries: number;
  };
  recentOrders: Order[];
  lowStockAlerts: Array<{
    id: string;
    sku: string;
    productName: string;
    variantLabel: string;
    available: number;
    lowStockThreshold: number;
    stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock';
  }>;
  categoryBreakdown: Array<{ categorySlug: string; categoryName: string; revenuePaise: number }>;
  storageMode: 'mongodb' | 'local_json';
}

export const ShopAdminPortal: React.FC<{
  onOpenPortal: (portal: 'customer' | 'shop-admin' | 'platform-admin') => void;
}> = ({ onOpenPortal }) => {
  const { config } = useConfig();
  const { user, isSuperAdmin, logout } = useAuth();

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);

  useEffect(() => {
    if (activeTab === 'dashboard') {
      apiRequest<DashboardData>('/api/v1/admin/dashboard')
        .then(setDashboard)
        .catch(() => {});
    }
  }, [activeTab]);

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'products', label: 'Products & Catalogue', icon: Package },
    { id: 'inventory', label: 'Inventory & Stock', icon: Boxes },
    { id: 'orders', label: 'Orders & Fulfilment', icon: ShoppingBag },
    { id: 'pricing', label: 'Pricing & Campaigns', icon: Tag },
    { id: 'appearance', label: 'Appearance & Theme', icon: Palette },
    { id: 'storefront', label: 'Storefront & Features', icon: Sliders },
    { id: 'enquiries', label: 'Enquiries & Staff', icon: Users },
  ];

  const activeLabel = navItems.find((n) => n.id === activeTab)?.label || 'Dashboard';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Left Sidebar (256px, clean neutral UI unaffected by storefront theme edits) */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-white border-r border-slate-200 shrink-0 sticky top-0 h-screen">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center gap-2.5">
          {config?.logoMarkUrl && (
            <img src={config.logoMarkUrl} alt={config.businessName} className="w-7 h-7" />
          )}
          <div className="min-w-0">
            <p className="text-sm font-display font-bold text-slate-900 truncate">
              {config?.businessName || 'Shop Portal'}
            </p>
            <p className="text-[11px] text-slate-500 truncate">Shop Admin Portal</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors text-left ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-1.5 text-xs">
          <button
            type="button"
            onClick={() => onOpenPortal('customer')}
            className="w-full flex items-center justify-between px-3 py-2 font-semibold text-slate-700 hover:bg-slate-100 rounded-lg"
          >
            <span>View Storefront</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => onOpenPortal('platform-admin')}
              className="w-full flex items-center justify-between px-3 py-2 font-semibold text-blue-800 hover:bg-blue-50 rounded-lg"
            >
              <span>Platform Super-Admin</span>
              <Shield className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex bg-slate-950/50">
          <div className="w-64 bg-white h-full flex flex-col">
            <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between">
              <span className="text-sm font-display font-bold">Shop Portal</span>
              <button type="button" onClick={() => setSidebarOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setSidebarOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold rounded-lg ${
                      activeTab === item.id ? 'bg-slate-900 text-white' : 'text-slate-600'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-slate-200 space-y-2 text-xs">
              <button
                type="button"
                onClick={() => onOpenPortal('customer')}
                className="w-full py-2 font-semibold border border-slate-300 rounded-lg"
              >
                Switch to Storefront
              </button>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => onOpenPortal('platform-admin')}
                  className="w-full py-2 font-semibold bg-blue-800 text-white rounded-lg"
                >
                  Platform Super-Admin
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Admin Top Bar Contract: Breadcrumb Left | Primary Actions Right */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 border border-slate-200 rounded-lg"
              aria-label="Open admin menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs sm:text-sm truncate">
              <span className="text-slate-400">Shop Portal / </span>
              <span className="font-display font-bold text-slate-900">{activeLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 text-xs">
            <span className="hidden sm:inline text-slate-500">
              {user?.name} · <span className="capitalize">{user?.role.replace('_', ' ')}</span>
            </span>
            <button
              type="button"
              onClick={() => onOpenPortal('customer')}
              className="px-3 py-1.5 font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              Storefront
            </button>
            <button
              type="button"
              onClick={() => {
                logout();
                onOpenPortal('customer');
              }}
              className="px-3 py-1.5 font-semibold text-slate-600 hover:text-slate-900 whitespace-nowrap"
            >
              Sign Out
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-display font-bold text-slate-900">
                    {config?.businessName} — Operations Overview
                  </h1>
                  <p className="text-sm text-slate-600">
                    Branch: {config?.branch.city}, {config?.branch.state} · Storage:{' '}
                    {dashboard?.storageMode === 'mongodb'
                      ? 'MongoDB Atlas (Live)'
                      : 'Local File Repository (Dev Mode)'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('appearance')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
                >
                  <Palette className="w-3.5 h-3.5" />
                  Customize Storefront Theme
                </button>
              </div>

              {/* 4-Column KPI Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[
                  {
                    label: 'Gross Revenue',
                    value: formatINR(dashboard?.kpis.totalSalesPaise || 0),
                    sub: `${dashboard?.kpis.totalOrders || 0} total orders`,
                  },
                  {
                    label: 'Orders Pending Fulfilment',
                    value: String(dashboard?.kpis.pendingOrders || 0),
                    sub: `${dashboard?.kpis.completedOrders || 0} delivered · ${dashboard?.kpis.cancelledOrders || 0} cancelled`,
                  },
                  {
                    label: 'Low / Out-of-Stock Alerts',
                    value: String(dashboard?.kpis.lowStockCount || 0),
                    sub: `${dashboard?.kpis.publishedProducts || 0} published products`,
                  },
                  {
                    label: 'Active Campaigns & Enquiries',
                    value: `${dashboard?.kpis.activeCampaigns || 0} / ${dashboard?.kpis.openEnquiries || 0}`,
                    sub: `${dashboard?.kpis.totalCustomers || 0} registered customers`,
                  },
                ].map((kpi) => (
                  <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
                    <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
                    <p className="text-2xl font-display font-bold tabular-nums text-slate-900">
                      {kpi.value}
                    </p>
                    <p className="text-xs text-slate-500">{kpi.sub}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Low Stock Watchlist */}
                <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-display font-bold text-slate-900 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      Low &amp; Out-of-Stock Watchlist
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('inventory')}
                      className="text-xs font-semibold text-blue-800 hover:underline"
                    >
                      Manage Inventory
                    </button>
                  </div>
                  {(dashboard?.lowStockAlerts || []).length === 0 ? (
                    <p className="text-xs text-slate-500">All published SKUs are above reorder threshold.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 text-xs">
                      {dashboard?.lowStockAlerts.map((item) => (
                        <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{item.productName}</p>
                            <p className="font-mono text-[11px] text-slate-500 truncate">
                              {item.sku} · Available: {item.available} (Threshold ≤ {item.lowStockThreshold})
                            </p>
                          </div>
                          <StockStatusLabel status={item.stockStatus} />
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Recent Orders */}
                <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-display font-bold text-slate-900">Recent Orders</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('orders')}
                      className="text-xs font-semibold text-blue-800 hover:underline"
                    >
                      All Orders
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 text-xs">
                    {(dashboard?.recentOrders || []).map((ord) => (
                      <div key={ord.id} className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="font-mono font-semibold text-slate-900">
                            {ord.orderNumber} · {ord.customerName}
                          </p>
                          <p className="text-slate-500 uppercase text-[11px]">
                            {ord.status.replace(/_/g, ' ')} · {ord.paymentStatus}
                          </p>
                        </div>
                        <span className="font-mono font-bold tabular-nums text-slate-900">
                          {formatINR(ord.grandTotalPaise)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          )}

          {activeTab === 'products' && <AdminProductsPanel />}
          {activeTab === 'inventory' && <AdminInventoryPanel />}
          {activeTab === 'orders' && <AdminOrdersPanel />}
          {activeTab === 'pricing' && <AdminPricingPanel />}
          {activeTab === 'appearance' && <ThemeEditorPanel />}
          {activeTab === 'storefront' && <AdminStorefrontAndFeaturesPanel />}
          {activeTab === 'enquiries' && <AdminEnquiriesAndStaffPanel />}
        </main>
      </div>
    </div>
  );
};

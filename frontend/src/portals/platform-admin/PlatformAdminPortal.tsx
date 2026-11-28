import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Building2,
  CheckCircle2,
  Download,
  ExternalLink,
  FileJson,
  History,
  ImagePlus,
  Menu,
  Palette,
  Plug,
  RefreshCcw,
  Save,
  Shield,
  Sliders,
  Terminal,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  AuditLog,
  FeatureKey,
  IntegrationStatusItem,
  MediaAssetRecord,
} from '../../../../shared/types/index.js';
import { useAuth, useCart, useConfig } from '../../contexts/AppContexts';
import { apiRequest } from '../../services/api';
import { AdminEnquiriesAndStaffPanel } from '../shop-admin/OrdersPricingSettingsPanels';
import { ThemeEditorPanel } from '../shop-admin/ThemeEditorPanel';

interface ApiEndpointDoc {
  group: string;
  method: string;
  path: string;
  auth: string;
  summary: string;
}

interface ConfigDiffItem {
  path: string;
  before: unknown;
  after: unknown;
}

interface BackupSummary {
  id: string;
  configVersion: number;
  reason: string;
  createdBy: string;
  createdAt: string;
  businessName: string;
}

type SuperAdminTab =
  | 'profile'
  | 'appearance'
  | 'json-config'
  | 'integrations'
  | 'features'
  | 'staff'
  | 'audit';

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

export const PlatformAdminPortal: React.FC<{
  onOpenPortal: (portal: 'customer' | 'shop-admin' | 'platform-admin') => void;
}> = ({ onOpenPortal }) => {
  const { config, storageMode, refreshConfig } = useConfig();
  const { user, logout } = useAuth();
  const { showToast } = useCart();

  const [tab, setTab] = useState<SuperAdminTab>('profile');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Business Profile Form
  const [profileSaving, setProfileSaving] = useState(false);
  const [uploadingLogoSlot, setUploadingLogoSlot] = useState<string | null>(null);
  const [profileForm, setProfileForm] = useState({
    businessName: config?.businessName || '',
    legalName: config?.legalName || '',
    tagline: config?.tagline || '',
    description: config?.description || '',
    announcementText: config?.announcementText || '',
    announcementEnabled: config?.announcementEnabled ?? true,
    logoUrl: config?.logoUrl || '',
    logoDarkUrl: config?.logoDarkUrl || '',
    logoMarkUrl: config?.logoMarkUrl || '',
    faviconUrl: config?.faviconUrl || '',
    city: config?.branch.city || '',
    state: config?.branch.state || '',
    pincode: config?.branch.pincode || '',
    addressPlaceholder: config?.branch.addressPlaceholder || '',
    phonePlaceholder: config?.branch.phonePlaceholder || '',
    emailPlaceholder: config?.branch.emailPlaceholder || '',
    hoursPlaceholder: config?.branch.hoursPlaceholder || '',
    gstPlaceholder: config?.branch.gstPlaceholder || '',
    warrantyPolicy: config?.policies.warrantyPolicy || '',
    shippingPolicy: config?.policies.shippingPolicy || '',
    returnPolicy: config?.policies.returnPolicy || '',
    metaTitle: config?.seo?.metaTitle || '',
    metaDescription: config?.seo?.metaDescription || '',
    instagram: config?.socialLinks?.instagram || '',
    facebook: config?.socialLinks?.facebook || '',
    whatsapp: config?.socialLinks?.whatsapp || '',
    website: config?.socialLinks?.website || '',
  });

  // Integrations, Backups, Audit, API Docs
  const [integrations, setIntegrations] = useState<IntegrationStatusItem[]>([]);
  const [integrationMeta, setIntegrationMeta] = useState<{
    bypassOptionalEnvChecks: boolean;
    mockIntegrationsEnabled: boolean;
    businessConfigFile: string;
  } | null>(null);
  const [backups, setBackups] = useState<BackupSummary[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [apiDocs, setApiDocs] = useState<{
    service: string;
    version: string;
    authentication: string;
    endpoints: ApiEndpointDoc[];
  } | null>(null);

  // JSON Import / Export & Safe Reload State
  const [importJsonText, setImportJsonText] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [importDiff, setImportDiff] = useState<ConfigDiffItem[] | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [reloadPreview, setReloadPreview] = useState<{
    hasNewerUiOverrides: boolean;
    diff: ConfigDiffItem[];
  } | null>(null);

  useEffect(() => {
    if (!config) return;
    setProfileForm({
      businessName: config.businessName || '',
      legalName: config.legalName || '',
      tagline: config.tagline || '',
      description: config.description || '',
      announcementText: config.announcementText || '',
      announcementEnabled: config.announcementEnabled ?? true,
      logoUrl: config.logoUrl || '',
      logoDarkUrl: config.logoDarkUrl || '',
      logoMarkUrl: config.logoMarkUrl || '',
      faviconUrl: config.faviconUrl || '',
      city: config.branch.city || '',
      state: config.branch.state || '',
      pincode: config.branch.pincode || '',
      addressPlaceholder: config.branch.addressPlaceholder || '',
      phonePlaceholder: config.branch.phonePlaceholder || '',
      emailPlaceholder: config.branch.emailPlaceholder || '',
      hoursPlaceholder: config.branch.hoursPlaceholder || '',
      gstPlaceholder: config.branch.gstPlaceholder || '',
      warrantyPolicy: config.policies.warrantyPolicy || '',
      shippingPolicy: config.policies.shippingPolicy || '',
      returnPolicy: config.policies.returnPolicy || '',
      metaTitle: config.seo?.metaTitle || '',
      metaDescription: config.seo?.metaDescription || '',
      instagram: config.socialLinks?.instagram || '',
      facebook: config.socialLinks?.facebook || '',
      whatsapp: config.socialLinks?.whatsapp || '',
      website: config.socialLinks?.website || '',
    });
  }, [config]);

  const loadAuxData = async () => {
    const [intRes, bakRes, audRes, docRes] = await Promise.all([
      apiRequest<{
        integrations: IntegrationStatusItem[];
        bypassOptionalEnvChecks: boolean;
        mockIntegrationsEnabled: boolean;
        businessConfigFile: string;
      }>('/api/v1/config/integrations').catch(() => null),
      apiRequest<{ backups: BackupSummary[] }>('/api/v1/config/backups').catch(() => ({ backups: [] })),
      apiRequest<{ logs: AuditLog[] }>('/api/v1/admin/audit-logs').catch(() => ({ logs: [] })),
      apiRequest<{
        service: string;
        version: string;
        authentication: string;
        endpoints: ApiEndpointDoc[];
      }>('/api/v1/docs').catch(() => null),
    ]);
    if (intRes) {
      setIntegrations(intRes.integrations);
      setIntegrationMeta({
        bypassOptionalEnvChecks: intRes.bypassOptionalEnvChecks,
        mockIntegrationsEnabled: intRes.mockIntegrationsEnabled,
        businessConfigFile: intRes.businessConfigFile,
      });
    }
    setBackups(bakRes.backups);
    setAuditLogs(audRes.logs);
    if (docRes) setApiDocs(docRes);
  };

  useEffect(() => {
    loadAuxData();
  }, [tab]);

  if (!config) return null;

  const navItems: Array<{
    id: SuperAdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'profile', label: 'Business Profile & Logos', icon: Building2 },
    { id: 'appearance', label: 'Appearance & Theme', icon: Palette },
    { id: 'json-config', label: 'JSON Config & Backups', icon: FileJson },
    { id: 'integrations', label: 'Integrations & Env', icon: Plug },
    { id: 'features', label: 'Feature Modules', icon: Sliders },
    { id: 'staff', label: 'Staff & Roles', icon: Users },
    { id: 'audit', label: 'Audit Trail & API', icon: Terminal },
  ];

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    try {
      await apiRequest('/api/v1/config/shop', {
        method: 'PUT',
        body: {
          businessName: profileForm.businessName,
          legalName: profileForm.legalName,
          tagline: profileForm.tagline,
          description: profileForm.description,
          announcementText: profileForm.announcementText,
          announcementEnabled: profileForm.announcementEnabled,
          logoUrl: profileForm.logoUrl,
          logoDarkUrl: profileForm.logoDarkUrl,
          logoMarkUrl: profileForm.logoMarkUrl,
          faviconUrl: profileForm.faviconUrl,
          branch: {
            city: profileForm.city,
            state: profileForm.state,
            pincode: profileForm.pincode,
            addressPlaceholder: profileForm.addressPlaceholder,
            phonePlaceholder: profileForm.phonePlaceholder,
            emailPlaceholder: profileForm.emailPlaceholder,
            hoursPlaceholder: profileForm.hoursPlaceholder,
            gstPlaceholder: profileForm.gstPlaceholder,
          },
          policies: {
            warrantyPolicy: profileForm.warrantyPolicy,
            shippingPolicy: profileForm.shippingPolicy,
            returnPolicy: profileForm.returnPolicy,
          },
          seo: {
            metaTitle: profileForm.metaTitle,
            metaDescription: profileForm.metaDescription,
          },
          socialLinks: {
            instagram: profileForm.instagram,
            facebook: profileForm.facebook,
            whatsapp: profileForm.whatsapp,
            website: profileForm.website,
          },
        },
      });
      await refreshConfig();
      await loadAuxData();
      showToast('Business profile saved with automatic config backup');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save business profile');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleLogoUpload = async (
    slot: 'logoUrl' | 'logoDarkUrl' | 'logoMarkUrl' | 'faviconUrl',
    file: File | undefined
  ) => {
    if (!file) return;
    setUploadingLogoSlot(slot);
    try {
      const dataBase64 = await fileToBase64(file);
      const res = await apiRequest<{ asset: MediaAssetRecord }>('/api/v1/media/upload', {
        method: 'POST',
        body: {
          filename: file.name,
          mimeType: file.type || 'image/svg+xml',
          dataBase64,
          alt: `${profileForm.businessName} ${slot}`,
        },
      });
      setProfileForm((prev) => ({ ...prev, [slot]: res.asset.url }));
      showToast('Logo uploaded! Click "Save Business Profile" to publish.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Logo upload failed');
    } finally {
      setUploadingLogoSlot(null);
    }
  };

  const handleExportConfigJson = async () => {
    try {
      const res = await apiRequest<{ config: Record<string, unknown> }>('/api/v1/config/export');
      const jsonStr = JSON.stringify(res.config, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${config.configId}-config-v${config.configVersion || 1}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Exported sanitized Business Configuration JSON (zero secrets)');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed');
    }
  };

  const handlePreviewOrApplyImport = async (confirm: boolean) => {
    setImportError(null);
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(importJsonText);
    } catch {
      setImportError('Invalid JSON syntax. Please check brackets, quotes, and commas.');
      return;
    }

    try {
      const res = await apiRequest<{
        applied: boolean;
        diff: ConfigDiffItem[];
        backupId?: string;
      }>('/api/v1/config/import', {
        method: 'POST',
        body: {
          mode: confirm ? importMode : 'preview',
          confirm,
          config: parsed,
        },
      });

      if (!confirm) {
        setImportDiff(res.diff);
        showToast(`Preview ready: ${res.diff.length} field change(s) detected`);
      } else {
        setImportDiff(null);
        setImportJsonText('');
        await refreshConfig();
        await loadAuxData();
        showToast(`JSON config applied (${importMode}) with automatic backup ${res.backupId}`);
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Import validation failed');
    }
  };

  const handleReloadBaseline = async (confirm: boolean) => {
    try {
      const res = await apiRequest<{
        applied: boolean;
        hasNewerUiOverrides?: boolean;
        diff?: ConfigDiffItem[];
      }>('/api/v1/config/reload-json', {
        method: 'POST',
        body: { confirm },
      });
      if (!confirm) {
        setReloadPreview({
          hasNewerUiOverrides: Boolean(res.hasNewerUiOverrides),
          diff: res.diff || [],
        });
      } else {
        setReloadPreview(null);
        await refreshConfig();
        await loadAuxData();
        showToast('Baseline JSON reloaded safely (prior configuration backed up)');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Reload failed');
    }
  };

  const handleRestoreBackup = async (backupId: string) => {
    try {
      await apiRequest(`/api/v1/config/backups/${backupId}/restore`, { method: 'POST' });
      await refreshConfig();
      await loadAuxData();
      showToast('Restored configuration snapshot successfully');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Restore failed');
    }
  };

  const toggleIntegrationSetting = async (
    key: 'razorpayEnabled' | 'codEnabled' | 'shiprocketEnabled' | 'googleSignInEnabled',
    val: boolean
  ) => {
    try {
      await apiRequest('/api/v1/config/shop', {
        method: 'PUT',
        body: { integrations: { [key]: val } },
      });
      await refreshConfig();
      await loadAuxData();
      showToast(`Updated integration setting: ${key}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update integration setting');
    }
  };

  const togglePlatformFeature = async (key: FeatureKey, nextVal: boolean) => {
    try {
      await apiRequest('/api/v1/config/features/platform', {
        method: 'PUT',
        body: { platformAllowed: { [key]: nextVal } },
      });
      await refreshConfig();
      showToast(`Platform availability for ${key}: ${nextVal ? 'Permitted' : 'Restricted'}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update platform feature');
    }
  };

  const featureKeys = Object.keys(config.features.platformAllowed) as FeatureKey[];
  const activeLabel = navItems.find((n) => n.id === tab)?.label || 'Super Admin';

  const statusBadge = (status: IntegrationStatusItem['status']) => {
    if (status === 'connected') return 'text-emerald-800 bg-emerald-50 border-emerald-200';
    if (status === 'mock_mode') return 'text-amber-900 bg-amber-50 border-amber-300';
    if (status === 'not_configured') return 'text-slate-700 bg-slate-100 border-slate-300';
    return 'text-slate-500 bg-slate-50 border-slate-200';
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-[#102A43] text-slate-100 shrink-0 sticky top-0 h-screen">
        <div className="h-16 px-5 border-b border-white/10 flex items-center gap-2.5">
          <Shield className="w-5 h-5 text-sky-400 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-display font-bold truncate">Super Admin</p>
            <p className="text-[11px] text-slate-300 truncate">
              {config.configId} · v{config.configVersion || 1}
            </p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors text-left ${
                  active ? 'bg-[#246BCE] text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-1.5 text-xs">
          <button
            type="button"
            onClick={() => onOpenPortal('shop-admin')}
            className="w-full flex items-center justify-between px-3 py-2 font-semibold text-slate-200 hover:bg-white/10 rounded-lg"
          >
            <span>Open Shop Portal (/shop)</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onOpenPortal('customer')}
            className="w-full flex items-center justify-between px-3 py-2 font-semibold text-sky-300 hover:bg-white/10 rounded-lg"
          >
            <span>View Customer Storefront</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex bg-slate-950/60">
          <div className="w-64 bg-[#102A43] text-white h-full flex flex-col">
            <div className="h-14 px-4 border-b border-white/10 flex items-center justify-between">
              <span className="text-sm font-display font-bold">Super Admin (/admin)</span>
              <button type="button" onClick={() => setSidebarOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setSidebarOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold rounded-lg ${
                      tab === item.id ? 'bg-[#246BCE] text-white' : 'text-slate-300'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-white/10 space-y-2 text-xs">
              <button
                type="button"
                onClick={() => onOpenPortal('shop-admin')}
                className="w-full py-2 font-semibold bg-white/10 rounded-lg"
              >
                Shop Portal (/shop)
              </button>
              <button
                type="button"
                onClick={() => onOpenPortal('customer')}
                className="w-full py-2 font-semibold bg-[#246BCE] rounded-lg"
              >
                Customer Storefront
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 border border-slate-200 rounded-lg"
              aria-label="Open super admin menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs sm:text-sm truncate">
              <span className="text-slate-400">Super Admin / </span>
              <span className="font-display font-bold text-slate-900">{activeLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 text-xs">
            <span className="hidden md:inline text-slate-500">
              {user?.email} · <strong className="font-mono">v{config.configVersion || 1}</strong>
            </span>
            <button
              type="button"
              onClick={() => onOpenPortal('customer')}
              className="px-3 py-1.5 font-semibold border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Storefront
            </button>
            <button
              type="button"
              onClick={() => {
                logout();
                onOpenPortal('customer');
              }}
              className="px-3 py-1.5 font-semibold text-slate-600 hover:text-slate-900"
            >
              Sign Out
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
          {/* 1. BUSINESS PROFILE & LOGOS */}
          {tab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-6 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-display font-bold text-slate-900">
                    Business Profile, Contact &amp; Brand Logos
                  </h1>
                  <p className="text-sm text-slate-600">
                    Edit all white-label shop fields directly in the UI. Unverified client fields stay
                    blank on the public storefront until confirmed here.
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={profileSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 font-semibold text-white bg-[#102A43] hover:bg-[#1B4F9C] rounded-lg"
                >
                  <Save className="w-4 h-4" />
                  {profileSaving ? 'Saving...' : 'Save Business Profile'}
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
                  <h2 className="text-sm font-display font-bold text-slate-900">Brand Identity &amp; SEO</h2>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Business Display Name</label>
                    <input
                      type="text"
                      required
                      value={profileForm.businessName}
                      onChange={(e) => setProfileForm({ ...profileForm, businessName: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Legal Business Name</label>
                    <input
                      type="text"
                      value={profileForm.legalName}
                      onChange={(e) => setProfileForm({ ...profileForm, legalName: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Tagline</label>
                    <input
                      type="text"
                      value={profileForm.tagline}
                      onChange={(e) => setProfileForm({ ...profileForm, tagline: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Store Description</label>
                    <textarea
                      rows={2}
                      value={profileForm.description}
                      onChange={(e) => setProfileForm({ ...profileForm, description: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">SEO Meta Title</label>
                    <input
                      type="text"
                      value={profileForm.metaTitle}
                      onChange={(e) => setProfileForm({ ...profileForm, metaTitle: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">SEO Meta Description</label>
                    <textarea
                      rows={2}
                      value={profileForm.metaDescription}
                      onChange={(e) => setProfileForm({ ...profileForm, metaDescription: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </section>

                <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-display font-bold text-slate-900">
                      Branch Contact &amp; Compliance
                    </h2>
                    <span className="text-[11px] font-medium text-amber-800">
                      Blank fields stay hidden publicly
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">City</label>
                      <input
                        type="text"
                        value={profileForm.city}
                        onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">State</label>
                      <input
                        type="text"
                        value={profileForm.state}
                        onChange={(e) => setProfileForm({ ...profileForm, state: e.target.value })}
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">PIN Code</label>
                      <input
                        type="text"
                        value={profileForm.pincode}
                        onChange={(e) => setProfileForm({ ...profileForm, pincode: e.target.value })}
                        className="w-full px-2.5 py-2 font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  {(
                    [
                      { key: 'addressPlaceholder', label: 'Verified Street Address' },
                      { key: 'phonePlaceholder', label: 'Verified Business Phone' },
                      { key: 'emailPlaceholder', label: 'Verified Support Email' },
                      { key: 'hoursPlaceholder', label: 'Verified Store Hours' },
                      { key: 'gstPlaceholder', label: 'Verified GSTIN' },
                    ] as const
                  ).map((field) => {
                    const needsConfirm =
                      !profileForm[field.key] || profileForm[field.key].startsWith('[');
                    return (
                      <div key={field.key}>
                        <div className="flex items-center justify-between mb-1">
                          <label className="font-semibold text-slate-700">{field.label}</label>
                          {needsConfirm && (
                            <span className="text-[10px] font-semibold text-amber-700">
                              Needs client confirmation
                            </span>
                          )}
                        </div>
                        <input
                          type="text"
                          value={profileForm[field.key]}
                          onChange={(e) =>
                            setProfileForm({ ...profileForm, [field.key]: e.target.value })
                          }
                          placeholder="Leave blank until confirmed with owner"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                    );
                  })}
                </section>
              </div>

              {/* Brand Logo Uploader */}
              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-display font-bold text-slate-900">
                    Logo Assets &amp; Favicon Upload
                  </h2>
                  <p className="text-slate-500 mt-0.5">
                    Replace the light header wordmark, dark footer wordmark, compact icon mark, or
                    favicon via direct file upload (SVG, PNG, WebP).
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {(
                    [
                      { slot: 'logoUrl', label: 'Primary Light Logo', darkBg: false },
                      { slot: 'logoDarkUrl', label: 'Dark / Footer Logo', darkBg: true },
                      { slot: 'logoMarkUrl', label: 'Compact Icon Mark', darkBg: false },
                      { slot: 'faviconUrl', label: 'Browser Favicon', darkBg: false },
                    ] as const
                  ).map((item) => (
                    <div key={item.slot} className="border border-slate-200 rounded-lg p-3 space-y-2.5">
                      <p className="font-semibold text-slate-800">{item.label}</p>
                      <div
                        className={`h-16 rounded-md border border-slate-200 flex items-center justify-center p-2 ${
                          item.darkBg ? 'bg-[#0B1F33]' : 'bg-slate-50'
                        }`}
                      >
                        {profileForm[item.slot] ? (
                          <img
                            src={profileForm[item.slot]}
                            alt={item.label}
                            className="max-h-12 max-w-full object-contain"
                          />
                        ) : (
                          <span className="text-[11px] text-slate-400">No asset</span>
                        )}
                      </div>
                      <label className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 font-semibold border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer">
                        <ImagePlus className="w-3.5 h-3.5" />
                        {uploadingLogoSlot === item.slot ? 'Uploading...' : 'Replace File'}
                        <input
                          type="file"
                          accept="image/svg+xml,image/png,image/webp,image/jpeg"
                          className="hidden"
                          onChange={(e) => handleLogoUpload(item.slot, e.target.files?.[0])}
                        />
                      </label>
                    </div>
                  ))}
                </div>
              </section>
            </form>
          )}

          {/* 2. APPEARANCE & THEME */}
          {tab === 'appearance' && <ThemeEditorPanel />}

          {/* 3. DUAL-MODE JSON CONFIG IMPORT/EXPORT & BACKUPS */}
          {tab === 'json-config' && (
            <div className="space-y-6 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-display font-bold text-slate-900">
                    Dual-Mode JSON Configuration &amp; Backups
                  </h1>
                  <p className="text-sm text-slate-600">
                    Export sanitized JSON (zero secrets), preview diffs before importing, safely reload
                    disk JSON, or restore automatic backups.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleExportConfigJson}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-white bg-[#102A43] hover:bg-[#1B4F9C] rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export Sanitized JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReloadBaseline(false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg"
                  >
                    <RefreshCcw className="w-3.5 h-3.5" />
                    Check Baseline JSON Diff
                  </button>
                </div>
              </div>

              {reloadPreview && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-amber-950">
                        Safe Baseline Disk Reload Preview ({reloadPreview.diff.length} difference(s))
                      </p>
                      {reloadPreview.hasNewerUiOverrides && (
                        <p className="text-amber-900">
                          Warning: Active database configuration has newer Super Admin UI edits than the
                          baseline disk file. Confirming will back up your current config first.
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setReloadPreview(null)}
                        className="px-3 py-1.5 border border-amber-400 rounded-md font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReloadBaseline(true)}
                        className="px-3 py-1.5 bg-amber-900 text-white rounded-md font-semibold"
                      >
                        Backup &amp; Confirm Reload
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Import JSON Panel */}
              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-display font-bold text-slate-900">
                      Import Business JSON (Validate → Diff Preview → Confirm)
                    </h2>
                    <p className="text-slate-500">
                      Upload or paste a partial or complete Business JSON file. Secret keys are
                      automatically rejected.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded-lg font-semibold cursor-pointer hover:bg-slate-50">
                    <Upload className="w-3.5 h-3.5" />
                    Load .json File
                    <input
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          setImportJsonText(await f.text());
                          setImportDiff(null);
                          setImportError(null);
                        }
                      }}
                    />
                  </label>
                </div>

                {importError && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 font-medium">
                    {importError}
                  </div>
                )}

                <textarea
                  rows={8}
                  value={importJsonText}
                  onChange={(e) => {
                    setImportJsonText(e.target.value);
                    setImportDiff(null);
                  }}
                  placeholder='Paste JSON, e.g. { "tagline": "Trusted Computer Retail & IT Solutions" }'
                  className="w-full p-3 font-mono text-[11px] border border-slate-300 rounded-lg"
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-4">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                      <input
                        type="radio"
                        name="importMode"
                        checked={importMode === 'merge'}
                        onChange={() => setImportMode('merge')}
                      />
                      Merge (Update supplied keys)
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                      <input
                        type="radio"
                        name="importMode"
                        checked={importMode === 'replace'}
                        onChange={() => setImportMode('replace')}
                      />
                      Full Replace
                    </label>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={!importJsonText.trim()}
                      onClick={() => handlePreviewOrApplyImport(false)}
                      className="px-4 py-2 font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                    >
                      1. Validate &amp; Preview Diff
                    </button>
                    <button
                      type="button"
                      disabled={!importDiff || importDiff.length === 0}
                      onClick={() => handlePreviewOrApplyImport(true)}
                      className="px-4 py-2 font-semibold text-white bg-[#102A43] hover:bg-[#1B4F9C] rounded-lg disabled:opacity-45"
                    >
                      2. Backup &amp; Apply ({importMode})
                    </button>
                  </div>
                </div>

                {importDiff && (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                    <p className="font-semibold text-slate-900">
                      Diff Preview ({importDiff.length} field change(s))
                    </p>
                    {importDiff.length === 0 ? (
                      <p className="text-slate-500">No changes detected vs active configuration.</p>
                    ) : (
                      <div className="max-h-48 overflow-y-auto divide-y divide-slate-200 font-mono text-[11px]">
                        {importDiff.map((d, i) => (
                          <div key={i} className="py-1.5 space-y-0.5">
                            <p className="font-bold text-slate-900">{d.path}</p>
                            <p className="text-red-700 truncate">− {JSON.stringify(d.before)}</p>
                            <p className="text-emerald-700 truncate">+ {JSON.stringify(d.after)}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Automatic Backups List */}
              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-display font-bold text-slate-900 flex items-center gap-2">
                  <History className="w-4 h-4 text-[#1B4F9C]" />
                  Automatic Configuration Backups ({backups.length})
                </h2>
                {backups.length === 0 ? (
                  <p className="text-slate-500">
                    Automatic backups are created every time you publish themes, edit business settings,
                    or import JSON.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {backups.map((b) => (
                      <div key={b.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-900">
                            v{b.configVersion} · {b.reason}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Saved by {b.createdBy} · {new Date(b.createdAt).toLocaleString('en-IN')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRestoreBackup(b.id)}
                          className="px-3 py-1.5 font-semibold border border-slate-300 rounded-md hover:bg-slate-50"
                        >
                          Restore Snapshot
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* 4. INTEGRATIONS & ENVIRONMENT STATUS */}
          {tab === 'integrations' && (
            <div className="space-y-6 text-xs">
              <div>
                <h1 className="text-xl font-display font-bold text-slate-900">
                  Integrations &amp; Environment Status
                </h1>
                <p className="text-sm text-slate-600">
                  Each service is detected independently from runtime environment variables. Secrets are
                  never displayed or exported.
                </p>
              </div>

              {integrationMeta && (
                <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-6">
                  <div>
                    <span className="text-slate-500 block">Storage Engine</span>
                    <strong className="font-mono text-slate-900">{storageMode}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">BYPASS_OPTIONAL_ENV_CHECKS</span>
                    <strong className="font-mono text-slate-900">
                      {String(integrationMeta.bypassOptionalEnvChecks)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">MOCK_INTEGRATIONS_ENABLED</span>
                    <strong className="font-mono text-slate-900">
                      {String(integrationMeta.mockIntegrationsEnabled)}
                    </strong>
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-slate-500 block">Baseline JSON Path</span>
                    <strong className="font-mono text-slate-900 truncate block">
                      {integrationMeta.businessConfigFile}
                    </strong>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {integrations.map((item) => (
                  <div
                    key={item.key}
                    className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-display font-bold text-slate-900">{item.name}</h3>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold uppercase rounded border ${statusBadge(
                            item.status
                          )}`}
                        >
                          {item.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-slate-600 leading-relaxed">{item.guidance}</p>
                      {item.missingEnvVars.length > 0 && (
                        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                          <p className="font-semibold text-slate-700 flex items-center gap-1 mb-1">
                            <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                            Missing .env variable(s):
                          </p>
                          <p className="font-mono text-[11px] text-slate-700">
                            {item.missingEnvVars.join(', ')}
                          </p>
                        </div>
                      )}
                      {item.status === 'connected' && (
                        <p className="text-emerald-700 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Verified active
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                      {item.key === 'razorpay' && (
                        <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                          <input
                            type="checkbox"
                            checked={config.integrations.razorpayEnabled}
                            onChange={(e) =>
                              toggleIntegrationSetting('razorpayEnabled', e.target.checked)
                            }
                          />
                          Enable Razorpay when keys present
                        </label>
                      )}
                      {item.key === 'shiprocket' && (
                        <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                          <input
                            type="checkbox"
                            checked={config.integrations.shiprocketEnabled}
                            onChange={(e) =>
                              toggleIntegrationSetting('shiprocketEnabled', e.target.checked)
                            }
                          />
                          Enable Shiprocket live quotes
                        </label>
                      )}
                      {item.key === 'google_auth' && (
                        <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                          <input
                            type="checkbox"
                            checked={config.integrations.googleSignInEnabled}
                            onChange={(e) =>
                              toggleIntegrationSetting('googleSignInEnabled', e.target.checked)
                            }
                          />
                          Enable optional Google Sign-In
                        </label>
                      )}
                      {item.key === 'mongodb' && (
                        <span className="text-slate-500">Primary required database</span>
                      )}
                      {item.key === 'cloudinary' && (
                        <span className="text-slate-500">Auto-switches from Local to Cloudinary</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. FEATURE MODULES */}
          {tab === 'features' && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <h2 className="text-base font-display font-bold">
                  Platform-Level vs Shop-Level Feature Availability
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Control which modules are permitted for this deployment. Restricting a module hides
                  it cleanly without deleting underlying database records.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                      <th className="py-3 px-4">Module Key</th>
                      <th className="py-3 px-4">Platform Allowed</th>
                      <th className="py-3 px-4">Shop Active</th>
                      <th className="py-3 px-4 text-right">Platform Gate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {featureKeys.map((key) => {
                      const allowed = config.features.platformAllowed[key];
                      const enabled = config.features.shopEnabled[key];
                      return (
                        <tr key={key}>
                          <td className="py-3 px-4 font-mono font-semibold text-slate-900">{key}</td>
                          <td className="py-3 px-4 font-semibold">
                            {allowed ? (
                              <span className="text-emerald-700">Allowed</span>
                            ) : (
                              <span className="text-red-700">Restricted</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {enabled ? 'Enabled by Shop' : 'Disabled'}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => togglePlatformFeature(key, !allowed)}
                              className={`px-3 py-1.5 font-semibold rounded-md border ${
                                allowed
                                  ? 'border-slate-300 text-slate-700 hover:bg-slate-50'
                                  : 'bg-[#102A43] text-white border-[#102A43]'
                              }`}
                            >
                              {allowed ? 'Restrict Module' : 'Allow Module'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 6. STAFF & ROLES */}
          {tab === 'staff' && <AdminEnquiriesAndStaffPanel staffOnly />}

          {/* 7. AUDIT TRAIL & REST API REFERENCE */}
          {tab === 'audit' && (
            <div className="space-y-6">
              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h2 className="text-sm font-display font-bold">Immutable Platform &amp; Shop Audit Logs</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                        <th className="py-2.5 px-3">Timestamp</th>
                        <th className="py-2.5 px-3">Action</th>
                        <th className="py-2.5 px-3">Actor</th>
                        <th className="py-2.5 px-3">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {auditLogs.slice(0, 40).map((log) => (
                        <tr key={log.id}>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                            {new Date(log.createdAt).toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">
                            {log.action}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">
                            {log.actorName} ({log.actorRole})
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                            {JSON.stringify(log.details)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {apiDocs && (
                <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-display font-bold flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-[#1B4F9C]" />
                      {apiDocs.service} ({apiDocs.endpoints.length} endpoints)
                    </h2>
                    <span className="text-[11px] font-mono text-slate-500">
                      Docs: /docs/API_REFERENCE.md
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                          <th className="py-2 px-3">Method</th>
                          <th className="py-2 px-3">Endpoint</th>
                          <th className="py-2 px-3">Access</th>
                          <th className="py-2 px-3">Summary</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {apiDocs.endpoints.map((ep, i) => (
                          <tr key={i}>
                            <td className="py-2 px-3 font-mono font-bold text-[#1B4F9C]">{ep.method}</td>
                            <td className="py-2 px-3 font-mono text-slate-900">{ep.path}</td>
                            <td className="py-2 px-3 text-slate-600 whitespace-nowrap">{ep.auth}</td>
                            <td className="py-2 px-3 text-slate-700">{ep.summary}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

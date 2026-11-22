import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  RefreshCcw,
  Shield,
  Sliders,
  Terminal,
} from 'lucide-react';
import type { AuditLog, FeatureKey } from '../../../../shared/types/index.js';
import { useAuth, useCart, useConfig } from '../../contexts/AppContexts';
import { apiRequest } from '../../services/api';

interface ApiEndpointDoc {
  group: string;
  method: string;
  path: string;
  auth: string;
  summary: string;
}

export const PlatformAdminPortal: React.FC<{
  onOpenPortal: (portal: 'customer' | 'shop-admin' | 'platform-admin') => void;
}> = ({ onOpenPortal }) => {
  const { config, storageMode, refreshConfig } = useConfig();
  const { user } = useAuth();
  const { showToast } = useCart();

  const [tab, setTab] = useState<'features' | 'api-docs' | 'audit' | 'config'>('features');
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [apiDocs, setApiDocs] = useState<{
    service: string;
    version: string;
    authentication: string;
    endpoints: ApiEndpointDoc[];
  } | null>(null);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    apiRequest<{ service: string; version: string; authentication: string; endpoints: ApiEndpointDoc[] }>(
      '/api/v1/docs'
    )
      .then(setApiDocs)
      .catch(() => {});

    apiRequest<{ logs: AuditLog[] }>('/api/v1/admin/audit-logs')
      .then((res) => setAuditLogs(res.logs))
      .catch(() => {});
  }, [tab]);

  if (!config) return null;

  const featureKeys = Object.keys(config.features.platformAllowed) as FeatureKey[];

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

  const handleCleanReset = async () => {
    setResetting(true);
    try {
      await apiRequest('/api/v1/config/platform/reset-seed', { method: 'POST' });
      await refreshConfig();
      showToast('Clean Sarwadnya Computer business configuration reloaded');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="h-16 bg-slate-900 text-white px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <Shield className="w-5 h-5 text-sky-400 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-sm font-display font-bold truncate">
              Platform Super-Admin Portal
            </h1>
            <p className="text-[11px] text-slate-400 truncate">
              White-Label Config: {config.configId} · {user?.email}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 text-xs shrink-0">
          <button
            type="button"
            onClick={() => onOpenPortal('shop-admin')}
            className="px-3 py-1.5 font-semibold bg-white/10 hover:bg-white/20 rounded-lg whitespace-nowrap"
          >
            Shop Portal
          </button>
          <button
            type="button"
            onClick={() => onOpenPortal('customer')}
            className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold bg-sky-600 hover:bg-sky-500 rounded-lg whitespace-nowrap"
          >
            Storefront
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Segmented Portal Sections */}
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg text-xs font-semibold">
          {(
            [
              { id: 'features', label: 'Platform Feature Entitlements', icon: Sliders },
              { id: 'api-docs', label: 'REST API Reference (/api/v1)', icon: BookOpen },
              { id: 'audit', label: 'Audit Trail', icon: Terminal },
              { id: 'config', label: 'White-Label Config & Reset', icon: RefreshCcw },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-md transition-colors ${
                  tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {tab === 'features' && (
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-display font-bold">
                Platform-Level vs Shop-Level Feature Availability
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                Platform Super-Admin controls which modules are permitted for this deployment. When a
                module is restricted here, the Shop Owner cannot activate it, while existing data remains
                preserved safely.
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
                                : 'bg-slate-900 text-white border-slate-900'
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

        {tab === 'api-docs' && apiDocs && (
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-display font-bold">{apiDocs.service}</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Version: <span className="font-mono">{apiDocs.version}</span> · Auth:{' '}
                  {apiDocs.authentication}
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500">
                Full documentation also in /docs/API_REFERENCE.md
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                    <th className="py-2.5 px-3">Group</th>
                    <th className="py-2.5 px-3">Method</th>
                    <th className="py-2.5 px-3">Endpoint</th>
                    <th className="py-2.5 px-3">Access</th>
                    <th className="py-2.5 px-3">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {apiDocs.endpoints.map((ep, i) => (
                    <tr key={i} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-medium text-slate-600">{ep.group}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-blue-800">{ep.method}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-900">{ep.path}</td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{ep.auth}</td>
                      <td className="py-2.5 px-3 text-slate-700">{ep.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {tab === 'audit' && (
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-display font-bold">Immutable Platform &amp; Shop Audit Logs</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                    <th className="py-2.5 px-3">Timestamp</th>
                    <th className="py-2.5 px-3">Action</th>
                    <th className="py-2.5 px-3">Entity</th>
                    <th className="py-2.5 px-3">Actor</th>
                    <th className="py-2.5 px-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">{log.action}</td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {log.entityType} ({log.entityId})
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
        )}

        {tab === 'config' && (
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-display font-bold">
                  Loaded White-Label Business Configuration
                </h2>
                <p className="text-slate-600 mt-0.5">
                  Loaded from <code className="font-mono">business-configs/{config.configId}/store.config.json</code> ·
                  Active storage engine: <strong className="font-mono">{storageMode}</strong>
                </p>
              </div>
              <button
                type="button"
                disabled={resetting}
                onClick={handleCleanReset}
                className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg"
              >
                <RefreshCcw className="w-3.5 h-3.5" />
                {resetting ? 'Reloading...' : 'Reset Seed & Reload Business Config'}
              </button>
            </div>
            <pre className="p-4 bg-slate-900 text-slate-100 rounded-lg overflow-x-auto max-h-96 font-mono text-[11px] leading-relaxed">
              {JSON.stringify(config, null, 2)}
            </pre>
          </section>
        )}
      </main>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  RotateCcw,
  Save,
  UploadCloud,
} from 'lucide-react';
import type { ThemeTokens } from '../../../../shared/types/index.js';
import { evaluateThemeContrast } from '../../../../shared/utils/contrast.js';
import { useCart, useConfig } from '../../contexts/AppContexts';
import { apiRequest } from '../../services/api';

const COLOR_FIELDS: Array<{
  key: keyof Omit<ThemeTokens, 'borderRadius' | 'fontDisplay' | 'fontBody'>;
  label: string;
  help: string;
}> = [
  { key: 'primary', label: 'Primary Brand', help: 'Links, active borders, brand accents' },
  { key: 'secondary', label: 'Secondary Dark', help: 'Footer and top utility bar' },
  { key: 'accent', label: 'Accent Highlight', help: 'Focus rings and refined highlights' },
  { key: 'background', label: 'Page Background', help: 'Main neutral canvas (60% budget)' },
  { key: 'surface', label: 'Card / Surface', help: 'Product cards, panels, header' },
  { key: 'text', label: 'Primary Text', help: 'Headings and main body copy' },
  { key: 'textMuted', label: 'Muted Metadata Text', help: 'Subtitles, captions, categories' },
  { key: 'buttonBg', label: 'Primary CTA Fill', help: 'Add to Cart & Checkout buttons' },
  { key: 'buttonText', label: 'Primary CTA Text', help: 'Label inside primary buttons' },
  { key: 'border', label: 'Hairline Border', help: 'Dividers and card outlines' },
];

const FONT_OPTIONS = ['Plus Jakarta Sans', 'DM Sans', 'Inter', 'Manrope', 'Outfit'];

export const ThemeEditorPanel: React.FC = () => {
  const { config, refreshConfig } = useConfig();
  const { showToast } = useCart();

  const initialTokens = config?.theme.draft || config?.theme.published;
  const [tokens, setTokens] = useState<ThemeTokens>(
    initialTokens || {
      primary: '#102A43',
      secondary: '#0B1F33',
      accent: '#246BCE',
      background: '#F6F8FB',
      surface: '#FFFFFF',
      text: '#102A43',
      textMuted: '#5B6E82',
      buttonBg: '#1B4F9C',
      buttonText: '#FFFFFF',
      border: '#DCE4EE',
      borderRadius: 'balanced',
      fontDisplay: 'Plus Jakarta Sans',
      fontBody: 'DM Sans',
    }
  );
  const [activePresetId, setActivePresetId] = useState(
    config?.theme.activePresetId || 'sarwadnya-midnight-sapphire'
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const contrastChecks = useMemo(() => evaluateThemeContrast(tokens), [tokens]);
  const failedChecks = contrastChecks.filter((c) => !c.passesAA);

  if (!config) return null;

  const handleTokenChange = (key: keyof ThemeTokens, value: string) => {
    setTokens((prev) => ({ ...prev, [key]: value }));
  };

  const handleSelectPreset = (presetId: string) => {
    const preset = config.theme.presets.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(preset.id);
    setTokens({
      ...preset.tokens,
      fontDisplay: preset.tokens.fontDisplay || tokens.fontDisplay || 'Plus Jakarta Sans',
      fontBody: preset.tokens.fontBody || tokens.fontBody || 'DM Sans',
    });
  };

  const handleSave = async (mode: 'draft' | 'publish') => {
    setError(null);
    setSaving(true);
    try {
      await apiRequest('/api/v1/config/theme', {
        method: 'PUT',
        body: { tokens, activePresetId, mode },
      });
      await refreshConfig();
      showToast(
        mode === 'publish'
          ? 'Storefront theme published live! Changes persist across refreshes.'
          : 'Theme saved as draft.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save theme.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setError(null);
    setSaving(true);
    try {
      const defaultPreset =
        config.theme.presets.find((p) => p.recommended)?.id || config.theme.presets[0]?.id;
      const res = await apiRequest<{ theme: typeof config.theme }>('/api/v1/config/theme/reset', {
        method: 'POST',
        body: { presetId: defaultPreset },
      });
      setTokens(res.theme.published);
      setActivePresetId(res.theme.activePresetId);
      await refreshConfig();
      showToast('Storefront theme reset to Midnight Sapphire recommended default');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setSaving(false);
    }
  };

  const previewRadius =
    tokens.borderRadius === 'sharp' ? '4px' : tokens.borderRadius === 'rounded' ? '14px' : '8px';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-slate-900">Appearance &amp; Theme</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Customize the customer storefront palette, corner geometry, and typography. Admin consoles
            remain neutral and readable regardless of storefront color selections.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Default
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave('draft')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <Save className="w-3.5 h-3.5" />
            Save Draft
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave('publish')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#102A43] hover:bg-[#1B4F9C] rounded-lg"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Publish Live'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
          {error}
        </div>
      )}

      {/* Curated Classy Palette Presets */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-sm font-display font-bold text-slate-900">Curated Classy Presets</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Default: <strong>Midnight Sapphire</strong> — deep tailored navy (#102A43), refined sapphire
            CTAs (#1B4F9C), soft alabaster canvas (#F6F8FB), and pure white product cards.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {config.theme.presets.map((preset) => {
            const selected = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset.id)}
                className={`p-3.5 rounded-lg border text-left transition-all ${
                  selected
                    ? 'border-[#102A43] ring-1 ring-[#102A43] bg-slate-50/70'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-center gap-1.5 mb-2.5">
                  {[
                    preset.tokens.primary,
                    preset.tokens.buttonBg,
                    preset.tokens.accent,
                    preset.tokens.background,
                  ].map((hex, i) => (
                    <span
                      key={i}
                      className="w-5 h-5 rounded-md border border-slate-300/80"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                <p className="text-xs font-display font-bold text-slate-900">
                  {preset.name} {preset.recommended ? '(Recommended)' : ''}
                </p>
                <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{preset.description}</p>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Color Pickers, Typography & Contrast Validator */}
        <div className="xl:col-span-6 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-display font-bold text-slate-900">Design Tokens &amp; Typography</h2>
              <select
                value={tokens.borderRadius}
                onChange={(e) => handleTokenChange('borderRadius', e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="sharp">Corner Radius: Sharp (4px)</option>
                <option value="balanced">Corner Radius: Balanced (8px)</option>
                <option value="rounded">Corner Radius: Rounded (14px)</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Heading Font</label>
                <select
                  value={tokens.fontDisplay || 'Plus Jakarta Sans'}
                  onChange={(e) => handleTokenChange('fontDisplay', e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {FONT_OPTIONS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Body Font</label>
                <select
                  value={tokens.fontBody || 'DM Sans'}
                  onChange={(e) => handleTokenChange('fontBody', e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {FONT_OPTIONS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {COLOR_FIELDS.map((field) => (
                <div
                  key={field.key}
                  className="p-3 rounded-lg border border-slate-200 flex items-center gap-3"
                >
                  <input
                    type="color"
                    value={/^#[0-9A-Fa-f]{6}$/.test(tokens[field.key]) ? tokens[field.key] : '#102A43'}
                    onChange={(e) => handleTokenChange(field.key, e.target.value.toUpperCase())}
                    className="w-9 h-9 rounded cursor-pointer border border-slate-300 shrink-0"
                    aria-label={field.label}
                  />
                  <div className="flex-1 min-w-0">
                    <label className="block text-xs font-semibold text-slate-800 truncate">
                      {field.label}
                    </label>
                    <p className="text-[11px] text-slate-500 truncate">{field.help}</p>
                    <input
                      type="text"
                      maxLength={7}
                      value={tokens[field.key]}
                      onChange={(e) => handleTokenChange(field.key, e.target.value.toUpperCase())}
                      className="mt-1 w-24 px-2 py-0.5 text-xs font-mono border border-slate-300 rounded"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Real-Time WCAG AA Contrast Check */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-display font-bold text-slate-900">
                Accessibility &amp; WCAG AA Contrast Checks
              </h2>
              <span
                className={`text-xs font-semibold ${
                  failedChecks.length === 0 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {failedChecks.length === 0
                  ? 'All pairs pass WCAG AA'
                  : `${failedChecks.length} readability warning(s)`}
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {contrastChecks.map((chk) => (
                <div key={chk.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    {chk.passesAA ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    )}
                    <span className="text-slate-700 truncate">{chk.label}</span>
                  </div>
                  <span
                    className={`font-mono font-semibold tabular-nums shrink-0 ${
                      chk.passesAA ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {chk.ratio}:1 {chk.passesAA ? 'PASS' : 'LOW CONTRAST'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right: Live Representative Storefront Preview */}
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5">
              <Eye className="w-4 h-4 text-slate-500" />
              Live Storefront Preview
            </span>
            <span className="text-[11px] font-mono text-slate-500">
              {config.theme.draft ? 'Draft Saved' : 'Synced with Live'}
            </span>
          </div>

          <div
            className="p-5 space-y-5 transition-colors"
            style={{ backgroundColor: tokens.background, color: tokens.text }}
          >
            <div
              className="px-4 py-3 flex items-center justify-between border"
              style={{
                backgroundColor: tokens.surface,
                borderColor: tokens.border,
                borderRadius: previewRadius,
              }}
            >
              <span className="font-display font-bold text-sm" style={{ color: tokens.primary }}>
                {config.businessName}
              </span>
              <div className="flex items-center gap-3 text-xs" style={{ color: tokens.textMuted }}>
                <span className="hidden sm:inline">Laptops</span>
                <span className="hidden sm:inline">Desktops</span>
                <span
                  className="px-2.5 py-1 font-semibold"
                  style={{
                    backgroundColor: tokens.buttonBg,
                    color: tokens.buttonText,
                    borderRadius: previewRadius,
                  }}
                >
                  Cart (2)
                </span>
              </div>
            </div>

            <div
              className="p-5 border space-y-2.5"
              style={{
                backgroundColor: tokens.surface,
                borderColor: tokens.border,
                borderRadius: previewRadius,
              }}
            >
              <p className="text-[11px] font-semibold" style={{ color: tokens.accent }}>
                {config.branch.city} Branch · Genuine GST Billing
              </p>
              <h3 className="text-lg font-display font-bold leading-snug" style={{ color: tokens.text }}>
                Precision Laptops &amp; Workstations Built for Reliability
              </h3>
              <p className="text-xs" style={{ color: tokens.textMuted }}>
                Live branch inventory, multi-variant SKUs, and transparent manufacturer warranties.
              </p>
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <span
                  className="px-4 py-2 text-xs font-semibold"
                  style={{
                    backgroundColor: tokens.buttonBg,
                    color: tokens.buttonText,
                    borderRadius: previewRadius,
                  }}
                >
                  Explore Catalogue
                </span>
                <span
                  className="px-3.5 py-2 text-xs font-semibold border"
                  style={{ borderColor: tokens.border, borderRadius: previewRadius }}
                >
                  Active Offers
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div
                className="p-4 border space-y-2"
                style={{
                  backgroundColor: tokens.surface,
                  borderColor: tokens.border,
                  borderRadius: previewRadius,
                }}
              >
                <p className="text-[11px]" style={{ color: tokens.textMuted }}>
                  Dell · Laptops
                </p>
                <p className="text-sm font-display font-bold">Dell Inspiron 14 Pro</p>
                <div className="flex items-baseline gap-2">
                  <span className="text-base font-bold tabular-nums">₹58,899</span>
                  <span className="text-xs line-through tabular-nums" style={{ color: tokens.textMuted }}>
                    ₹72,999
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: tokens.border }}>
                  <span className="text-xs font-medium text-emerald-700">In Stock</span>
                  <span
                    className="px-3 py-1 text-xs font-semibold"
                    style={{
                      backgroundColor: tokens.buttonBg,
                      color: tokens.buttonText,
                      borderRadius: previewRadius,
                    }}
                  >
                    Add
                  </span>
                </div>
              </div>

              <div
                className="p-4 border space-y-2"
                style={{
                  backgroundColor: tokens.surface,
                  borderColor: tokens.border,
                  borderRadius: previewRadius,
                }}
              >
                <p className="text-[11px]" style={{ color: tokens.textMuted }}>
                  LG · Monitors
                </p>
                <p className="text-sm font-display font-bold">LG UltraFine 27" 4K IPS</p>
                <div className="flex items-baseline gap-2">
                  <span className="text-base font-bold tabular-nums">₹36,999</span>
                  <span className="text-xs line-through tabular-nums" style={{ color: tokens.textMuted }}>
                    ₹48,999
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: tokens.border }}>
                  <span className="text-xs font-medium text-amber-700">Limited Stock</span>
                  <span
                    className="px-3 py-1 text-xs font-semibold"
                    style={{
                      backgroundColor: tokens.buttonBg,
                      color: tokens.buttonText,
                      borderRadius: previewRadius,
                    }}
                  >
                    Add
                  </span>
                </div>
              </div>
            </div>

            <div
              className="px-4 py-3 text-xs text-slate-200 flex items-center justify-between"
              style={{ backgroundColor: tokens.secondary, borderRadius: previewRadius }}
            >
              <span className="font-semibold">{config.businessName}</span>
              <span className="text-slate-400">{config.branch.city}, Maharashtra</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * WCAG 2.1 relative luminance and contrast ratio calculator for Theme Editor accessibility checks.
 */

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.replace('#', '');
  if (!/^[0-9A-Fa-f]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const rgbA = hexToRgb(hexA);
  const rgbB = hexToRgb(hexB);
  if (!rgbA || !rgbB) return 1;
  const lumA = relativeLuminance(rgbA);
  const lumB = relativeLuminance(rgbB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export interface ContrastCheckItem {
  id: string;
  label: string;
  foreground: string;
  background: string;
  ratio: number;
  passesAA: boolean;
  passesLargeAA: boolean;
}

export function evaluateThemeContrast(tokens: {
  text: string;
  textMuted: string;
  background: string;
  surface: string;
  buttonText: string;
  buttonBg: string;
  primary: string;
}): ContrastCheckItem[] {
  const pairs = [
    { id: 'body-bg', label: 'Primary text on page background', fg: tokens.text, bg: tokens.background },
    { id: 'body-surface', label: 'Primary text on card surface', fg: tokens.text, bg: tokens.surface },
    { id: 'muted-surface', label: 'Muted metadata on card surface', fg: tokens.textMuted, bg: tokens.surface },
    { id: 'button', label: 'Button label on primary button', fg: tokens.buttonText, bg: tokens.buttonBg },
    { id: 'primary-surface', label: 'Brand primary links on surface', fg: tokens.primary, bg: tokens.surface },
  ];

  return pairs.map((p) => {
    const ratio = contrastRatio(p.fg, p.bg);
    return {
      id: p.id,
      label: p.label,
      foreground: p.fg,
      background: p.bg,
      ratio,
      passesAA: ratio >= 4.5,
      passesLargeAA: ratio >= 3.0,
    };
  });
}

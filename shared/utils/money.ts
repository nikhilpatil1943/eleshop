/**
 * Integer-based INR currency helpers (all monetary math stored in paise to avoid floating-point errors).
 * 1 INR = 100 paise.
 */

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export function paiseToRupees(paise: number): number {
  return paise / 100;
}

export function formatINR(paise: number, showDecimals = false): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(rupees);
}

export function calcDiscountPercent(mrpPaise: number, sellingPaise: number): number {
  if (mrpPaise <= 0 || sellingPaise >= mrpPaise) return 0;
  return Math.round(((mrpPaise - sellingPaise) / mrpPaise) * 100);
}

export function calcTaxComponentInclusive(grossPaise: number, gstRatePercent: number): number {
  if (grossPaise <= 0 || gstRatePercent <= 0) return 0;
  return Math.round(grossPaise - (grossPaise * 100) / (100 + gstRatePercent));
}

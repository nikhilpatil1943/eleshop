import React, { useState } from 'react';
import { Monitor, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import type { StockAvailabilityStatus } from '../../../../shared/types/index.js';
import { formatINR } from '../../../../shared/utils/money.js';

export const SafeProductImage: React.FC<{
  src?: string;
  alt: string;
  className?: string;
}> = ({ src, alt, className = 'w-full h-full object-cover' }) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-slate-400 p-4 text-center">
        <Monitor className="w-10 h-10 mb-2 opacity-60" />
        <span className="text-xs font-medium text-slate-500 line-clamp-2">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const StockStatusLabel: React.FC<{
  status: StockAvailabilityStatus;
  available?: number;
  showExactCount?: boolean;
  labels?: { inStock: string; lowStock: string; outOfStock: string };
}> = ({
  status,
  available,
  showExactCount = false,
  labels = { inStock: 'In Stock', lowStock: 'Limited Stock', outOfStock: 'Out of Stock' },
}) => {
  if (status === 'out_of_stock') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{labels.outOfStock}</span>
      </span>
    );
  }
  if (status === 'low_stock') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>
          {labels.lowStock}
          {showExactCount && typeof available === 'number' ? ` (${available} left)` : ''}
        </span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
      <span>
        {labels.inStock}
        {showExactCount && typeof available === 'number' ? ` (${available})` : ''}
      </span>
    </span>
  );
};

export const PriceBlock: React.FC<{
  mrpPaise: number;
  finalPricePaise: number;
  discountPercent: number;
  savingsPaise: number;
  showMrp?: boolean;
  showStrikethrough?: boolean;
  showDiscountPercent?: boolean;
  showSavingsAmount?: boolean;
  size?: 'sm' | 'lg';
}> = ({
  mrpPaise,
  finalPricePaise,
  discountPercent,
  savingsPaise,
  showMrp = true,
  showStrikethrough = true,
  showDiscountPercent = true,
  showSavingsAmount = false,
  size = 'sm',
}) => {
  const hasDiscount = mrpPaise > finalPricePaise && discountPercent > 0;
  return (
    <div className="space-y-0.5">
      <div className="flex items-baseline flex-wrap gap-x-2.5 gap-y-0.5">
        <span
          className={`font-display font-bold tabular-nums ${
            size === 'lg' ? 'text-2xl md:text-3xl' : 'text-lg'
          }`}
          style={{ color: 'var(--sc-text)' }}
        >
          {formatINR(finalPricePaise)}
        </span>
        {showMrp && hasDiscount && (
          <span
            className={`tabular-nums text-xs md:text-sm ${showStrikethrough ? 'line-through' : ''}`}
            style={{ color: 'var(--sc-text-muted)' }}
          >
            MRP {formatINR(mrpPaise)}
          </span>
        )}
        {showDiscountPercent && hasDiscount && (
          <span className="text-xs font-semibold tabular-nums text-emerald-700">
            {discountPercent}% off
          </span>
        )}
      </div>
      {showSavingsAmount && hasDiscount && savingsPaise > 0 && (
        <p className="text-xs font-medium text-emerald-700 tabular-nums">
          You save {formatINR(savingsPaise)}
        </p>
      )}
    </div>
  );
};

import React from 'react';
import { Droplet, Flame, Package, ShoppingBag, Wheat } from 'lucide-react';
import { ProductColor, ProductIcon } from '../types';

export const PRODUCT_COLOR_STYLES: Record<
  ProductColor,
  { iconBg: string; badge: string }
> = {
  amber: {
    iconBg: 'bg-amber-100 text-amber-700',
    badge: 'bg-amber-50 text-amber-800',
  },
  emerald: {
    iconBg: 'bg-emerald-100 text-emerald-700',
    badge: 'bg-emerald-50 text-emerald-800',
  },
  yellow: {
    iconBg: 'bg-yellow-100 text-yellow-700',
    badge: 'bg-yellow-50 text-yellow-800',
  },
  sky: {
    iconBg: 'bg-sky-100 text-sky-700',
    badge: 'bg-sky-50 text-sky-800',
  },
  red: {
    iconBg: 'bg-red-100 text-red-700',
    badge: 'bg-red-50 text-red-800',
  },
  violet: {
    iconBg: 'bg-violet-100 text-violet-700',
    badge: 'bg-violet-50 text-violet-800',
  },
};

export const ProductIconGlyph: React.FC<{
  icon: ProductIcon;
  className?: string;
}> = ({ icon, className = 'h-5 w-5' }) => {
  switch (icon) {
    case 'wheat':
      return <Wheat className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'droplet':
      return <Droplet className={className} />;
    case 'package':
      return <Package className={className} />;
    default:
      return <ShoppingBag className={className} />;
  }
};

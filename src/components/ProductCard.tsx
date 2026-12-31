import { Plus, Star } from 'lucide-react';
import type { Product } from '../lib/types';
import { rupee } from '../lib/api';
import QtyStepper from './QtyStepper';

export default function ProductCard({ product, quantity, onAdd, onQty, disabled }: {
  product: Product; quantity: number; onAdd: () => void; onQty: (v: number) => void; disabled: boolean;
}) {
  return (
    <div className="flex flex-col rounded-[22px] border border-[var(--brand-light)] bg-white p-2.5 shadow-[0_4px_18px_rgba(16,64,53,0.04)]">
      <div className="relative mb-2.5 h-[104px] overflow-hidden rounded-[16px] bg-[var(--brand-light)] sm:h-[128px] lg:h-[140px]">
        <img src={product.image_url} alt={product.name} loading="lazy" className="h-full w-full object-cover" />
        {product.badge && (
          <span className="absolute top-2 left-2 rounded-full bg-[#FFC85A] px-2 py-[3px] text-[9px] font-extrabold tracking-wide text-[#5A3B06] uppercase">
            {product.badge}
          </span>
        )}
        {!product.in_stock && (
          <span className="absolute inset-0 flex items-center justify-center bg-white/70 text-[11px] font-extrabold text-[#8A5A4A]">Out of stock</span>
        )}
      </div>
      <div className="flex flex-1 flex-col px-1">
        <div className="flex items-center gap-1 text-[9.5px] font-bold tracking-wide text-[var(--brand)] uppercase">
          <Star size={10} fill="#F5B544" strokeWidth={0} /> {product.rating} <span className="text-[#A9BAB4]">· {product.brand}</span>
        </div>
        <h3 className="mt-1 line-clamp-2 min-h-[34px] text-[12.5px] leading-[17px] font-bold text-[#173B34] sm:text-[13.5px] sm:leading-[18px]">{product.name}</h3>
        <p className="mt-0.5 text-[10.5px] text-[#8AA19A]">{product.unit}</p>
        <div className="mt-auto flex items-end justify-between pt-2.5">
          <div>
            <div className="text-[15px] font-extrabold text-[#123A32]">{rupee(product.price)}</div>
            <div className="text-[10px] font-medium text-[#A9BAB4] line-through">{rupee(product.mrp)}</div>
          </div>
          {quantity > 0 ? (
            <QtyStepper compact value={quantity} onChange={onQty} disabled={disabled} />
          ) : (
            <button
              type="button"
              disabled={disabled || !product.in_stock}
              onClick={onAdd}
              aria-label={`Add ${product.name} to bucket`}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--brand)] text-white shadow-md shadow-[var(--brand)]/25 transition active:scale-90 disabled:bg-[#B9C9C3]">
              <Plus size={17} strokeWidth={2.8} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

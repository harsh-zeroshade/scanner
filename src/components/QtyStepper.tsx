import { Minus, Plus } from 'lucide-react';

export default function QtyStepper({ value, onChange, compact = false, disabled = false }: {
  value: number; onChange: (v: number) => void; compact?: boolean; disabled?: boolean;
}) {
  return (
    <div className={`flex items-center justify-between rounded-full bg-[var(--brand)] font-extrabold text-white ${compact ? 'h-8 w-[86px] px-1' : 'h-9 w-[104px] px-1.5'}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange(value - 1)}
        aria-label="Decrease quantity"
        className="flex h-6 w-6 items-center justify-center rounded-full transition active:scale-90 disabled:opacity-40">
        <Minus size={compact ? 13 : 15} strokeWidth={3} />
      </button>
      <span className="text-[13px] tabular-nums">{value}</span>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange(value + 1)}
        aria-label="Increase quantity"
        className="flex h-6 w-6 items-center justify-center rounded-full transition active:scale-90 disabled:opacity-40">
        <Plus size={compact ? 13 : 15} strokeWidth={3} />
      </button>
    </div>
  );
}

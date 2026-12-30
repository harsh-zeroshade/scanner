import { ClipboardList, LayoutGrid, ShoppingBag } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useShop } from '../contexts/ShopContext';

export default function BottomNav() {
  const { cart, path } = useShop();
  const count = cart.reduce((s, i) => s + i.quantity, 0);

  const tabs = [
    { to: path('/'), end: true, label: 'Catalog', Icon: LayoutGrid },
    { to: path('/bucket'), end: false, label: 'Bucket', Icon: ShoppingBag },
    { to: path('/orders'), end: false, label: 'Orders', Icon: ClipboardList },
  ];

  return (
    <nav className="relative z-20 shrink-0 border-t border-[var(--brand-light)] bg-white px-4 pt-2 pb-3">
      <div className="flex items-center justify-around">
        {tabs.map(({ to, end, label, Icon }) => (
          <NavLink key={label} to={to} end={end} className={({ isActive }) =>
            `relative flex min-w-[84px] flex-col items-center gap-1 rounded-2xl px-3 py-2 transition-all ${isActive ? 'bg-[var(--brand-light)] text-[var(--brand-dark)]' : 'text-[#8AA19A] hover:text-[#3C5A52]'}`}>
            {({ isActive }) => (
              <>
                <span className="relative">
                  <Icon size={21} strokeWidth={isActive ? 2.4 : 1.9} />
                  {label === 'Bucket' && count > 0 && (
                    <span className="absolute -top-2 -right-3 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#D9633A] px-1 text-[10px] font-extrabold text-white">
                      {count > 9 ? '9+' : count}
                    </span>
                  )}
                </span>
                <span className="text-[10.5px] font-bold tracking-wide">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
      <div className="mx-auto mt-2 h-[4px] w-28 rounded-full bg-[var(--brand-light)]" />
    </nav>
  );
}

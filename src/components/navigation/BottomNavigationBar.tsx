import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LayoutGrid, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/utils';
import { isNavActive, visibleNavItems } from './navItems';
import { MobileMoreSheet } from './MobileMoreSheet';

export function BottomNavigationBar() {
  const location = useLocation();
  const { user } = useAuth();
  // The sheet remembers the route it was opened on: any navigation (a link
  // in the sheet, the back button) changes the route and so closes it.
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const moreOpen = openedOn === location.pathname;

  const items = visibleNavItems(user);
  const barItems = items.filter((item) => item.mobile === 'bar');
  const moreItems = items.filter((item) => item.mobile === 'more');
  const inMoreSection = moreItems.some((item) => isNavActive(location.pathname, item.href));

  return (
    <>
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/90 backdrop-blur-xl border-t border-gray-200 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_-5px_rgba(0,0,0,0.1)]">
        <nav aria-label="Navegación principal" className="flex justify-around items-center h-[72px] px-1">
          {barItems.map((item) => (
            <Link
              key={item.href}
              to={item.href}
              aria-current={isNavActive(location.pathname, item.href) ? 'page' : undefined}
              className="relative flex flex-col items-center justify-center w-full h-full touchscreen-target focus:outline-none cursor-pointer"
            >
              <BarItemBody icon={item.icon} label={item.name} active={isNavActive(location.pathname, item.href)} />
            </Link>
          ))}
          <button
            type="button"
            onClick={() => setOpenedOn(location.pathname)}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            className="relative flex flex-col items-center justify-center w-full h-full touchscreen-target focus:outline-none cursor-pointer"
          >
            {/* Lit while one of its sections is open, so you can tell where you are. */}
            <BarItemBody icon={LayoutGrid} label="Más" active={inMoreSection || moreOpen} />
          </button>
        </nav>
      </div>

      <MobileMoreSheet open={moreOpen} onClose={() => setOpenedOn(null)} items={moreItems} pathname={location.pathname} />
    </>
  );
}

function BarItemBody({ icon: Icon, label, active }: { icon: LucideIcon; label: string; active: boolean }) {
  return (
    <>
      {active && (
        <motion.div
          layoutId="bottom-nav-active"
          className="absolute top-0 h-1 w-10 bg-blue-600 rounded-b-lg shadow-[0_2px_12px_rgba(37,99,235,0.4)]"
          transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        />
      )}
      <div
        className={cn(
          'flex flex-col items-center justify-center gap-1.5 transition-all duration-300',
          active ? 'text-blue-600 translate-y-1' : 'text-slate-500 hover:text-slate-700',
        )}
      >
        <Icon
          className={cn('h-6 w-6 transition-transform duration-300', active ? 'scale-110' : 'scale-100')}
          strokeWidth={active ? 2.5 : 2}
          aria-hidden="true"
        />
        <span className={cn('text-[10px] font-semibold tracking-wide transition-opacity duration-300', active ? 'opacity-100' : 'opacity-90')}>
          {label}
        </span>
      </div>
    </>
  );
}

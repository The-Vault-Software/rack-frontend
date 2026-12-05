import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { Link } from 'react-router-dom';
import { LogOut, X } from 'lucide-react';
import { motion, type PanInfo } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/utils';
import { isNavActive, type NavItem } from './navItems';

interface Props {
  open: boolean;
  onClose: () => void;
  items: NavItem[];
  pathname: string;
}

/** How far the sheet must be dragged down before letting go closes it. */
const DRAG_CLOSE_PX = 90;

/**
 * Bottom sheet behind the phone bar's "Más" button: every section that
 * does not fit in the bar, plus the account and logout, which on a phone
 * had no place at all (logout lived only in the desktop sidebar).
 */
export function MobileMoreSheet({ open, onClose, items, pathname }: Props) {
  const { user, logout } = useAuth();
  const displayName = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'Usuario';

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > DRAG_CLOSE_PX || info.velocity.y > 600) onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} className="relative z-[60] md:hidden">
      <DialogBackdrop
        transition
        className="fixed inset-0 bg-black/30 transition-opacity duration-200 data-closed:opacity-0"
      />
      <div className="fixed inset-x-0 bottom-0 flex justify-center">
        <DialogPanel
          transition
          className="w-full transition duration-250 ease-out data-closed:translate-y-full"
        >
          <motion.div
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={onDragEnd}
            className="rounded-t-3xl bg-white px-4 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-[0_-8px_30px_rgba(0,0,0,0.12)]"
          >
            {/* Grab handle: drag it (or the sheet) down to close. */}
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-gray-300" aria-hidden="true" />

            <div className="mb-3 flex items-center justify-between">
              <DialogTitle className="text-lg font-bold text-gray-900">Más opciones</DialogTitle>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar"
                className="flex h-11 w-11 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <nav aria-label="Más secciones" className={cn('grid gap-2', items.length === 4 ? 'grid-cols-2' : 'grid-cols-3')}>
              {items.map((item) => {
                const active = isNavActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    to={item.href}
                    onClick={onClose}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border px-1 py-3 text-center text-xs font-semibold transition-colors',
                      active
                        ? 'border-blue-200 bg-blue-50 text-blue-700'
                        : 'border-gray-100 bg-gray-50 text-gray-700 active:bg-gray-100',
                    )}
                  >
                    <item.icon className={cn('h-6 w-6', active ? 'text-blue-600' : item.color)} aria-hidden="true" />
                    {item.name}
                  </Link>
                );
              })}
            </nav>

            <div className="mt-4 flex items-center gap-3 rounded-2xl border border-gray-100 bg-gray-50 p-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-200 font-bold text-gray-600" aria-hidden="true">
                {user?.first_name?.[0]?.toUpperCase() || 'U'}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-gray-900">{displayName}</p>
                <p className="truncate text-xs text-gray-600">{user?.email}</p>
              </div>
              <button
                type="button"
                onClick={() => { onClose(); logout(); }}
                className="flex min-h-11 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 text-sm font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Cerrar sesión
              </button>
            </div>
          </motion.div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}

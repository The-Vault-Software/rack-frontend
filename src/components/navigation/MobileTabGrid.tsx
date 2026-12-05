import type { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface MobileTab<K extends string> {
  key: K;
  label: string;
  icon: LucideIcon;
}

interface Props<K extends string> {
  tabs: MobileTab<K>[];
  active: K;
  onChange: (key: K) => void;
  label: string;
}

const COLS: Record<number, string> = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4', 5: 'grid-cols-5' };

/**
 * Section tabs for a phone: the tabs share the screen width (icon over
 * label) instead of a row that scrolls sideways. Same look as the tabs of
 * Cuentas and Configuración.
 */
export function MobileTabGrid<K extends string>({ tabs, active, onChange, label }: Props<K>) {
  return (
    <nav aria-label={label} className={cn('grid gap-1 rounded-2xl bg-gray-100 p-1', COLS[tabs.length] ?? 'grid-cols-3')}>
      {tabs.map(({ key, label: text, icon: Icon }) => {
        const isActive = key === active;
        return (
          <button
            key={key}
            type="button"
            onClick={() => onChange(key)}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'flex min-h-14 cursor-pointer flex-col items-center justify-start gap-1 rounded-xl px-1 pt-2 pb-1.5 font-medium',
              isActive ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600 hover:bg-white/60',
            )}
          >
            <Icon className={cn('h-5 w-5', isActive ? 'text-blue-500' : 'text-gray-400')} aria-hidden="true" />
            <span className="text-center text-[11px] leading-tight">{text}</span>
          </button>
        );
      })}
    </nav>
  );
}

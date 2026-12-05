import {
  BarChart3, ClipboardList, LayoutDashboard, Package, Settings, ShieldCheck, ShoppingCart, Users, Wallet,
  type LucideIcon,
} from 'lucide-react';

/**
 * Where a section lives on a phone: in the bottom bar itself, or behind its
 * "Más" button. Every section has one of the two, so a section added here
 * is reachable on every screen size; before this list existed the phone
 * bar was a separate hand-written copy and silently lacked Inicio, Ajustes
 * and Analíticas.
 */
export type MobilePlacement = 'bar' | 'more';

export interface NavItem {
  name: string;
  href: string;
  icon: LucideIcon;
  /** Icon colour in the desktop sidebar when the section is active. */
  color: string;
  mobile: MobilePlacement;
  /** Cross-tenant admin pages: shown only to superusers. */
  superuserOnly?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { name: 'Inicio', href: '/dashboard', icon: LayoutDashboard, color: 'text-blue-500', mobile: 'more' },
  { name: 'Ventas', href: '/sales', icon: ShoppingCart, color: 'text-emerald-500', mobile: 'bar' },
  { name: 'Cuentas', href: '/accounts', icon: Wallet, color: 'text-indigo-500', mobile: 'bar' },
  { name: 'Inventario', href: '/inventory', icon: Package, color: 'text-orange-500', mobile: 'bar' },
  { name: 'Ajustes', href: '/adjustments', icon: ClipboardList, color: 'text-amber-500', mobile: 'more' },
  { name: 'Contactos', href: '/contacts', icon: Users, color: 'text-purple-500', mobile: 'bar' },
  { name: 'Analíticas', href: '/analytics', icon: BarChart3, color: 'text-blue-500', mobile: 'more' },
  { name: 'Configuración', href: '/settings', icon: Settings, color: 'text-gray-500', mobile: 'more' },
  { name: 'Licencias', href: '/admin/licenses', icon: ShieldCheck, color: 'text-rose-500', mobile: 'more', superuserOnly: true },
];

export function visibleNavItems(user: { is_superuser?: boolean } | undefined): NavItem[] {
  return NAV_ITEMS.filter((item) => !item.superuserOnly || user?.is_superuser);
}

/** "/adjustments/new" belongs to Ajustes; "/salesman" would not belong to Ventas. */
export function isNavActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

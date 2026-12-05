import { useState } from 'react';
import { Store, UserCircle, Building2, Users } from 'lucide-react';
import BranchSettingsPage from './BranchSettingsPage';
import UserProfileForm from './UserProfileForm';
import CompanySettingsForm from './CompanySettingsForm';
import UsersSettings from './UsersSettings';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/utils';

type Tab = 'branches' | 'profile' | 'company' | 'users';

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<Tab>('branches');
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const tabs: { key: Tab; label: string; icon: typeof Store }[] = [
    { key: 'branches', label: 'Sucursales', icon: Store },
    { key: 'company', label: 'Empresa', icon: Building2 },
    ...(isOwner ? [{ key: 'users' as const, label: 'Usuarios', icon: Users }] : []),
    { key: 'profile', label: 'Perfil de Usuario', icon: UserCircle },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Configuración</h1>
        <p className="text-sm text-gray-500">Administra las preferencias de tu cuenta y negocio</p>
      </div>

      {/* Tabs: a row with an underline on desktop; on the phone a grid that
          splits the width (icon over label), so nothing scrolls sideways. */}
      <div className="md:border-b md:border-gray-200">
        <nav
          className={cn(
            'grid gap-1 rounded-2xl bg-gray-100 p-1 md:-mb-px md:flex md:gap-0 md:space-x-8 md:rounded-none md:bg-transparent md:p-0',
            tabs.length === 4 ? 'grid-cols-4' : 'grid-cols-3',
          )}
          aria-label="Tabs"
        >
          {tabs.map(({ key, label, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group flex min-h-14 cursor-pointer flex-col items-center justify-start gap-1 rounded-xl px-1 pt-2 pb-1.5 font-medium',
                  'md:min-h-0 md:flex-row md:items-center md:gap-0 md:rounded-none md:border-b-2 md:px-1 md:py-4 md:text-sm',
                  active
                    ? 'bg-white text-blue-700 shadow-sm md:border-blue-500 md:bg-transparent md:text-blue-600 md:shadow-none'
                    : 'text-gray-600 hover:bg-white/60 md:border-transparent md:text-gray-500 md:hover:border-gray-300 md:hover:bg-transparent md:hover:text-gray-700',
                )}
              >
                <Icon
                  aria-hidden="true"
                  className={cn(
                    'h-5 w-5 md:-ml-0.5 md:mr-2',
                    active ? 'text-blue-500' : 'text-gray-400 group-hover:text-gray-500',
                  )}
                />
                <span className="text-center text-[11px] leading-tight md:text-sm">{label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Content */}
      <div className="mt-6">
        {activeTab === 'branches' && <BranchSettingsPage hideHeader />}
        {activeTab === 'company' && <CompanySettingsForm />}
        {activeTab === 'profile' && <UserProfileForm />}
        {activeTab === 'users' && isOwner && <UsersSettings />}
      </div>
    </div>
  );
}

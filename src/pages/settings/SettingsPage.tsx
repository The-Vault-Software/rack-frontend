import { useState } from 'react';
import { Store, UserCircle, Building2, Users } from 'lucide-react';
import BranchSettingsPage from './BranchSettingsPage';
import UserProfileForm from './UserProfileForm';
import CompanySettingsForm from './CompanySettingsForm';
import UsersSettings from './UsersSettings';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/utils';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { MobileTabGrid, type MobileTab } from '../../components/navigation/MobileTabGrid';

type Tab = 'branches' | 'profile' | 'company' | 'users';

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<Tab>('branches');
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const isMobile = useMediaQuery('(max-width: 768px)');
  const tabs: MobileTab<Tab>[] = [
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
      {isMobile ? (
        <MobileTabGrid tabs={tabs} active={activeTab} onChange={setActiveTab} label="Secciones de configuración" />
      ) : (
        <div className="border-b border-gray-200">
          <nav className="-mb-px flex space-x-8" aria-label="Secciones de configuración">
            {tabs.map(({ key, label, icon: Icon }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'group inline-flex cursor-pointer items-center border-b-2 px-1 py-4 text-sm font-medium',
                    active ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700',
                  )}
                >
                  <Icon aria-hidden="true" className={cn('-ml-0.5 mr-2 h-5 w-5', active ? 'text-blue-500' : 'text-gray-400 group-hover:text-gray-500')} />
                  {label}
                </button>
              );
            })}
          </nav>
        </div>
      )}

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

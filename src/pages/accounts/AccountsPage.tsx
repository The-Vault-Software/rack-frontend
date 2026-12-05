import { useState } from 'react';
import { ArrowUpCircle, ArrowDownCircle, History, PlusCircle, List } from 'lucide-react';
import CashFlow from './components/CashFlow';
import AccountsReceivable from './components/AccountsReceivable';
import AccountsPayable from './components/AccountsPayable';
import AccountBuilder from './components/AccountBuilder';
import AccountHistory from './components/AccountHistory';
import MobileAccountBuilder from './components/MobileAccountBuilder';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { cn } from '../../lib/utils';
import { MobileTabGrid, type MobileTab } from '../../components/navigation/MobileTabGrid';

type Tab = 'new-account' | 'history' | 'cashflow' | 'receivable' | 'payable';

const TABS: MobileTab<Tab>[] = [
  { key: 'new-account', label: 'Nueva Compra', icon: PlusCircle },
  { key: 'history', label: 'Historial', icon: List },
  { key: 'cashflow', label: 'Flujo de Caja', icon: History },
  { key: 'receivable', label: 'Por Cobrar', icon: ArrowDownCircle },
  { key: 'payable', label: 'Por Pagar', icon: ArrowUpCircle },
];

export default function AccountsPage() {
  const [activeTab, setActiveTab] = useState<Tab>('new-account');
  const isMobile = useMediaQuery('(max-width: 768px)');

  return (
    <div className={cn("space-y-6", isMobile && "space-y-4 px-2")}>
      <div className="flex justify-between items-center">
        {!isMobile && <h1 className="text-2xl font-bold text-gray-900">Módulo de Cuentas</h1>}
      </div>

      {/* Tabs: on the phone the five share the width (icon over label). */}
      {isMobile ? (
        <div className="sticky top-0 z-10 -mx-2 bg-gray-50/80 px-2 py-1 backdrop-blur-md">
          <MobileTabGrid tabs={TABS} active={activeTab} onChange={setActiveTab} label="Secciones de cuentas" />
        </div>
      ) : (
        <div className="border-b border-gray-200">
          <nav className="-mb-px flex space-x-8" aria-label="Secciones de cuentas">
            {TABS.map(({ key, label, icon: Icon }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'group inline-flex cursor-pointer items-center border-b-2 px-1 py-4 text-sm font-medium transition-colors duration-200',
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
      <div className={cn(
        "bg-white shadow overflow-visible sm:rounded-lg min-h-[400px]",
        isMobile && "bg-transparent shadow-none rounded-none"
      )}>
        {activeTab === 'new-account' && (isMobile ? <MobileAccountBuilder /> : <AccountBuilder />)}
        {activeTab === 'history' && <AccountHistory />}
        {activeTab === 'cashflow' && <CashFlow />}
        {activeTab === 'receivable' && <AccountsReceivable />}
        {activeTab === 'payable' && <AccountsPayable />}
      </div>
    </div>
  );
}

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

export default function AccountsPage() {
  const [activeTab, setActiveTab] = useState<'cashflow' | 'receivable' | 'payable' | 'new-account' | 'history'>('new-account');
  const isMobile = useMediaQuery('(max-width: 768px)');

  return (
    <div className={cn("space-y-6", isMobile && "space-y-4 px-2")}>
      <div className="flex justify-between items-center">
        {!isMobile && <h1 className="text-2xl font-bold text-gray-900">Módulo de Cuentas</h1>}
      </div>

      {/* Tabs */}
      <div className={cn(
        "border-b border-gray-200",
        // Phone: the five tabs share the width as a grid (icon over label),
        // so they all fit without a sideways scroll.
        isMobile && "sticky top-0 bg-gray-50/80 backdrop-blur-md z-10 -mx-2 px-2 py-1 border-none"
      )}>
        <nav className={cn(
          isMobile ? "grid grid-cols-5 gap-1 rounded-2xl bg-gray-100 p-1" : "-mb-px flex space-x-8"
        )} aria-label="Tabs">
          <TabButton 
            active={activeTab === 'new-account'} 
            onClick={() => setActiveTab('new-account')}
            icon={<PlusCircle className={cn(activeTab === 'new-account' ? 'text-blue-500' : 'text-gray-400 group-hover:text-gray-500', isMobile ? "h-5 w-5" : "-ml-0.5 mr-2 h-5 w-5")} />}
            label="Nueva Compra"
            isMobile={isMobile}
          />
          <TabButton 
            active={activeTab === 'history'} 
            onClick={() => setActiveTab('history')}
            icon={<List className={cn(activeTab === 'history' ? 'text-blue-500' : 'text-gray-400 group-hover:text-gray-500', isMobile ? "h-5 w-5" : "-ml-0.5 mr-2 h-5 w-5")} />}
            label="Historial"
            isMobile={isMobile}
          />
          <TabButton 
            active={activeTab === 'cashflow'} 
            onClick={() => setActiveTab('cashflow')}
            icon={<History className={cn(activeTab === 'cashflow' ? 'text-blue-500' : 'text-gray-400 group-hover:text-gray-500', isMobile ? "h-5 w-5" : "-ml-0.5 mr-2 h-5 w-5")} />}
            label="Flujo de Caja"
            isMobile={isMobile}
          />
          <TabButton 
            active={activeTab === 'receivable'} 
            onClick={() => setActiveTab('receivable')}
            icon={<ArrowDownCircle className={cn(activeTab === 'receivable' ? 'text-blue-500' : 'text-gray-400 group-hover:text-gray-500', isMobile ? "h-5 w-5" : "-ml-0.5 mr-2 h-5 w-5")} />}
            label="Por Cobrar"
            isMobile={isMobile}
          />
          <TabButton 
            active={activeTab === 'payable'} 
            onClick={() => setActiveTab('payable')}
            icon={<ArrowUpCircle className={cn(activeTab === 'payable' ? 'text-blue-500' : 'text-gray-400 group-hover:text-gray-500', isMobile ? "h-5 w-5" : "-ml-0.5 mr-2 h-5 w-5")} />}
            label="Por Pagar"
            isMobile={isMobile}
          />
        </nav>
      </div>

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

function TabButton({ active, onClick, icon, label, isMobile }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string, isMobile: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        "group cursor-pointer font-medium transition-colors duration-200",
        isMobile
          ? cn(
              "flex min-h-14 flex-col items-center justify-start gap-1 rounded-xl px-1 pt-2 pb-1.5",
              active ? "bg-white text-blue-700 shadow-sm" : "text-gray-600 hover:bg-white/60"
            )
          : cn(
              "inline-flex items-center py-4 px-1 border-b-2",
              active ? "border-blue-500 text-blue-600" : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
            )
      )}
    >
      {icon}
      <span className={isMobile ? "text-center text-[11px] leading-tight" : "text-sm"}>{label}</span>
    </button>
  );
}

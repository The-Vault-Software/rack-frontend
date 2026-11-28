import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowLeftRight, ClipboardList, Store } from 'lucide-react';
import { useBranch } from '../../context/BranchContext';
import { cn } from '../../lib/utils';
import StockCount from './components/StockCount';
import AdjustmentForm from './components/AdjustmentForm';

type Mode = 'count' | 'movement';

const MODES: { key: Mode; label: string; hint: string; icon: typeof ClipboardList }[] = [
  { key: 'count', label: 'Conteo físico', hint: 'Compara lo que hay en tienda con el sistema', icon: ClipboardList },
  { key: 'movement', label: 'Entradas y salidas', hint: 'Mermas, daños, muestras y traslados', icon: ArrowLeftRight },
];

/**
 * Full page for inventory adjustments (it used to be a modal). The physical
 * count is the default: it is the everyday job of matching the shelf to the
 * system, product by product.
 */
export default function NewAdjustmentPage() {
  const { selectedBranch } = useBranch();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>('count');

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-2 pb-4 sm:px-0">
      <div>
        <Link to="/adjustments" className="min-h-11 inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-gray-900">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Ajustes de inventario
        </Link>
        <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">Nuevo ajuste</h1>
        {selectedBranch && (
          <p className="mt-1 flex items-center gap-1.5 text-gray-600">
            <Store className="h-4 w-4" aria-hidden="true" /> <span className="sr-only">Sucursal:</span> {selectedBranch.name}
          </p>
        )}
      </div>

      <div role="tablist" aria-label="Tipo de ajuste" className="grid grid-cols-2 gap-2 rounded-2xl bg-gray-100 p-1">
        {MODES.map(({ key, label, hint, icon: Icon }) => (
          <button
            key={key}
            role="tab"
            type="button"
            id={`tab-${key}`}
            aria-selected={mode === key}
            aria-controls={`panel-${key}`}
            onClick={() => setMode(key)}
            className={cn(
              'min-h-14 rounded-xl px-3 py-2 text-left transition-colors cursor-pointer',
              mode === key ? 'bg-white shadow-sm' : 'text-gray-600 hover:bg-white/60',
            )}
          >
            <span className={cn('flex items-center gap-2 font-semibold', mode === key ? 'text-blue-700' : 'text-gray-800')}>
              <Icon className="h-5 w-5 shrink-0" aria-hidden="true" /> {label}
            </span>
            <span className="mt-0.5 hidden text-sm text-gray-600 sm:block">{hint}</span>
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${mode}`} aria-labelledby={`tab-${mode}`}>
        {!selectedBranch ? (
          <p className="rounded-2xl border border-gray-200 bg-white p-8 text-center text-gray-600">Selecciona una sucursal para continuar.</p>
        ) : mode === 'count' ? (
          // Keyed by branch: switching branch starts that branch's own count.
          <StockCount key={selectedBranch.id} branchId={selectedBranch.id} branchName={selectedBranch.name} />
        ) : (
          <div className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-6">
            <AdjustmentForm onSuccess={() => navigate('/adjustments')} />
          </div>
        )}
      </div>
    </div>
  );
}

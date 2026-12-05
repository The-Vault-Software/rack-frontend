import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AlertTriangle, ArrowLeft, Check, CheckCircle2, ClipboardCheck, Loader2, Minus, Plus, RotateCcw, Search,
} from 'lucide-react';
import {
  v1AdjustmentsCreateMutation,
  v1CategoryListOptions,
  v1MeasurementListOptions,
  v1ProductBranchStockListOptions,
  v1ProductListOptions,
} from '../../../client/@tanstack/react-query.gen';
import type { Category, MeasurementUnit, ProductMaster, ProductStockSale } from '../../../client/types.gen';
import { useIncrementalList } from '../../../hooks/useIncrementalList';
import { cn } from '../../../lib/utils';
import {
  buildCountPayload, clearDraft, countStatus, differingRows, formatMoney, formatQty, loadDraft, parseCount,
  saveDraft, summarize, type CountDraft, type CountRow, type CountStatus,
} from '../lib/stockCount';

type Filter = 'all' | 'pending' | 'diff' | 'match';
type Step = 'count' | 'review' | 'done';

const REASONS = [
  'Conteo físico de inventario',
  'Conteo de cierre de mes',
  'Corrección por error de registro',
  'Mercancía dañada o vencida encontrada',
];

const STATUS_STYLE: Record<CountStatus, string> = {
  pending: 'border-l-transparent',
  match: 'border-l-emerald-500',
  short: 'border-l-rose-500',
  over: 'border-l-sky-500',
};

interface StockCountProps {
  branchId: string;
  branchName: string;
}

export default function StockCount({ branchId, branchName }: StockCountProps) {
  const queryClient = useQueryClient();
  const [{ draft: initialDraft, savedAt }] = useState(() => loadDraft(branchId));
  const [draft, setDraft] = useState<CountDraft>(initialDraft);
  const [restored, setRestored] = useState(Object.keys(initialDraft).length > 0);
  // System quantity at the moment each product was counted, to warn when a
  // sale or purchase moved it before the adjustment is saved.
  const [baseline, setBaseline] = useState<Record<string, number>>({});
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [step, setStep] = useState<Step>('count');
  const [reason, setReason] = useState(REASONS[0]);
  const [notes, setNotes] = useState('');
  const [result, setResult] = useState<{ seq: number | null; products: number } | null>(null);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const { data: products = [], isLoading: loadingProducts } = useQuery(v1ProductListOptions());
  const { data: categories = [] } = useQuery(v1CategoryListOptions());
  const { data: units = [] } = useQuery(v1MeasurementListOptions());
  const stockQuery = useQuery({
    // @ts-expect-error - the schema does not declare branch_id, the endpoint reads it
    ...v1ProductBranchStockListOptions({ query: { branch_id: branchId } }),
    enabled: !!branchId,
  });

  // Rows come from the branch stock list, which only holds active products:
  // counting a deleted product would make the whole adjustment fail.
  const rows = useMemo<CountRow[]>(() => {
    const byId = new Map((products as ProductMaster[]).map((p) => [p.id, p]));
    const catName = new Map((categories as Category[]).map((c) => [c.id, c.name]));
    const unitName = new Map((units as MeasurementUnit[]).map((u) => [u.id, u.name]));
    return ((stockQuery.data ?? []) as ProductStockSale[])
      .map((s) => {
        const p = byId.get(s.product_id);
        if (!p) return null;
        return {
          productId: p.id,
          name: p.name,
          sku: p.sku ?? null,
          category: p.category ? catName.get(p.category) ?? null : null,
          unit: p.measurement_unit ? unitName.get(p.measurement_unit) ?? null : null,
          cost: parseFloat(p.cost_price_usd) || 0,
          system: parseFloat(s.stock) || 0,
        };
      })
      .filter((r): r is CountRow => r !== null)
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [products, categories, units, stockQuery.data]);

  useEffect(() => { saveDraft(branchId, draft); }, [branchId, draft]);

  const summary = useMemo(() => summarize(rows, draft), [rows, draft]);
  const counts = useMemo(() => {
    const c = { all: rows.length, pending: 0, diff: 0, match: 0 };
    for (const r of rows) {
      const s = countStatus(r.system, parseCount(draft[r.productId]));
      if (s === 'pending') c.pending += 1; else if (s === 'match') c.match += 1; else c.diff += 1;
    }
    return c;
  }, [rows, draft]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (term && !`${r.name} ${r.sku ?? ''} ${r.category ?? ''}`.toLowerCase().includes(term)) return false;
      const s = countStatus(r.system, parseCount(draft[r.productId]));
      if (filter === 'pending') return s === 'pending';
      if (filter === 'diff') return s === 'short' || s === 'over';
      if (filter === 'match') return s === 'match';
      return true;
    });
  }, [rows, draft, search, filter]);

  const { visibleItems, hasMore, sentinelRef } = useIncrementalList(filtered, 40, `${search}|${filter}`);

  const setCount = (row: CountRow, value: string) => {
    setDraft((d) => ({ ...d, [row.productId]: value }));
    setBaseline((b) => (row.productId in b ? b : { ...b, [row.productId]: row.system }));
  };
  const step1 = (row: CountRow, delta: number) => {
    const current = parseCount(draft[row.productId]) ?? row.system;
    setCount(row, formatQty(Math.max(0, current + delta)).replace(/\./g, ''));
  };
  const focusNext = (productId: string) => {
    const idx = visibleItems.findIndex((r) => r.productId === productId);
    const next = visibleItems[idx + 1];
    if (next) inputRefs.current[next.productId]?.focus();
  };
  const discard = () => {
    setDraft({});
    setBaseline({});
    clearDraft(branchId);
    setRestored(false);
  };

  const diffs = differingRows(rows, draft);
  const mutation = useMutation({
    ...v1AdjustmentsCreateMutation(),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: [{ _id: 'v1AdjustmentsList' }] });
      queryClient.invalidateQueries({ queryKey: [{ _id: 'v1ProductBranchStockList' }] });
      setResult({ seq: (data as { seq_number?: number }).seq_number ?? null, products: diffs.length });
      clearDraft(branchId);
      setDraft({});
      setBaseline({});
      setStep('done');
    },
    onError: (error) => {
      const detail = (error as { details?: string; detail?: string })?.details ?? (error as { detail?: string })?.detail;
      toast.error(typeof detail === 'string' ? detail : 'No se pudo guardar el ajuste. Revisa la conexión e inténtalo de nuevo.');
    },
  });

  const goToReview = async () => {
    await stockQuery.refetch();
    setStep('review');
  };

  if (step === 'done' && result) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-white p-8 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" aria-hidden="true" />
        <h2 className="mt-3 text-xl font-bold text-gray-900">Ajuste guardado</h2>
        <p className="mt-1 text-gray-600">
          {result.seq ? `Ajuste #${result.seq}: ` : ''}se corrigió el stock de {result.products} producto{result.products === 1 ? '' : 's'} en {branchName}.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to="/adjustments" className="min-h-11 inline-flex items-center rounded-xl border border-gray-300 px-5 font-semibold text-gray-700 hover:bg-gray-50">
            Ver historial
          </Link>
          <button type="button" onClick={() => { setResult(null); setStep('count'); setFilter('all'); }} className="min-h-11 rounded-xl bg-blue-600 px-5 font-semibold text-white hover:bg-blue-700 cursor-pointer">
            Hacer otro conteo
          </button>
        </div>
      </div>
    );
  }

  if (step === 'review') {
    const current = new Map(rows.map((r) => [r.productId, r]));
    return (
      <div className="space-y-5">
        <button type="button" onClick={() => setStep('count')} className="min-h-11 inline-flex items-center gap-2 font-semibold text-blue-700 hover:text-blue-800 cursor-pointer">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Volver al conteo
        </button>
        <div>
          <h2 className="text-xl font-bold text-gray-900">Revisa antes de guardar</h2>
          <p className="text-gray-600">
            {diffs.length === 1 ? 'Se ajustará el stock de este producto' : `Se ajustará el stock de estos ${diffs.length} productos`} al valor contado. Los que cuadran no se modifican.
          </p>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-600">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Producto</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold">Sistema</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold">Contado</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">Diferencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {diffs.map(({ row, counted }) => {
                const live = current.get(row.productId) ?? row;
                const before = baseline[row.productId];
                const moved = before !== undefined && Math.abs(before - live.system) > 1e-9;
                const diff = counted - live.system;
                return (
                  <tr key={row.productId}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-gray-900">{row.name}</div>
                      {moved && (
                        <div className="mt-1 flex items-start gap-1 text-xs text-amber-700">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          El sistema cambió de {formatQty(before)} a {formatQty(live.system)} mientras contabas. Se guardará lo contado.
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap text-gray-600">{formatQty(live.system)}</td>
                    <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap font-semibold text-gray-900">{formatQty(counted)}</td>
                    <td className={cn('px-4 py-3 text-right tabular-nums whitespace-nowrap font-semibold', diff < 0 ? 'text-rose-700' : 'text-sky-700')}>
                      {diff > 0 ? '+' : '−'}{formatQty(Math.abs(diff))}
                      <div className="text-xs font-normal text-gray-500">{formatMoney(diff * row.cost)}</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="grid gap-4 rounded-2xl border border-gray-200 bg-white p-4 sm:grid-cols-2">
          <div>
            <label htmlFor="count-reason" className="mb-1 block text-sm font-semibold text-gray-700">Motivo</label>
            <select id="count-reason" value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3 text-base">
              {REASONS.map((r) => <option key={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="count-notes" className="mb-1 block text-sm font-semibold text-gray-700">Notas <span className="font-normal text-gray-500">(opcional)</span></label>
            <input id="count-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="Ej.: conteo del pasillo 3" className="min-h-11 w-full rounded-xl border border-gray-300 px-3 text-base" />
          </div>
        </div>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-gray-600">
            Impacto en inventario: <strong className={cn('tabular-nums', summary.valueImpact < 0 ? 'text-rose-700' : 'text-gray-900')}>{formatMoney(summary.valueImpact)}</strong> a costo
          </p>
          <button
            type="button"
            disabled={mutation.isPending || diffs.length === 0}
            onClick={() => mutation.mutate({ body: buildCountPayload(branchId, reason, notes, rows, draft) as never })}
            className="min-h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            {mutation.isPending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <ClipboardCheck className="h-5 w-5" aria-hidden="true" />}
            Guardar ajuste de {diffs.length} producto{diffs.length === 1 ? '' : 's'}
          </button>
        </div>
      </div>
    );
  }

  const loading = loadingProducts || stockQuery.isLoading;
  const pct = summary.total ? Math.round((summary.counted / summary.total) * 100) : 0;
  const FILTERS: { key: Filter; label: string }[] = [
    { key: 'all', label: 'Todos' },
    { key: 'pending', label: 'Sin contar' },
    { key: 'diff', label: 'Con diferencia' },
    { key: 'match', label: 'Cuadran' },
  ];

  return (
    <div className="space-y-4">
      {restored && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          <span>Recuperamos tu conteo sin guardar{savedAt ? ` del ${new Date(savedAt).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })}` : ''}.</span>
          <button type="button" onClick={discard} className="min-h-11 inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-900 cursor-pointer">
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> Empezar de cero
          </button>
        </div>
      )}

      <div className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input
            type="search"
            aria-label="Buscar producto"
            placeholder="Buscar por nombre, SKU o categoría"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-h-11 w-full rounded-xl border border-gray-300 pl-10 pr-3 text-base focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" role="group" aria-label="Filtrar productos">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={cn(
                'min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors cursor-pointer',
                filter === f.key ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50',
              )}
            >
              {f.label} <span className={cn('ml-1 tabular-nums', filter === f.key ? 'text-gray-300' : 'text-gray-500')}>{counts[f.key]}</span>
            </button>
          ))}
        </div>
        <div>
          <div className="flex justify-between text-sm text-gray-600">
            <span><strong className="tabular-nums text-gray-900">{summary.counted}</strong> de <span className="tabular-nums">{summary.total}</span> contados</span>
            <span className="tabular-nums">{pct}%</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progreso del conteo">
            <div className="h-full rounded-full bg-blue-600 transition-[width]" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white">
        <div className="hidden grid-cols-[minmax(0,1fr)_7rem_13rem_11rem] gap-4 border-b border-gray-100 px-4 py-3 text-sm font-semibold text-gray-600 md:grid">
          <span>Producto</span>
          <span className="text-right">En sistema</span>
          <span className="text-center">Contado en tienda</span>
          <span className="text-right">Diferencia</span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-gray-500"><Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> Cargando inventario de {branchName}…</div>
        ) : stockQuery.isError ? (
          <div className="py-16 text-center text-gray-600">No se pudo cargar el stock. <button type="button" onClick={() => stockQuery.refetch()} className="font-semibold text-blue-700 underline cursor-pointer">Reintentar</button></div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center text-gray-500">
            {rows.length === 0 ? 'Esta sucursal no tiene productos.' : filter === 'pending' && !search ? '¡Listo! Ya contaste todos los productos.' : 'Ningún producto coincide con la búsqueda o el filtro.'}
          </div>
        ) : (
          <ul className="divide-y divide-gray-100">
            {visibleItems.map((row) => {
              const raw = draft[row.productId] ?? '';
              const counted = parseCount(raw);
              const invalid = raw.trim() !== '' && counted === null;
              const status = countStatus(row.system, counted);
              const diff = counted === null ? 0 : counted - row.system;
              const inputId = `count-${row.productId}`;
              return (
                <li key={row.productId} className={cn('grid grid-cols-2 items-center gap-x-4 gap-y-3 border-l-4 px-4 py-3 md:grid-cols-[minmax(0,1fr)_7rem_13rem_11rem]', STATUS_STYLE[status])}>
                  <div className="order-1 min-w-0">
                    <label htmlFor={inputId} className="font-semibold text-gray-900">{row.name}</label>
                    <div className="text-sm text-gray-500">{[row.sku, row.category].filter(Boolean).join(' · ') || 'Sin categoría'}</div>
                  </div>

                  <div className="order-3 md:order-2 md:text-right">
                    <div className="text-xs text-gray-500 md:hidden">En sistema</div>
                    <span className="text-lg font-semibold tabular-nums text-gray-700">{formatQty(row.system)}</span>
                    <span className="ml-1 text-sm text-gray-500">{row.unit ?? 'u'}</span>
                  </div>

                  <div className="order-4 flex items-center justify-end gap-1 md:order-3 md:justify-center">
                    <button type="button" aria-label={`Restar uno a ${row.name}`} onClick={() => step1(row, -1)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer">
                      <Minus className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <input
                      id={inputId}
                      ref={(el) => { inputRefs.current[row.productId] = el; }}
                      inputMode="decimal"
                      autoComplete="off"
                      enterKeyHint="next"
                      aria-invalid={invalid || undefined}
                      aria-describedby={`${inputId}-diff`}
                      placeholder="—"
                      value={raw}
                      onChange={(e) => setCount(row, e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); focusNext(row.productId); } }}
                      className={cn(
                        'h-11 w-20 rounded-xl border px-2 text-center text-lg font-semibold tabular-nums focus:outline-none focus:ring-2',
                        invalid ? 'border-rose-500 focus:ring-rose-200' : 'border-gray-300 focus:border-blue-500 focus:ring-blue-200',
                      )}
                    />
                    <button type="button" aria-label={`Sumar uno a ${row.name}`} onClick={() => step1(row, 1)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer">
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div id={`${inputId}-diff`} className="order-2 flex items-center justify-end gap-2 text-right md:order-4" aria-live="polite">
                    {status === 'pending' ? (
                      <button type="button" onClick={() => setCount(row, formatQty(row.system).replace(/\./g, ''))} className="min-h-11 inline-flex items-center gap-1 whitespace-nowrap rounded-xl px-3 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer">
                        <Check className="h-4 w-4" aria-hidden="true" /> Igual al sistema
                      </button>
                    ) : invalid ? (
                      <span className="text-sm font-semibold text-rose-700">Número no válido</span>
                    ) : status === 'match' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700"><Check className="h-4 w-4" aria-hidden="true" /> Cuadra</span>
                    ) : (
                      <span className="text-right">
                        <span className={cn('inline-block rounded-full px-3 py-1 text-sm font-semibold tabular-nums', status === 'short' ? 'bg-rose-50 text-rose-700' : 'bg-sky-50 text-sky-700')}>
                          {status === 'short' ? 'Faltan' : 'Sobran'} {formatQty(Math.abs(diff))}
                        </span>
                        <span className="mt-0.5 block text-xs tabular-nums text-gray-500">{formatMoney(diff * row.cost)}</span>
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
            {hasMore && <li ref={sentinelRef} aria-hidden="true" className="h-1" />}
          </ul>
        )}
      </div>

      <div className="sticky bottom-0 z-10 -mx-2 rounded-t-2xl border border-gray-200 bg-white/95 px-4 py-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur sm:mx-0 sm:rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-gray-700" aria-live="polite">
            {summary.differences === 0 ? (
              <span>{summary.counted === 0 ? 'Escribe lo que hay en el estante; la diferencia se calcula sola.' : `${summary.counted} contados, todo cuadra por ahora.`}</span>
            ) : (
              <span>
                <strong className="tabular-nums">{summary.differences}</strong> con diferencia
                {summary.unitsShort > 0 && <> · faltan <strong className="tabular-nums text-rose-700">{formatQty(summary.unitsShort)}</strong></>}
                {summary.unitsOver > 0 && <> · sobran <strong className="tabular-nums text-sky-700">{formatQty(summary.unitsOver)}</strong></>}
                {' · '}<strong className={cn('tabular-nums', summary.valueImpact < 0 ? 'text-rose-700' : 'text-gray-900')}>{formatMoney(summary.valueImpact)}</strong>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={goToReview}
            disabled={summary.differences === 0 || stockQuery.isFetching}
            className="min-h-12 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 font-semibold text-white hover:bg-blue-700 disabled:bg-gray-300 disabled:text-gray-600 cursor-pointer disabled:cursor-not-allowed sm:w-auto"
          >
            {stockQuery.isFetching && step === 'count' ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <ClipboardCheck className="h-5 w-5" aria-hidden="true" />}
            Revisar ajuste{summary.differences > 0 ? ` (${summary.differences})` : ''}
          </button>
        </div>
      </div>
    </div>
  );
}

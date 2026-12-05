import { ArrowDownRight, CheckCircle2, Clock, TrendingUp, XCircle } from 'lucide-react';
import type { ProductAnalysisOut } from '../../../client/types.gen';
import { ACTION_LABELS, profitGain } from '../../../utils/inventoryAnalysisExport';

const money = (value: number) =>
  `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (value: number | null | undefined, digits = 0) =>
  value === null || value === undefined ? '—' : `${value > 0 ? '+' : ''}${value.toFixed(digits)}%`;

/**
 * Phone version of the price-suggestion table: one card per product with
 * the same figures, so nothing has to scroll sideways. What to do (the new
 * price and the extra profit) comes first; the why underneath.
 */
export default function MobilePriceSuggestionList({ suggestions }: { suggestions: ProductAnalysisOut[] }) {
  return (
    <ul className="divide-y divide-gray-100">
      {suggestions.map((p) => {
        const pricing = p.pricing;
        const expected = pricing.expected_volume_change_pct;
        const breakeven = pricing.breakeven_volume_change_pct;
        const clearsBreakeven = expected !== null && breakeven !== null && expected >= breakeven;
        return (
          <li key={p.product_id} className="space-y-3 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-bold text-gray-900">
                  {p.name} <span className="text-[10px] font-black text-gray-400">{p.abc}{p.xyz}</span>
                </p>
                <span className="mt-1 inline-block rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-700">
                  {ACTION_LABELS[pricing.action]}
                </span>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <div className="text-xs text-gray-400 line-through">{money(pricing.current_price)}</div>
                <div className="text-lg font-black text-gray-900">{money(pricing.suggested_price)}</div>
                <div className="inline-flex items-center gap-0.5 text-xs font-bold text-rose-500">
                  <ArrowDownRight className="h-3 w-3" aria-hidden="true" />{pct(pricing.change_pct, 1)}
                </div>
              </div>
            </div>

            <p className="text-xs text-gray-600">{pricing.reason}</p>

            <dl className="grid grid-cols-2 gap-2 text-xs tabular-nums">
              <div className="rounded-xl bg-emerald-50 p-2.5">
                <dt className="text-[10px] font-bold uppercase text-emerald-700">Ganancia extra</dt>
                <dd className="inline-flex items-center gap-1 text-base font-black text-emerald-700">
                  <TrendingUp className="h-4 w-4" aria-hidden="true" />{money(profitGain(p))}
                </dd>
              </div>
              <div className="rounded-xl bg-gray-50 p-2.5">
                <dt className="text-[10px] font-bold uppercase text-gray-500">Margen</dt>
                <dd className="font-bold text-gray-900">
                  {pct(pricing.current_margin_pct, 1).replace('+', '')} → {pct(pricing.new_margin_pct, 1).replace('+', '')}
                </dd>
              </div>
              <div className="rounded-xl bg-gray-50 p-2.5">
                <dt className="text-[10px] font-bold uppercase text-gray-500">Volumen</dt>
                <dd className="font-bold text-gray-900">{pct(expected)} esperado</dd>
                <dd className="text-gray-500">{breakeven === null ? '—' : `${pct(breakeven)} necesario`}</dd>
              </div>
              <div className="rounded-xl bg-gray-50 p-2.5">
                <dt className="text-[10px] font-bold uppercase text-gray-500">Caducidad</dt>
                {p.expiry.days_to_earliest_expiry !== null ? (
                  <>
                    <dd className="inline-flex items-center gap-1 font-bold text-gray-900">
                      <Clock className="h-3 w-3" aria-hidden="true" />{p.expiry.days_to_earliest_expiry} días
                    </dd>
                    <dd className="text-gray-500">
                      {pricing.units_at_risk_current.toFixed(0)} → {pricing.units_at_risk_new.toFixed(0)} uds. en riesgo
                    </dd>
                  </>
                ) : (
                  <dd className="text-gray-400">—</dd>
                )}
              </div>
            </dl>

            {breakeven !== null && (
              <p className={`inline-flex items-center gap-1 text-xs font-bold ${clearsBreakeven ? 'text-emerald-600' : 'text-amber-700'}`}>
                {clearsBreakeven ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : <XCircle className="h-3.5 w-3.5" aria-hidden="true" />}
                {clearsBreakeven ? 'Supera el equilibrio' : 'Se justifica por caducidad'}
                <span className="font-normal text-gray-500">
                  · Elasticidad {p.elasticity.value.toFixed(2)} ({p.elasticity.source === 'data' ? 'datos' : 'conservadora'})
                </span>
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// Pure helpers for the physical stock count. No React here, so every rule
// (parsing, differences, what gets sent) is testable on its own.

export type CountStatus = 'pending' | 'match' | 'short' | 'over';

export interface CountRow {
  productId: string;
  name: string;
  sku: string | null;
  category: string | null;
  unit: string | null;
  cost: number;
  system: number;
}

/** Counted quantities typed by the user, keyed by product id (raw text). */
export type CountDraft = Record<string, string>;

const EPSILON = 1e-9;

/**
 * Read what the user typed. Accepts a comma as decimal separator ("60,5"),
 * as Venezuelan keyboards and habits produce. Returns null for empty or
 * invalid input, and for negatives: a shelf cannot hold minus units.
 */
export function parseCount(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const text = raw.trim().replace(',', '.');
  if (text === '' || !/^\d*\.?\d*$/.test(text) || text === '.') return null;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

export function countStatus(system: number, counted: number | null): CountStatus {
  if (counted === null) return 'pending';
  const diff = counted - system;
  if (Math.abs(diff) < EPSILON) return 'match';
  return diff < 0 ? 'short' : 'over';
}

/** 61 → "61", 2.5 → "2,5", 10.321 → "10,321": no trailing zeros, Spanish comma. */
export function formatQty(value: number): string {
  return value.toLocaleString('es-VE', { maximumFractionDigits: 3 });
}

export function formatMoney(value: number): string {
  return `${value < 0 ? '−' : ''}$${Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export interface CountSummary {
  total: number;
  counted: number;
  matches: number;
  differences: number;
  unitsShort: number;
  unitsOver: number;
  /** Cost value of the net difference: negative means stock was missing. */
  valueImpact: number;
}

export function summarize(rows: CountRow[], draft: CountDraft): CountSummary {
  const s: CountSummary = { total: rows.length, counted: 0, matches: 0, differences: 0, unitsShort: 0, unitsOver: 0, valueImpact: 0 };
  for (const row of rows) {
    const counted = parseCount(draft[row.productId]);
    if (counted === null) continue;
    s.counted += 1;
    const status = countStatus(row.system, counted);
    if (status === 'match') { s.matches += 1; continue; }
    s.differences += 1;
    const diff = counted - row.system;
    if (diff < 0) s.unitsShort += -diff; else s.unitsOver += diff;
    s.valueImpact += diff * row.cost;
  }
  return s;
}

/** Rows whose count differs from the system: the only ones worth adjusting. */
export function differingRows(rows: CountRow[], draft: CountDraft) {
  return rows
    .map((row) => ({ row, counted: parseCount(draft[row.productId]) }))
    .filter((x): x is { row: CountRow; counted: number } => x.counted !== null)
    .filter(({ row, counted }) => countStatus(row.system, counted) !== 'match');
}

/**
 * Body for POST /v1/adjustments/ as a count correction. Only products whose
 * count differs are sent: a matching count changes nothing, and leaving it
 * out keeps the adjustment history readable.
 */
export function buildCountPayload(branchId: string, reason: string, notes: string, rows: CountRow[], draft: CountDraft) {
  return {
    branch: branchId,
    adjustment_type: 'COUNT_CORRECTION' as const,
    reason: reason.trim(),
    notes: notes.trim() || null,
    details: differingRows(rows, draft).map(({ row, counted }) => ({
      product: row.productId,
      quantity_after: counted,
    })),
  };
}

// --- Draft persistence: a long count must survive a reload or a dead battery.

const draftKey = (branchId: string) => `rack:stock-count:${branchId}`;

export function loadDraft(branchId: string): { draft: CountDraft; savedAt: string | null } {
  try {
    const raw = localStorage.getItem(draftKey(branchId));
    if (!raw) return { draft: {}, savedAt: null };
    const parsed = JSON.parse(raw);
    return { draft: parsed.draft ?? {}, savedAt: parsed.savedAt ?? null };
  } catch {
    return { draft: {}, savedAt: null };
  }
}

export function saveDraft(branchId: string, draft: CountDraft) {
  try {
    const entries = Object.entries(draft).filter(([, v]) => v.trim() !== '');
    if (entries.length === 0) localStorage.removeItem(draftKey(branchId));
    else localStorage.setItem(draftKey(branchId), JSON.stringify({ draft: Object.fromEntries(entries), savedAt: new Date().toISOString() }));
  } catch {
    // Private mode or full storage: counting still works, it just isn't kept.
  }
}

export function clearDraft(branchId: string) {
  try { localStorage.removeItem(draftKey(branchId)); } catch { /* ignore */ }
}

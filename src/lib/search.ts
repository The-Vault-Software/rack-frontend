/** Lowercase and strip accents, so "chucherias" finds "Chucherías". */
export function normalizeText(value: string | null | undefined): string {
  return (value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** True when the search term appears in any of the given fields (empty term matches all). */
export function matchesSearch(term: string, ...fields: (string | null | undefined)[]): boolean {
  const needle = normalizeText(term);
  if (!needle) return true;
  return fields.some((field) => normalizeText(field).includes(needle));
}

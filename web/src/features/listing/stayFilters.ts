/** Filters kept in the page URL, so a search can be shared and survives reloads. */
const SERVER_KEYS = ['min', 'max', 'guests', 'amenities', 'checkIn', 'checkOut'] as const;
const ALL_KEYS = ['city', 'type', 'saved', ...SERVER_KEYS] as const;

/** The part of the URL that the search API has to evaluate; empty when none is set. */
export function serverFilterKey(params: URLSearchParams): string {
  const picked = new URLSearchParams();
  for (const key of SERVER_KEYS) {
    const value = params.get(key);
    if (value) picked.set(key, value);
  }
  // Both dates are needed before availability can be checked.
  if (!picked.has('checkIn') || !picked.has('checkOut')) {
    picked.delete('checkIn');
    picked.delete('checkOut');
  }
  return picked.toString();
}

export function toSearchApiQuery(filterKey: string): string {
  const params = new URLSearchParams(filterKey);
  const names: Record<string, string> = { min: 'minPricePesewas', max: 'maxPricePesewas' };
  const query = new URLSearchParams();
  params.forEach((value, key) => query.set(names[key] ?? key, value));
  return query.toString();
}

export function countActiveFilters(params: URLSearchParams): number {
  const keys = new Set<string>(ALL_KEYS.filter((key) => params.get(key)));
  if (keys.has('min') && keys.has('max')) keys.delete('min');
  if (keys.has('checkIn') && keys.has('checkOut')) keys.delete('checkOut');
  return keys.size;
}

export function clearStayFilters(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params);
  ALL_KEYS.forEach((key) => next.delete(key));
  return next;
}

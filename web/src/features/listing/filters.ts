import type { PublicListingProjection } from './types';

const SAVED_STAYS_STORAGE_KEY = 'findstay_saved_stays';
export const SAVED_STAYS_EVENT = 'findstay-saved-changed';

export function readSavedStayIds(): Record<string, boolean> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SAVED_STAYS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, boolean>;
    }
  } catch {
    // Ignore storage read errors
  }
  return {};
}

export function writeSavedStayIds(savedIds: Record<string, boolean>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SAVED_STAYS_STORAGE_KEY, JSON.stringify(savedIds));
  } catch {
    // Ignore storage quota errors
  }
  window.dispatchEvent(new Event(SAVED_STAYS_EVENT));
}

export function shortAccommodationTypeLabel(code: string | null, fallback?: string): string {
  switch (code) {
    case 'ONE_BEDROOM_APARTMENT':
      return 'Apartments';
    case 'TWO_BEDROOM_APARTMENT':
      return '2-Bedroom';
    case 'ENTIRE_HOUSE':
      return 'Houses';
    case 'DOUBLE_ROOM':
      return 'Hostels';
    case 'SINGLE_ROOM':
      return 'Rooms';
    case 'STUDIO':
      return 'Studios';
    case 'SUITE':
      return 'Suites';
    default:
      return fallback ?? 'Stay';
  }
}

export interface StayFilterCriteria {
  type?: string;
  city?: string;
  maxPesewas?: number | null;
  savedOnly?: boolean;
  savedIds?: Record<string, boolean>;
  query?: string;
}

/**
 * Filters public stays consistently across both the dedicated Search popup (scoped within active filters)
 * and the main Guest Marketplace grid.
 */
export function filterPublicListings(
  listings: PublicListingProjection[],
  criteria: StayFilterCriteria,
): PublicListingProjection[] {
  const type = criteria.type ?? 'ALL';
  const city = (criteria.city ?? '').trim().toLowerCase();
  const query = (criteria.query ?? '').trim().toLowerCase();
  const maxPesewas = criteria.maxPesewas ?? null;
  const savedOnly = Boolean(criteria.savedOnly);
  const savedIds = criteria.savedIds ?? {};

  return listings.filter((item) => {
    if (type !== 'ALL' && item.accommodationTypeCode !== type) {
      return false;
    }
    if (maxPesewas !== null && Number.isFinite(maxPesewas) && item.fromPricePesewas > maxPesewas) {
      return false;
    }
    if (savedOnly && !savedIds[item.propertyId]) {
      return false;
    }
    if (city) {
      const locationHaystack = [item.town, item.areaName, item.address]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!locationHaystack.includes(city)) {
        return false;
      }
    }
    if (query) {
      const haystack = [
        item.name,
        item.areaName,
        item.town,
        item.address,
        item.description,
        item.accommodationTypeCode,
        shortAccommodationTypeLabel(item.accommodationTypeCode, ''),
        ...(item.amenities ?? []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }
    return true;
  });
}

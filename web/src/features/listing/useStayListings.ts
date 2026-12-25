import { useEffect, useState } from 'react';
import { readCache, writeCache } from '../../lib/resourceCache';
import { fetchPublicProperties, searchStays } from './api';
import { serverFilterKey } from './stayFilters';
import type { PublicListingProjection } from './types';

/**
 * Published stays matching the price, guests, amenity and date filters in the URL. Destination,
 * type, saved and text filters are applied afterwards with `filterPublicListings`.
 */
export function useStayListings(params: URLSearchParams, enabled = true) {
  const filterKey = serverFilterKey(params);
  const cacheKey = `public:listings:${filterKey || 'all'}`;
  const [state, setState] = useState(() => {
    const cached = readCache<PublicListingProjection[]>(cacheKey);
    return {
      key: cached ? cacheKey : '',
      listings: cached ?? [],
      error: null as string | null,
    };
  });

  useEffect(() => {
    if (!enabled) return;
    const cached = readCache<PublicListingProjection[]>(cacheKey);
    // Availability changes, so date searches are always fetched again.
    if (cached && !filterKey.includes('checkIn')) {
      setState({ key: cacheKey, listings: cached, error: null });
      return;
    }
    let active = true;
    (filterKey ? searchStays(filterKey) : fetchPublicProperties())
      .then((listings) => {
        writeCache(cacheKey, listings);
        if (active) setState({ key: cacheKey, listings, error: null });
      })
      .catch((err: unknown) => {
        const message =
          filterKey && err instanceof Error
            ? err.message
            : 'Unable to load stays right now. Please try again.';
        if (active) setState({ key: cacheKey, listings: [], error: message });
      });
    return () => {
      active = false;
    };
  }, [cacheKey, filterKey, enabled]);

  const current = state.key === cacheKey;
  return {
    listings: current ? state.listings : [],
    loading: enabled && !current,
    error: current ? state.error : null,
  };
}

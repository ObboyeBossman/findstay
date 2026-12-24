import { useEffect, useState } from 'react';
import { fetchUnitAvailability } from './api';

export type AvailabilityState =
  | { status: 'idle' | 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; available: Record<string, boolean> };

/** Live room availability for the chosen dates; never cached. `propertyId` null switches it off. */
export function useUnitAvailability(
  propertyId: string | null,
  checkIn: string,
  checkOut: string,
): AvailabilityState {
  const wanted = propertyId && checkIn && checkOut > checkIn;
  const key = wanted ? `${propertyId}|${checkIn}|${checkOut}` : '';
  const [result, setResult] = useState<{ key: string; state: AvailabilityState }>({
    key: '',
    state: { status: 'idle' },
  });

  useEffect(() => {
    if (!key) return;
    let active = true;
    const [id, from, to] = key.split('|');
    fetchUnitAvailability(id, from, to)
      .then(({ units }) => {
        const available = Object.fromEntries(units.map((u) => [u.unitId, u.available]));
        if (active) setResult({ key, state: { status: 'ready', available } });
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : 'Could not check availability.';
        if (active) setResult({ key, state: { status: 'error', message } });
      });
    return () => {
      active = false;
    };
  }, [key]);

  if (!key) return { status: 'idle' };
  return result.key === key ? result.state : { status: 'loading' };
}

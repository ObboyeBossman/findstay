import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { fetchCatalogReference } from '../features/listing/api';
import { filterPublicListings, shortAccommodationTypeLabel } from '../features/listing/filters';
import { clearStayFilters } from '../features/listing/stayFilters';
import type { CatalogReferenceResponse } from '../features/listing/types';
import { useStayListings } from '../features/listing/useStayListings';
import { useWishlist } from '../features/listing/useWishlist';
import { X } from './icons';

export type FilterSection = 'location' | 'type' | 'price' | 'dates' | 'guests' | 'amenities';

const CITIES = ['Accra', 'Kumasi', 'Takoradi', 'Cape Coast', 'Tema', 'Aburi', 'Tamale', 'Ho'];

/** Named nightly tiers in pesewas, from the Sprint 2 filter concept. */
const PRICE_TIERS = [
  { label: 'Under GH₵200', min: '', max: '20000' },
  { label: 'GH₵200–500', min: '20000', max: '50000' },
  { label: 'GH₵500–1,000', min: '50000', max: '100000' },
  { label: 'GH₵1,000+', min: '100000', max: '' },
];

const pill = (active: boolean) =>
  `rounded-full border px-3.5 py-2 text-caption font-semibold transition-colors ${
    active
      ? 'border-olive bg-olive text-on-brand'
      : 'border-border-subtle bg-surface-card text-earth hover:bg-surface-hover'
  }`;

const field =
  'w-full min-w-0 rounded-xl border border-border-subtle bg-surface-card px-3 py-2 text-body-2 text-earth';

function localToday(): string {
  // Ghana is on GMT all year, so the UTC date is the Ghana date.
  return new Date().toISOString().slice(0, 10);
}

interface StayFilterDrawerProps {
  params: URLSearchParams;
  /** Show only one section (opened from a chip); omit for all filters. */
  section?: FilterSection;
  onApply: (next: URLSearchParams) => void;
  onClose: () => void;
}

/** Bottom sheet on phones, centred panel on larger screens. Changes apply on "Show stays". */
export const StayFilterDrawer: React.FC<StayFilterDrawerProps> = ({
  params,
  section,
  onApply,
  onClose,
}) => {
  const [draft, setDraft] = useState(() => new URLSearchParams(params));
  const [reference, setReference] = useState<CatalogReferenceResponse | null>(null);
  const { savedIds } = useWishlist();
  const { listings, loading, error } = useStayListings(draft);

  useEffect(() => {
    let active = true;
    fetchCatalogReference()
      .then((data) => active && setReference(data))
      .catch(() => undefined);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      active = false;
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, []);

  const count = useMemo(
    () =>
      filterPublicListings(listings, {
        type: draft.get('type') ?? 'ALL',
        city: draft.get('city') ?? '',
        savedOnly: draft.get('saved') === '1',
        savedIds,
        query: draft.get('q') ?? '',
      }).length,
    [listings, draft, savedIds],
  );

  const set = (updates: Record<string, string>) =>
    setDraft((current) => {
      const next = new URLSearchParams(current);
      Object.entries(updates).forEach(([key, value]) =>
        value ? next.set(key, value) : next.delete(key),
      );
      return next;
    });

  const get = (key: string) => draft.get(key) ?? '';
  const amenities = get('amenities').split(',').filter(Boolean);
  const guests = Number(get('guests')) || 0;
  const checkIn = get('checkIn');
  const checkOut = get('checkOut');
  const min = get('min');
  const max = get('max');
  const datesIncomplete = Boolean(checkIn) !== Boolean(checkOut);
  const show = (name: FilterSection) => !section || section === name;
  const cedis = (pesewas: string) => (pesewas ? String(Number(pesewas) / 100) : '');
  const pesewas = (value: string) =>
    value && Number(value) >= 0 ? String(Math.round(Number(value) * 100)) : '';

  const heading = (text: string) => (
    <h3 className="font-display text-body-1 font-semibold text-earth">{text}</h3>
  );

  return createPortal(
    <div className="fixed inset-0 z-top flex items-end justify-center sm:items-center sm:p-6">
      <button
        type="button"
        aria-label="Close filters"
        className="absolute inset-0 bg-earth/50"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Filter stays"
        className="relative flex max-h-full w-full flex-col rounded-t-3xl bg-surface-card text-earth shadow-2xl sm:max-w-2xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border-subtle px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-surface-hover"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
          <h2 className="font-display text-subtitle font-semibold">Filters</h2>
          <button
            type="button"
            onClick={() => setDraft(clearStayFilters(draft))}
            className="text-caption font-semibold text-earth/70 hover:underline"
          >
            Clear all
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-4 sm:px-6">
          {show('location') ? (
            <section className="space-y-2.5">
              {heading('Location')}
              <div className="flex flex-wrap gap-2">
                {CITIES.map((city) => {
                  const active = get('city').toLowerCase() === city.toLowerCase();
                  return (
                    <button
                      key={city}
                      type="button"
                      aria-pressed={active}
                      className={pill(active)}
                      onClick={() => set({ city: active ? '' : city })}
                    >
                      {city}
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

          {show('type') ? (
            <section className="space-y-2.5">
              {heading('Accommodation type')}
              <div className="flex flex-wrap gap-2">
                {(reference?.accommodationTypes ?? []).map((type) => {
                  const active = get('type') === type.code;
                  return (
                    <button
                      key={type.code}
                      type="button"
                      aria-pressed={active}
                      className={pill(active)}
                      onClick={() => set({ type: active ? '' : type.code, saved: '' })}
                    >
                      {shortAccommodationTypeLabel(type.code, type.name)}
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-pressed={get('saved') === '1'}
                  className={pill(get('saved') === '1')}
                  onClick={() => set({ saved: get('saved') ? '' : '1', type: '' })}
                >
                  Saved only
                </button>
              </div>
            </section>
          ) : null}

          {show('price') ? (
            <section className="space-y-2.5">
              {heading('Price per night (GH₵)')}
              <div className="flex flex-wrap gap-2">
                {PRICE_TIERS.map((tier) => {
                  const active = min === tier.min && max === tier.max;
                  return (
                    <button
                      key={tier.label}
                      type="button"
                      aria-pressed={active}
                      className={pill(active)}
                      onClick={() =>
                        set(active ? { min: '', max: '' } : { min: tier.min, max: tier.max })
                      }
                    >
                      {tier.label}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="min-w-0 text-micro font-semibold text-earth/70">
                  Minimum
                  <input
                    type="number"
                    min="0"
                    inputMode="numeric"
                    className={field}
                    value={cedis(min)}
                    onChange={(e) => set({ min: pesewas(e.target.value) })}
                  />
                </label>
                <label className="min-w-0 text-micro font-semibold text-earth/70">
                  Maximum
                  <input
                    type="number"
                    min="0"
                    inputMode="numeric"
                    className={field}
                    value={cedis(max)}
                    onChange={(e) => set({ max: pesewas(e.target.value) })}
                  />
                </label>
              </div>
            </section>
          ) : null}

          {show('dates') ? (
            <section className="space-y-2.5">
              {heading('Stay dates')}
              <div className="grid grid-cols-2 gap-3">
                <label className="min-w-0 text-micro font-semibold text-earth/70">
                  Check-in
                  <input
                    type="date"
                    min={localToday()}
                    className={field}
                    value={checkIn}
                    onChange={(e) => {
                      const value = e.target.value;
                      set({ checkIn: value, checkOut: checkOut > value ? checkOut : '' });
                    }}
                  />
                </label>
                <label className="min-w-0 text-micro font-semibold text-earth/70">
                  Check-out
                  <input
                    type="date"
                    min={checkIn || localToday()}
                    className={field}
                    value={checkOut}
                    onChange={(e) => set({ checkOut: e.target.value })}
                  />
                </label>
              </div>
            </section>
          ) : null}

          {show('guests') ? (
            <section className="flex items-center justify-between gap-3">
              {heading('Guests')}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label="Fewer guests"
                  disabled={guests === 0}
                  className={`${pill(false)} disabled:opacity-40`}
                  onClick={() => set({ guests: guests > 1 ? String(guests - 1) : '' })}
                >
                  −
                </button>
                <span className="min-w-12 text-center text-body-2 font-semibold" aria-live="polite">
                  {guests || 'Any'}
                </span>
                <button
                  type="button"
                  aria-label="More guests"
                  className={pill(false)}
                  onClick={() => set({ guests: String(Math.min(guests + 1, 30)) })}
                >
                  +
                </button>
              </div>
            </section>
          ) : null}

          {show('amenities') ? (
            <section className="space-y-2.5">
              {heading('Amenities')}
              <div className="flex flex-wrap gap-2">
                {(reference?.amenities ?? []).map((amenity) => {
                  const active = amenities.includes(amenity.code);
                  return (
                    <button
                      key={amenity.code}
                      type="button"
                      aria-pressed={active}
                      className={pill(active)}
                      onClick={() =>
                        set({
                          amenities: (active
                            ? amenities.filter((code) => code !== amenity.code)
                            : [...amenities, amenity.code]
                          ).join(','),
                        })
                      }
                    >
                      {amenity.name}
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}
        </div>

        <div className="border-t border-border-subtle px-4 py-3 sm:px-6">
          {error || datesIncomplete ? (
            <p role="alert" className="mb-2 text-caption text-earth">
              {error ?? 'Choose both a check-in and a check-out date.'}
            </p>
          ) : null}
          <button
            type="button"
            disabled={loading || Boolean(error) || datesIncomplete}
            onClick={() => onApply(draft)}
            className="w-full rounded-full bg-terracotta px-5 py-3 text-body-2 font-semibold text-on-brand disabled:opacity-50"
          >
            {loading ? 'Counting stays…' : `Show ${count} ${count === 1 ? 'stay' : 'stays'}`}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

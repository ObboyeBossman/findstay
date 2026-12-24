import React, { useState } from 'react';
import { shortAccommodationTypeLabel } from '../features/listing/filters';
import { clearStayFilters, countActiveFilters } from '../features/listing/stayFilters';
import { Sliders, X } from './icons';
import { StayFilterDrawer, type FilterSection } from './StayFilterDrawer';

const money = (pesewas: string) => `GH₵${(Number(pesewas) / 100).toLocaleString('en-GH')}`;

function priceLabel(min: string, max: string): string {
  if (min && max) return `${money(min)}–${money(max)}`;
  if (min) return `${money(min)}+`;
  return max ? `Under ${money(max)}` : '';
}

interface StayFilterChipsProps {
  params: URLSearchParams;
  onChange: (next: URLSearchParams) => void;
}

/** Progressive disclosure: a chip opens one filter; "All filters" opens every filter. */
export const StayFilterChips: React.FC<StayFilterChipsProps> = ({ params, onChange }) => {
  const [open, setOpen] = useState<FilterSection | 'all' | null>(null);
  const get = (key: string) => params.get(key) ?? '';
  const amenityCount = get('amenities').split(',').filter(Boolean).length;
  const total = countActiveFilters(params);

  const chips: Array<{ section: FilterSection; name: string; value: string; keys: string[] }> = [
    { section: 'location', name: 'Location', value: get('city'), keys: ['city'] },
    {
      section: 'type',
      name: 'Type',
      value: get('saved')
        ? 'Saved'
        : get('type')
          ? shortAccommodationTypeLabel(get('type'))
          : '',
      keys: ['type', 'saved'],
    },
    {
      section: 'price',
      name: 'Price',
      value: priceLabel(get('min'), get('max')),
      keys: ['min', 'max'],
    },
    {
      section: 'dates',
      name: 'Dates',
      value: get('checkIn') && get('checkOut') ? `${get('checkIn')} to ${get('checkOut')}` : '',
      keys: ['checkIn', 'checkOut'],
    },
    {
      section: 'guests',
      name: 'Guests',
      value: get('guests') ? `${get('guests')} guests` : '',
      keys: ['guests'],
    },
    {
      section: 'amenities',
      name: 'Amenities',
      value: amenityCount ? `${amenityCount} amenities` : '',
      keys: ['amenities'],
    },
  ];

  const remove = (keys: string[]) => {
    const next = new URLSearchParams(params);
    keys.forEach((key) => next.delete(key));
    onChange(next);
  };

  return (
    <div className="fs-no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
      <button
        type="button"
        onClick={() => setOpen('all')}
        className="inline-flex shrink-0 items-center gap-2 rounded-full border border-border-subtle bg-surface-card px-3.5 py-2 text-caption font-semibold text-earth"
      >
        <Sliders className="h-4 w-4" aria-hidden="true" />
        All filters
        {total ? (
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-terracotta px-1.5 text-nano font-bold text-on-brand">
            {total}
          </span>
        ) : null}
      </button>
      {chips.map((chip) => (
        <span
          key={chip.section}
          className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border text-caption font-semibold ${
            chip.value
              ? 'border-olive bg-olive text-on-brand'
              : 'border-border-subtle bg-surface-card text-earth'
          }`}
        >
          <button type="button" onClick={() => setOpen(chip.section)} className="px-3.5 py-2">
            {chip.value || chip.name}
          </button>
          {chip.value ? (
            <button
              type="button"
              aria-label={`Remove ${chip.name} filter`}
              onClick={() => remove(chip.keys)}
              className="py-2 pr-3"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          ) : null}
        </span>
      ))}
      {total ? (
        <button
          type="button"
          onClick={() => onChange(clearStayFilters(params))}
          className="shrink-0 text-caption font-semibold text-earth/70 hover:underline"
        >
          Clear all
        </button>
      ) : null}
      {open ? (
        <StayFilterDrawer
          params={params}
          section={open === 'all' ? undefined : open}
          onClose={() => setOpen(null)}
          onApply={(next) => {
            setOpen(null);
            onChange(next);
          }}
        />
      ) : null}
    </div>
  );
};

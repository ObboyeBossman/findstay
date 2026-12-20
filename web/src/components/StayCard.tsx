import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { shortAccommodationTypeLabel } from '../features/listing/filters';
import type { PublicListingProjection } from '../features/listing/types';
import { resolveMediaUrl } from '../features/media';
import { Building2, Heart } from './icons';

export function formatCompactGhs(pesewas: number): string {
  const whole = Math.floor(Math.abs(Math.trunc(pesewas)) / 100);
  const rem = Math.abs(Math.trunc(pesewas)) % 100;
  const formattedWhole = whole.toLocaleString('en-GH');
  return rem === 0
    ? `GH₵${formattedWhole}`
    : `GH₵${formattedWhole}.${String(rem).padStart(2, '0')}`;
}

interface StayCardProps {
  stay: PublicListingProjection;
  isSaved: boolean;
  onToggleSaved: (stay: PublicListingProjection, e: React.MouseEvent) => void;
}

/**
 * Clean, responsive stay card:
 * square rounded photo + bold title + 2-line location/type subtitle +
 * bottom action bar with price pill on the left and circular wishlist button on the right.
 */
export const StayCard: React.FC<StayCardProps> = ({ stay, isSaved, onToggleSaved }) => {
  const [imageBroken, setImageBroken] = useState(false);
  const coverUrl = resolveMediaUrl(stay.coverPhotoUrl);
  const locationLabel = stay.areaName ? `${stay.areaName}, ${stay.town}` : stay.town;
  const typeLabel = shortAccommodationTypeLabel(stay.accommodationTypeCode);

  return (
    <Link
      to={`/properties/${stay.propertyId}`}
      className="group block min-w-0 focus-visible:outline-none"
    >
      <article className="flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface-card p-1.5 shadow-sm transition-all hover:shadow-md sm:p-2">
        <div className="relative h-28 w-full overflow-hidden rounded-xl bg-surface-muted sm:h-auto sm:aspect-square">
          {coverUrl && !imageBroken ? (
            <img
              src={coverUrl}
              alt={stay.name}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImageBroken(true)}
              className="h-full w-full object-cover transition-transform duration-base group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-ivory text-earth/60">
              <Building2 className="h-6 w-6" aria-hidden="true" />
              <span className="mt-1 text-micro font-medium">{stay.town}</span>
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col px-0.5 pb-0.5 pt-1.5 sm:pt-2.5">
          <h3 className="truncate font-display text-caption font-bold text-earth sm:text-body-2">
            {stay.name}
          </h3>

          <p className="mt-0.5 line-clamp-1 text-micro leading-snug text-earth/65 sm:line-clamp-2 sm:min-h-8">
            {locationLabel} · {typeLabel}
          </p>

          <div className="mt-1.5 flex min-w-0 items-center justify-between gap-1 sm:mt-2.5 sm:gap-2">
            <span className="inline-flex min-w-0 items-center truncate rounded-lg border border-border-subtle bg-surface-card px-2 py-0.5 font-display text-micro font-semibold text-earth transition-colors group-hover:border-olive group-hover:bg-olive group-hover:text-on-brand sm:px-2.5 sm:py-1 sm:text-caption">
              {formatCompactGhs(stay.fromPricePesewas)}/nt
            </span>

            <button
              type="button"
              onClick={(e) => onToggleSaved(stay, e)}
              aria-label={isSaved ? `Remove ${stay.name} from wishlists` : `Save ${stay.name}`}
              className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-colors sm:h-8 sm:w-8 ${
                isSaved
                  ? 'border-terracotta/30 bg-surface-card text-terracotta'
                  : 'border-border-subtle bg-surface-card text-earth/75 hover:border-earth/40 hover:text-earth'
              }`}
            >
              <Heart
                className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${isSaved ? 'fill-terracotta text-terracotta' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </article>
    </Link>
  );
};

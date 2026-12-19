import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { shortAccommodationTypeLabel } from '../features/listing/filters';
import type { PublicListingProjection } from '../features/listing/types';
import { resolveMediaUrl } from '../features/media';
import {
  BadgeCheck,
  BedDouble,
  Building2,
  Heart,
  MapPin,
  Wifi,
  Wind,
  Zap,
} from './icons';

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
 * Compact architectural stay card matching the Row 1 Column 2 prototype:
 * square image + crisp white Verified pill + circular heart + inline Title & Rate +
 * 1-line description + hairline divider + 3-slot icon spec bar.
 */
export const StayCard: React.FC<StayCardProps> = ({ stay, isSaved, onToggleSaved }) => {
  const [imageBroken, setImageBroken] = useState(false);
  const coverUrl = resolveMediaUrl(stay.coverPhotoUrl);
  const hasWifi = stay.amenities?.includes('WIFI');
  const hasAc = stay.amenities?.includes('AIR_CONDITIONING');
  const hasPower = stay.amenities?.includes('BACKUP_POWER');
  const specThree = hasAc
    ? { label: 'AC', icon: Wind }
    : hasPower
      ? { label: 'Power', icon: Zap }
      : { label: stay.areaName || stay.town, icon: MapPin };
  const SpecThreeIcon = specThree.icon;

  return (
    <Link
      to={`/properties/${stay.propertyId}`}
      className="group block focus-visible:outline-none"
    >
      <article className="rounded-3xl border border-border-subtle bg-surface-card p-2 shadow-sm transition-all hover:border-border-subtle hover:shadow-md">
        <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-surface-muted">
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

          {stay.ownerVerified ? (
            <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-card/95 px-2.5 py-0.5 text-micro font-semibold text-earth shadow-sm backdrop-blur">
              <BadgeCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Verified</span>
            </span>
          ) : null}

          <button
            type="button"
            onClick={(e) => onToggleSaved(stay, e)}
            aria-label={isSaved ? `Remove ${stay.name} from wishlists` : `Save ${stay.name}`}
            className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full border border-border-subtle bg-surface-card/95 text-earth shadow-sm backdrop-blur transition-colors hover:border-border-subtle hover:bg-surface-card"
          >
            <Heart
              className={`h-3.5 w-3.5 ${isSaved ? 'fill-earth text-earth' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>

        <div className="px-1 pb-0.5 pt-2">
          <div className="flex items-baseline justify-between gap-1.5">
            <h3 className="truncate font-display text-caption font-semibold text-earth group-hover:underline">
              {stay.name}
            </h3>
            <p className="shrink-0 font-display text-caption font-bold text-earth">
              {formatCompactGhs(stay.fromPricePesewas)}
              <span className="text-micro font-medium text-earth/75">/nt</span>
            </p>
          </div>

          <p className="mt-0.5 truncate text-micro text-earth/80">
            {stay.areaName ? `${stay.areaName}, ${stay.town}` : stay.town}
            {stay.description ? ` · ${stay.description}` : ''}
          </p>

          <div className="mt-1.5 flex items-center justify-between gap-1 border-t border-border-subtle/70 pt-1.5 text-micro font-medium text-earth/90">
            <span className="inline-flex min-w-0 items-center gap-1 truncate">
              <BedDouble className="h-3 w-3 shrink-0 text-earth/75" aria-hidden="true" />
              <span className="truncate">
                {shortAccommodationTypeLabel(stay.accommodationTypeCode)}
              </span>
            </span>
            <span className="inline-flex min-w-0 items-center gap-1 truncate">
              {hasWifi ? (
                <>
                  <Wifi className="h-3 w-3 shrink-0 text-earth/75" aria-hidden="true" />
                  <span className="truncate">Wi-Fi</span>
                </>
              ) : (
                <>
                  <MapPin className="h-3 w-3 shrink-0 text-earth/75" aria-hidden="true" />
                  <span className="truncate">{stay.areaName || stay.town}</span>
                </>
              )}
            </span>
            <span className="inline-flex min-w-0 items-center gap-1 truncate">
              <SpecThreeIcon className="h-3 w-3 shrink-0 text-earth/75" aria-hidden="true" />
              <span className="truncate">{specThree.label}</span>
            </span>
          </div>
        </div>
      </article>
    </Link>
  );
};

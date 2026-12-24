import React, { useState } from 'react';
import { distanceKm, formatDistance, LANDMARKS, type Point } from './geo';

interface StayLocationMapProps {
  name: string;
  town: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
}

const link = 'text-caption font-semibold text-earth underline';

/** OpenStreetMap pin and straight-line distances. The guest's position never leaves the browser. */
export const StayLocationMap: React.FC<StayLocationMapProps> = ({
  name,
  town,
  address,
  latitude,
  longitude,
}) => {
  const [from, setFrom] = useState(() => {
    const local = LANDMARKS.findIndex((l) => l.town.toLowerCase() === town.toLowerCase());
    return local >= 0 ? String(local) : '0';
  });
  const [me, setMe] = useState<Point | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);

  if (latitude === null || longitude === null) {
    return (
      <div className="rounded-2xl border border-dashed border-border-subtle bg-surface-muted/45 p-5 text-body-2 text-earth/75">
        <p>The owner has not pinned this stay on the map yet.</p>
        <a
          className={link}
          href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(address)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Search for the address
        </a>
      </div>
    );
  }

  const stay = { latitude: Number(latitude), longitude: Number(longitude) };
  const span = 0.008;
  const bbox = [
    stay.longitude - span,
    stay.latitude - span,
    stay.longitude + span,
    stay.latitude + span,
  ].join(',');
  const origin = from === 'me' ? me : LANDMARKS[Number(from)];

  const useMyLocation = () => {
    setGeoError(null);
    if (!navigator.geolocation) {
      setGeoError('Your browser cannot share your location.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setMe({ latitude: coords.latitude, longitude: coords.longitude });
        setFrom('me');
      },
      () => setGeoError('Location not shared. Choose a landmark instead.'),
      { timeout: 10_000 },
    );
  };

  return (
    <div className="space-y-3">
      <iframe
        title={`Map showing ${name}`}
        src={`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${stay.latitude},${stay.longitude}`}
        className="aspect-video w-full rounded-2xl border border-border-subtle"
        loading="lazy"
      />
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex min-w-0 items-center gap-2 text-caption text-earth/75">
          Distance from
          <select
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="min-w-0 rounded-xl border border-border-subtle bg-surface-card px-3 py-2 text-caption font-semibold text-earth"
          >
            {LANDMARKS.map((landmark, index) => (
              <option key={landmark.name} value={String(index)}>
                {landmark.name}
              </option>
            ))}
            {me ? <option value="me">My location</option> : null}
          </select>
        </label>
        <button type="button" onClick={useMyLocation} className={link}>
          Use my location
        </button>
      </div>
      {origin ? (
        <p className="text-body-2 font-semibold text-earth" aria-live="polite">
          {formatDistance(distanceKm(origin, stay))} away in a straight line
        </p>
      ) : null}
      {geoError ? <p className="text-caption text-earth/75">{geoError}</p> : null}
      <a
        className={link}
        href={`https://www.google.com/maps/dir/?api=1&destination=${stay.latitude},${stay.longitude}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        Get directions
      </a>
    </div>
  );
};

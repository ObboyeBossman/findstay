import React, { useState } from 'react';

/** The coordinates to save, or nothing unless both are valid. */
export function pinFromDraft(latitude: string, longitude: string) {
  const lat = Number(latitude);
  const lon = Number(longitude);
  const valid =
    latitude.trim() !== '' &&
    longitude.trim() !== '' &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180;
  return valid ? { latitude: Number(lat.toFixed(6)), longitude: Number(lon.toFixed(6)) } : {};
}

interface MapPinFieldsProps {
  latitude: string;
  longitude: string;
  onChange: (latitude: string, longitude: string) => void;
}

/** Lets an owner place the map pin guests see. */
export const MapPinFields: React.FC<MapPinFieldsProps> = ({ latitude, longitude, onChange }) => {
  const [message, setMessage] = useState<string | null>(null);
  const field =
    'w-full min-w-0 rounded-2xl border border-border-subtle bg-surface-card px-4 py-3 text-body-2 text-earth';

  const locate = () => {
    if (!navigator.geolocation) {
      setMessage('Your browser cannot share your location. Type the coordinates instead.');
      return;
    }
    setMessage('Finding your location…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        onChange(coords.latitude.toFixed(6), coords.longitude.toFixed(6));
        setMessage(`Pin set, accurate to about ${Math.round(coords.accuracy)} m.`);
      },
      () => setMessage('Location not shared. Type the coordinates instead.'),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  };

  return (
    <fieldset className="space-y-2.5">
      <legend className="text-ui-title font-medium text-earth">4. Pin it on the map</legend>
      <p className="text-caption text-earth/70">
        Guests will see this exact spot. Use your current location only while you are at the
        property, or copy the coordinates from a map app.
      </p>
      <button
        type="button"
        onClick={locate}
        className="rounded-full border border-border-subtle bg-surface-card px-4 py-2 text-caption font-semibold text-earth hover:bg-surface-hover"
      >
        Use my current location
      </button>
      <div className="grid grid-cols-2 gap-3">
        <label className="min-w-0 text-micro font-semibold text-earth/70">
          Latitude
          <input
            type="number"
            step="any"
            className={field}
            value={latitude}
            onChange={(e) => onChange(e.target.value, longitude)}
          />
        </label>
        <label className="min-w-0 text-micro font-semibold text-earth/70">
          Longitude
          <input
            type="number"
            step="any"
            className={field}
            value={longitude}
            onChange={(e) => onChange(latitude, e.target.value)}
          />
        </label>
      </div>
      {message ? (
        <p role="status" className="text-caption text-earth/75">
          {message}
        </p>
      ) : null}
    </fieldset>
  );
};

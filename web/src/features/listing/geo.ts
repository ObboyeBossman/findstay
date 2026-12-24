export interface Point {
  latitude: number;
  longitude: number;
}

/** Campus coordinates as published on Wikipedia (University of Ghana: latitude.to). */
export const LANDMARKS: ReadonlyArray<Point & { name: string; town: string }> = [
  { name: 'Takoradi Technical University', town: 'Takoradi', latitude: 4.90944, longitude: -1.75611 },
  { name: 'University of Ghana, Legon', town: 'Accra', latitude: 5.6505, longitude: -0.1855 },
  { name: 'KNUST', town: 'Kumasi', latitude: 6.67861, longitude: -1.57111 },
  { name: 'University of Cape Coast', town: 'Cape Coast', latitude: 5.11579, longitude: -1.29081 },
];

/** Straight-line (great-circle) distance in kilometres. */
export function distanceKm(a: Point, b: Point): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function formatDistance(km: number): string {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(km < 10 ? 1 : 0)} km`;
}

import { apiFetch } from '../../lib/api';
import type {
  CatalogReferenceResponse,
  CreatePropertyPayload,
  CreateUnitPayload,
  PhotoOrderItemPayload,
  PropertyDetailResponse,
  PropertyListItemResponse,
  PropertyPhotoResponse,
  PublicListingProjection,
  PublicPropertyDetailResponse,
  UnitResponse,
  UpdatePropertyPayload,
  UpdateUnitPayload,
} from './types';

export function fetchCatalogReference(): Promise<CatalogReferenceResponse> {
  return apiFetch<CatalogReferenceResponse>('/catalog/reference');
}

export interface PublicPropertyQuery {
  town?: string;
  area?: string;
  minPesewas?: number;
  maxPesewas?: number;
}

export interface SearchPage<T> {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  sort: string;
}

export interface PublicSearchResult extends PublicListingProjection {
  distanceKm: number | null;
  ratingAvg: number | null;
  reviewCount: number | null;
}

export interface PublicSearchQuery {
  q?: string;
  town?: string;
  area?: string;
  type?: string;
  minPesewas?: number;
  maxPesewas?: number;
  campus?: string;
  latitude?: number;
  longitude?: number;
  maxDistanceKm?: number;
  sort?: 'price_asc' | 'price_desc' | 'distance' | 'rating' | 'newest';
  page?: number;
  size?: number;
}

export function searchPublicProperties(
  query: PublicSearchQuery = {},
): Promise<SearchPage<PublicSearchResult>> {
  const params = new URLSearchParams();
  if (query.q) params.set('q', query.q);
  if (query.town) params.set('town', query.town);
  if (query.area) params.set('area', query.area);
  if (query.type && query.type !== 'ALL') params.set('type', query.type);
  if (typeof query.minPesewas === 'number') params.set('minPesewas', String(query.minPesewas));
  if (typeof query.maxPesewas === 'number') params.set('maxPesewas', String(query.maxPesewas));
  if (query.campus) params.set('campus', query.campus);
  if (typeof query.latitude === 'number') params.set('latitude', String(query.latitude));
  if (typeof query.longitude === 'number') params.set('longitude', String(query.longitude));
  if (typeof query.maxDistanceKm === 'number') {
    params.set('maxDistanceKm', String(query.maxDistanceKm));
  }
  if (query.sort) params.set('sort', query.sort);
  if (typeof query.page === 'number') params.set('page', String(query.page));
  if (typeof query.size === 'number') params.set('size', String(query.size));
  return apiFetch<SearchPage<PublicSearchResult>>(`/search?${params.toString()}`);
}

export function fetchPublicProperties(
  query: PublicPropertyQuery = {},
): Promise<PublicListingProjection[]> {
  const params = new URLSearchParams();
  if (query.town) params.set('town', query.town);
  if (query.area) params.set('area', query.area);
  if (typeof query.minPesewas === 'number') params.set('minPesewas', String(query.minPesewas));
  if (typeof query.maxPesewas === 'number') params.set('maxPesewas', String(query.maxPesewas));
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return apiFetch<PublicListingProjection[]>(`/properties${suffix}`);
}

export function fetchPublicPropertyDetail(
  propertyId: string,
): Promise<PublicPropertyDetailResponse> {
  return apiFetch<PublicPropertyDetailResponse>(
    `/properties/${encodeURIComponent(propertyId)}`,
  );
}

export function fetchOwnerProperties(accessToken: string): Promise<PropertyListItemResponse[]> {
  return apiFetch<PropertyListItemResponse[]>('/owner/properties', { accessToken });
}

export function createOwnerProperty(
  accessToken: string,
  payload: CreatePropertyPayload,
): Promise<PropertyDetailResponse> {
  return apiFetch<PropertyDetailResponse>('/owner/properties', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function fetchOwnerPropertyDetail(
  accessToken: string,
  propertyId: string,
): Promise<PropertyDetailResponse> {
  return apiFetch<PropertyDetailResponse>(`/owner/properties/${encodeURIComponent(propertyId)}`, {
    accessToken,
  });
}

export function fetchOwnerPropertyPreview(
  accessToken: string,
  propertyId: string,
): Promise<PublicPropertyDetailResponse> {
  return apiFetch<PublicPropertyDetailResponse>(
    `/owner/properties/${encodeURIComponent(propertyId)}/preview`,
    { accessToken },
  );
}

export function updateOwnerProperty(
  accessToken: string,
  propertyId: string,
  payload: UpdatePropertyPayload,
): Promise<PropertyDetailResponse> {
  return apiFetch<PropertyDetailResponse>(`/owner/properties/${encodeURIComponent(propertyId)}`, {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function deleteOwnerPropertyDraft(
  accessToken: string,
  propertyId: string,
): Promise<void> {
  return apiFetch<void>(`/owner/properties/${encodeURIComponent(propertyId)}`, {
    method: 'DELETE',
    accessToken,
  });
}

export function addPropertyUnit(
  accessToken: string,
  propertyId: string,
  payload: CreateUnitPayload,
): Promise<UnitResponse> {
  return apiFetch<UnitResponse>(`/owner/properties/${encodeURIComponent(propertyId)}/units`, {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updatePropertyUnit(
  accessToken: string,
  propertyId: string,
  unitId: string,
  payload: UpdateUnitPayload,
): Promise<UnitResponse> {
  return apiFetch<UnitResponse>(
    `/owner/properties/${encodeURIComponent(propertyId)}/units/${encodeURIComponent(unitId)}`,
    {
      method: 'PATCH',
      accessToken,
      body: JSON.stringify(payload),
    },
  );
}

export function deletePropertyUnit(
  accessToken: string,
  propertyId: string,
  unitId: string,
): Promise<void> {
  return apiFetch<void>(
    `/owner/properties/${encodeURIComponent(propertyId)}/units/${encodeURIComponent(unitId)}`,
    {
      method: 'DELETE',
      accessToken,
    },
  );
}

export function syncPropertyPhotos(
  accessToken: string,
  propertyId: string,
  photos: PhotoOrderItemPayload[],
): Promise<PropertyPhotoResponse[]> {
  return apiFetch<PropertyPhotoResponse[]>(
    `/owner/properties/${encodeURIComponent(propertyId)}/photos`,
    {
      method: 'PUT',
      accessToken,
      body: JSON.stringify({ photos }),
    },
  );
}

export function removePropertyPhoto(
  accessToken: string,
  propertyId: string,
  documentId: string,
): Promise<void> {
  return apiFetch<void>(
    `/owner/properties/${encodeURIComponent(propertyId)}/photos/${encodeURIComponent(documentId)}`,
    {
      method: 'DELETE',
      accessToken,
    },
  );
}

export function submitOwnerProperty(
  accessToken: string,
  propertyId: string,
): Promise<PropertyDetailResponse> {
  return apiFetch<PropertyDetailResponse>(
    `/owner/properties/${encodeURIComponent(propertyId)}/submit`,
    {
      method: 'POST',
      accessToken,
    },
  );
}

export function pauseOwnerProperty(
  accessToken: string,
  propertyId: string,
): Promise<PropertyDetailResponse> {
  return apiFetch<PropertyDetailResponse>(
    `/owner/properties/${encodeURIComponent(propertyId)}/pause`,
    {
      method: 'POST',
      accessToken,
    },
  );
}

export function resumeOwnerProperty(
  accessToken: string,
  propertyId: string,
): Promise<PropertyDetailResponse> {
  return apiFetch<PropertyDetailResponse>(
    `/owner/properties/${encodeURIComponent(propertyId)}/resume`,
    {
      method: 'POST',
      accessToken,
    },
  );
}

export function fetchWishlist(accessToken: string): Promise<PublicListingProjection[]> {
  return apiFetch<PublicListingProjection[]>('/wishlists', { accessToken });
}

export function addWishlistItem(accessToken: string, propertyId: string): Promise<void> {
  return apiFetch<void>(`/wishlists/${encodeURIComponent(propertyId)}`, {
    method: 'PUT',
    accessToken,
  });
}

export function removeWishlistItem(accessToken: string, propertyId: string): Promise<void> {
  return apiFetch<void>(`/wishlists/${encodeURIComponent(propertyId)}`, {
    method: 'DELETE',
    accessToken,
  });
}

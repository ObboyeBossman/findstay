import { toSearchApiQuery } from './stayFilters';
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

export function searchStays(filterKey: string): Promise<PublicListingProjection[]> {
  return apiFetch<PublicListingProjection[]>(`/properties/search?${toSearchApiQuery(filterKey)}`);
}

export function fetchUnitAvailability(
  propertyId: string,
  checkIn: string,
  checkOut: string,
): Promise<{ units: Array<{ unitId: string; available: boolean }> }> {
  const params = new URLSearchParams({ checkIn, checkOut });
  return apiFetch(`/properties/${encodeURIComponent(propertyId)}/availability?${params}`);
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

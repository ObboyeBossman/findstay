import { apiFetch } from '../../lib/api';
import { DEMO_MOCK_LISTINGS, findDemoPropertyDetail } from './demoStays';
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

export async function fetchPublicProperties(
  query: PublicPropertyQuery = {},
): Promise<PublicListingProjection[]> {
  const params = new URLSearchParams();
  if (query.town) params.set('town', query.town);
  if (query.area) params.set('area', query.area);
  if (typeof query.minPesewas === 'number') params.set('minPesewas', String(query.minPesewas));
  if (typeof query.maxPesewas === 'number') params.set('maxPesewas', String(query.maxPesewas));
  const suffix = params.toString() ? `?${params.toString()}` : '';

  let apiItems: PublicListingProjection[] = [];
  try {
    apiItems = await apiFetch<PublicListingProjection[]>(`/properties${suffix}`);
  } catch {
    // Allow demo preview stays to still render if backend API is temporarily unavailable
  }

  const demoMatches = DEMO_MOCK_LISTINGS.filter((item) => {
    if (query.town && item.town.toLowerCase() !== query.town.toLowerCase()) return false;
    if (query.area && item.areaName?.toLowerCase() !== query.area.toLowerCase()) return false;
    if (typeof query.minPesewas === 'number' && item.fromPricePesewas < query.minPesewas) return false;
    if (typeof query.maxPesewas === 'number' && item.fromPricePesewas > query.maxPesewas) return false;
    return true;
  });

  return [...apiItems, ...demoMatches];
}

export function fetchPublicPropertyDetail(
  propertyId: string,
): Promise<PublicPropertyDetailResponse> {
  const demo = findDemoPropertyDetail(propertyId);
  if (demo) {
    return Promise.resolve(demo);
  }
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

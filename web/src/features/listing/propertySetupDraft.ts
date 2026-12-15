import { useEffect, useState } from 'react';
import type { PropertyDetailResponse } from './types';

export const PROPERTY_DRAFT_CHANGED_EVENT = 'findstay-property-draft-changed';

export interface LocalPendingUnit {
  localId: string;
  name: string;
  category: string;
  maxGuests: number;
  quantity: number;
  nightlyRatePesewas: number;
}

export interface LocalPropertySetupDraft {
  remotePropertyId: string | null;
  currentStep: number;
  name: string;
  accommodationTypeCode: string;
  bedrooms: string;
  town: string;
  areaId: string;
  address: string;
  latitude: string;
  longitude: string;
  description: string;
  checkin: string;
  checkout: string;
  rules: string[];
  houseRules: string;
  amenityCodes: string[];
  pendingUnits: LocalPendingUnit[];
  updatedAt: string;
}

const LEGACY_KEY_PREFIX = 'findstay:property_setup_draft:';
const KEY_PREFIX = 'findstay:property_setup_draft_v2:';

function draftStorageKey(userId: string): string {
  return `${KEY_PREFIX}${userId}`;
}

export function createEmptyPropertySetupDraft(
  defaultTypeCode = '',
): LocalPropertySetupDraft {
  return {
    remotePropertyId: null,
    currentStep: 0,
    name: '',
    accommodationTypeCode: defaultTypeCode,
    bedrooms: '',
    town: 'Takoradi',
    areaId: '',
    address: '',
    latitude: '',
    longitude: '',
    description: '',
    checkin: '14:00',
    checkout: '11:00',
    rules: [],
    houseRules: '',
    amenityCodes: [],
    pendingUnits: [],
    updatedAt: new Date().toISOString(),
  };
}

export function readLocalPropertyDraft(
  userId?: string | null,
): LocalPropertySetupDraft | null {
  if (!userId || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(draftStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalPropertySetupDraft>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      remotePropertyId: parsed.remotePropertyId ?? null,
      currentStep:
        typeof parsed.currentStep === 'number' && parsed.currentStep >= 0
          ? Math.min(6, Math.trunc(parsed.currentStep))
          : 0,
      name: typeof parsed.name === 'string' ? parsed.name : '',
      accommodationTypeCode:
        typeof parsed.accommodationTypeCode === 'string'
          ? parsed.accommodationTypeCode
          : '',
      bedrooms: typeof parsed.bedrooms === 'string' ? parsed.bedrooms : '',
      town: typeof parsed.town === 'string' ? parsed.town : 'Takoradi',
      areaId: typeof parsed.areaId === 'string' ? parsed.areaId : '',
      address: typeof parsed.address === 'string' ? parsed.address : '',
      latitude: typeof parsed.latitude === 'string' ? parsed.latitude : '',
      longitude: typeof parsed.longitude === 'string' ? parsed.longitude : '',
      description: typeof parsed.description === 'string' ? parsed.description : '',
      checkin: typeof parsed.checkin === 'string' ? parsed.checkin : '14:00',
      checkout: typeof parsed.checkout === 'string' ? parsed.checkout : '11:00',
      rules: Array.isArray(parsed.rules) ? parsed.rules : [],
      houseRules: typeof parsed.houseRules === 'string' ? parsed.houseRules : '',
      amenityCodes: Array.isArray(parsed.amenityCodes) ? parsed.amenityCodes : [],
      pendingUnits: Array.isArray(parsed.pendingUnits) ? parsed.pendingUnits : [],
      updatedAt:
        typeof parsed.updatedAt === 'string'
          ? parsed.updatedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function writeLocalPropertyDraft(
  userId: string | undefined | null,
  draft: LocalPropertySetupDraft,
): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    const next: LocalPropertySetupDraft = {
      ...draft,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(draftStorageKey(userId), JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(PROPERTY_DRAFT_CHANGED_EVENT));
  } catch {
    // Ignore storage quota issues gracefully.
  }
}

export function clearLocalPropertyDraft(userId?: string | null): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(draftStorageKey(userId));
    window.localStorage.removeItem(`${LEGACY_KEY_PREFIX}${userId}`);
    window.dispatchEvent(new CustomEvent(PROPERTY_DRAFT_CHANGED_EVENT));
  } catch {
    // Ignore storage removal errors cleanly.
  }
}

export function hasLocalDraftContent(
  draft: LocalPropertySetupDraft | null,
): boolean {
  if (!draft) return false;
  return Boolean(
    draft.remotePropertyId ||
      draft.name.trim() ||
      draft.accommodationTypeCode ||
      draft.bedrooms ||
      draft.areaId ||
      draft.address.trim() ||
      draft.latitude.trim() ||
      draft.longitude.trim() ||
      draft.description.trim() ||
      draft.rules.length > 0 ||
      draft.houseRules.trim() ||
      draft.amenityCodes.length > 0 ||
      draft.pendingUnits.length > 0 ||
      draft.currentStep > 0 ||
      (draft.town.trim() && draft.town.trim() !== 'Takoradi'),
  );
}

/** Picks the first incomplete micro-step (0..6) for resuming a saved remote draft. */
export function computeResumeStepFromRemote(detail: PropertyDetailResponse): number {
  if (!detail.name.trim()) return 0;
  if (!detail.accommodationTypeCode) return 1;
  const hasLocation = Boolean(
    detail.town.trim() && detail.areaId && detail.address?.trim(),
  );
  if (!hasLocation) return 2;
  const hasStory = Boolean(
    detail.description?.trim() && detail.houseRules?.trim(),
  );
  if (!hasStory) return 3;
  const hasRooms = detail.units.length > 0;
  if (!hasRooms) return 4;
  const hasPhotos = detail.photos.length > 0;
  if (!hasPhotos) return 5;
  return 6;
}

export function toDraftFromRemoteDetail(
  detail: PropertyDetailResponse,
  stepOverride?: number,
): LocalPropertySetupDraft {
  return {
    remotePropertyId: detail.id,
    currentStep: stepOverride ?? computeResumeStepFromRemote(detail),
    name: detail.name,
    accommodationTypeCode: detail.accommodationTypeCode ?? '',
    bedrooms: '',
    town: detail.town || 'Takoradi',
    areaId: detail.areaId ?? '',
    address: detail.address ?? '',
    latitude: detail.latitude !== null ? String(detail.latitude) : '',
    longitude: detail.longitude !== null ? String(detail.longitude) : '',
    description: detail.description ?? '',
    checkin: '14:00',
    checkout: '11:00',
    rules: [],
    houseRules: detail.houseRules ?? '',
    amenityCodes: detail.amenityCodes ?? [],
    pendingUnits: [],
    updatedAt: new Date().toISOString(),
  };
}

/** Reactive hook subscribing to browser draft auto-saves for the active user. */
export function useLocalPropertyDraft(
  userId?: string | null,
): LocalPropertySetupDraft | null {
  const [draft, setDraft] = useState<LocalPropertySetupDraft | null>(() =>
    readLocalPropertyDraft(userId),
  );

  useEffect(() => {
    const sync = () => {
      setDraft(readLocalPropertyDraft(userId));
    };
    sync();
    window.addEventListener(PROPERTY_DRAFT_CHANGED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PROPERTY_DRAFT_CHANGED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [userId]);

  return draft;
}

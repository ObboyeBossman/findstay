import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  Send,
  Trash2,
  Users,
  X,
} from '../../components/icons';
import { InlineError, SkeletonCard, useToast } from '../../components/ui';
import { invalidateCache } from '../../lib/resourceCache';
import { useAuth } from '../identity';
import { PhotoUploader, type ManagedPhotoItem } from '../media';
import { fetchOwnerOrganization } from '../organization';
import {
  addPropertyUnit,
  createOwnerProperty,
  deleteOwnerPropertyDraft,
  deletePropertyUnit,
  fetchCatalogReference,
  fetchOwnerProperties,
  fetchOwnerPropertyDetail,
  submitOwnerProperty,
  syncPropertyPhotos,
  updateOwnerProperty,
} from './api';
import {
  evaluateSubmissionChecklist,
  formatGhsPesewas,
  parseCedisToPesewas,
} from './pricing';
import {
  clearLocalPropertyDraft,
  createEmptyPropertySetupDraft,
  hasLocalDraftContent,
  readLocalPropertyDraft,
  toDraftFromRemoteDetail,
  writeLocalPropertyDraft,
  type LocalPendingUnit,
  type LocalPropertySetupDraft,
} from './propertySetupDraft';
import type {
  CatalogReferenceResponse,
  PropertyDetailResponse,
  PropertyPhotoResponse,
  UnitResponse,
} from './types';

function toManagedPhotos(photos: PropertyPhotoResponse[]): ManagedPhotoItem[] {
  return photos.map((p) => ({
    assetId: p.assetId,
    documentId: p.documentId,
    publicUrl: p.publicUrl ?? '',
    storageKey: p.documentId,
    sizeBytes: 0,
    isCover: p.isCover,
    position: p.position,
  }));
}

type StepPageId =
  | 'name'
  | 'accommodation'
  | 'location'
  | 'settings'
  | 'rooms'
  | 'photos'
  | 'review';

interface SubStepConfig {
  id: StepPageId;
  label: string;
  hint: string;
}

interface MajorStepConfig {
  id: StepPageId | 'setup' | 'media';
  title: string;
  text: string;
  subs: SubStepConfig[];
}

const STEPS: MajorStepConfig[] = [
  {
    id: 'setup',
    title: 'Property setup',
    text: 'Name, accommodation, location & details',
    subs: [
      { id: 'name', label: 'Name', hint: 'Property name' },
      { id: 'accommodation', label: 'Accommodation', hint: '1-Bedroom Apartment' },
      { id: 'location', label: 'Location', hint: 'Takoradi' },
      { id: 'settings', label: 'Settings & rules', hint: 'Description & rules' },
    ],
  },
  {
    id: 'media',
    title: 'Rooms & media',
    text: 'Room pricing & gallery photos',
    subs: [
      { id: 'rooms', label: 'Rooms & pricing', hint: 'Add rooms & GH₵ rate' },
      { id: 'photos', label: 'Photos', hint: 'Upload photos' },
    ],
  },
  {
    id: 'review',
    title: 'Review & finish',
    text: 'Final review & submit',
    subs: [],
  },
];

const pagesOf = (step: MajorStepConfig): StepPageId[] =>
  step.subs.length > 0 ? step.subs.map((s) => s.id) : [step.id as StepPageId];

const ORDER: StepPageId[] = STEPS.flatMap(pagesOf);

const COPY: Record<StepPageId, [string, string]> = {
  name: ['What is your property called?', 'Guests will see this name in search results.'],
  accommodation: ['What kind of place is it?', ''],
  location: ['Where is it located?', 'Add the town and address so guests can find you.'],
  settings: ['Set your house rules', 'Add a description, check-in times, rules and amenities.'],
  rooms: ['Add your rooms & pricing', 'Add each room and set a nightly rate in GH₵.'],
  photos: ['Show guests around with photos', 'Upload clear photos starting with your main cover image.'],
  review: ['Review & finish', 'Check everything before you save or submit.'],
};

const BEDROOM_OPTIONS: ReadonlyArray<{
  value: string;
  label: string;
  description: string;
}> = [
  {
    value: 'Studio',
    label: 'Studio',
    description: 'Open-plan living and sleeping space with no separate bedroom',
  },
  {
    value: '1',
    label: '1 Bedroom',
    description: 'One private bedroom for solo guests or couples',
  },
  {
    value: '2',
    label: '2 Bedrooms',
    description: 'Two separate bedrooms for families or small groups',
  },
  {
    value: '3',
    label: '3 Bedrooms',
    description: 'Three private bedrooms for larger families or groups',
  },
  {
    value: '4',
    label: '4+ Bedrooms',
    description: 'Four or more bedrooms for big group stays or retreats',
  },
];
const QUICK_RULES = [
  'No smoking',
  'No parties or events',
  'No pets',
  'Quiet hours after 10 PM',
  'ID required at check-in',
];

function getAccommodationHint(code: string): string {
  const upper = code.toUpperCase();
  if (upper.includes('ONE_BEDROOM') || upper.includes('1_BEDROOM')) {
    return 'Private apartment with one separate bedroom & kitchen';
  }
  if (upper.includes('TWO_BEDROOM') || upper.includes('2_BEDROOM')) {
    return 'Spacious apartment with two bedrooms & living area';
  }
  if (upper.includes('STUDIO')) {
    return 'Open-plan single space with sleeping & kitchenette';
  }
  if (upper.includes('SUITE')) {
    return 'Spacious private suite with sleeping & lounge areas';
  }
  if (upper.includes('HOUSE') || upper.includes('VILLA')) {
    return 'Entire standalone home with private living & outdoor space';
  }
  if (upper.includes('DOUBLE')) {
    return 'Comfortable private room furnished with a double bed';
  }
  if (upper.includes('SINGLE')) {
    return 'Cozy private room set up for one guest';
  }
  if (upper.includes('APARTMENT')) {
    return 'Self-contained private apartment with kitchen access';
  }
  return 'Welcoming private guest accommodation';
}

const AccommodationCardIllustration: React.FC<{ code: string; active: boolean }> = ({
  code,
  active,
}) => {
  const accentFill = active ? 'fill-surface-card' : 'fill-status-info-border';
  const upper = code.toUpperCase();

  if (upper.includes('HOUSE') || upper.includes('VILLA')) {
    return (
      <svg viewBox="0 0 64 52" fill="none" aria-hidden="true" className="h-10 w-12 shrink-0">
        <path d="M8 44H56" className="stroke-earth" strokeWidth="1.6" strokeLinecap="round" />
        <path
          d="M16 44V22L32 10L48 22V44H16Z"
          className="fill-surface-card stroke-earth"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <rect
          x="27"
          y="28"
          width="10"
          height="16"
          rx="2"
          className={`${accentFill} stroke-earth`}
          strokeWidth="1.5"
        />
        <rect
          x="26"
          y="18"
          width="12"
          height="6"
          rx="1.5"
          className={`${accentFill} stroke-earth`}
          strokeWidth="1.4"
        />
      </svg>
    );
  }

  if (upper.includes('ROOM') && !upper.includes('APARTMENT')) {
    return (
      <svg viewBox="0 0 64 52" fill="none" aria-hidden="true" className="h-10 w-12 shrink-0">
        <path d="M8 44H56" className="stroke-earth" strokeWidth="1.6" strokeLinecap="round" />
        <rect
          x="13"
          y="29"
          width="38"
          height="15"
          rx="3"
          className="fill-surface-card stroke-earth"
          strokeWidth="1.6"
        />
        <rect
          x="17"
          y="22"
          width="13"
          height="7"
          rx="2.5"
          className={`${accentFill} stroke-earth`}
          strokeWidth="1.5"
        />
        <rect
          x="34"
          y="22"
          width="13"
          height="7"
          rx="2.5"
          className={`${accentFill} stroke-earth`}
          strokeWidth="1.5"
        />
        <rect
          x="22"
          y="10"
          width="20"
          height="9"
          rx="2"
          className={`${accentFill} stroke-earth`}
          strokeWidth="1.4"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 64 52" fill="none" aria-hidden="true" className="h-10 w-12 shrink-0">
      <path d="M8 44H56" className="stroke-earth" strokeWidth="1.6" strokeLinecap="round" />
      <rect
        x="17"
        y="11"
        width="30"
        height="33"
        rx="4"
        className="fill-surface-card stroke-earth"
        strokeWidth="1.6"
      />
      <rect
        x="22"
        y="16"
        width="8"
        height="7"
        rx="1.5"
        className={`${accentFill} stroke-earth`}
        strokeWidth="1.4"
      />
      <rect
        x="34"
        y="16"
        width="8"
        height="7"
        rx="1.5"
        className={`${accentFill} stroke-earth`}
        strokeWidth="1.4"
      />
      <rect
        x="26"
        y="30"
        width="12"
        height="14"
        rx="2"
        className={`${accentFill} stroke-earth`}
        strokeWidth="1.5"
      />
    </svg>
  );
};

const BedroomIllustration: React.FC<{ active: boolean }> = ({ active }) => {
  const accentFill = active ? 'fill-surface-card' : 'fill-status-info-border';
  return (
    <svg viewBox="0 0 64 52" fill="none" aria-hidden="true" className="h-10 w-12 shrink-0">
      <path d="M8 44H56" className="stroke-earth" strokeWidth="1.6" strokeLinecap="round" />
      <path
        d="M15 44V19C15 17.3 16.3 16 18 16H46C47.7 16 49 17.3 49 19V44"
        className="fill-surface-card stroke-earth"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <rect
        x="19"
        y="21"
        width="11"
        height="7"
        rx="2.5"
        className={`${accentFill} stroke-earth`}
        strokeWidth="1.5"
      />
      <rect
        x="34"
        y="21"
        width="11"
        height="7"
        rx="2.5"
        className={`${accentFill} stroke-earth`}
        strokeWidth="1.5"
      />
      <rect
        x="12"
        y="30"
        width="40"
        height="14"
        rx="3"
        className={`${accentFill} stroke-earth`}
        strokeWidth="1.6"
      />
    </svg>
  );
};

const formatClock = (value: string): string => {
  const [hRaw, mRaw] = value.split(':').map(Number);
  const h = Number.isFinite(hRaw) ? hRaw : 14;
  const m = Number.isFinite(mRaw) ? mRaw : 0;
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

function buildCompiledHouseRules(draft: LocalPropertySetupDraft): string {
  const parts: string[] = [];
  if (draft.checkin || draft.checkout) {
    parts.push(
      `Check-in ${formatClock(draft.checkin || '14:00')} · Check-out ${formatClock(draft.checkout || '11:00')}`,
    );
  }
  if (draft.rules.length > 0) {
    parts.push(draft.rules.join(' · '));
  }
  if (draft.houseRules.trim()) {
    parts.push(draft.houseRules.trim());
  }
  return parts.join('\n').trim();
}

/**
 * Split-screen guided Property Setup Journey (`/owner/listings/setup`):
 * - Clean white left canvas with focused single-question screens and a bottom progress bar
 *   scoped strictly to the active major step's sub-step count.
 * - Pastel sky-blue right panel with top-right "Discard setup" + "Continue later" actions
 *   and the SVG curved-hook Roadmap card reflecting real-time entered values.
 */
export const PropertySetupJourneyPage: React.FC = () => {
  const { session, hasPermission } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const userId = session?.user.id ?? null;
  const canWrite = hasPermission('listing.write');
  const canSubmit = hasPermission('listing.submit');

  const nameInputId = useId();
  const townInputId = useId();
  const areaSelectId = useId();
  const addressInputId = useId();
  const descInputId = useId();
  const checkinId = useId();
  const checkoutId = useId();
  const customRulesId = useId();
  const unitNameId = useId();
  const unitGuestsId = useId();
  const unitQtyId = useId();
  const unitPriceId = useId();

  const [loading, setLoading] = useState(true);
  const [hydrated, setHydrated] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [unitError, setUnitError] = useState<string | null>(null);

  const [reference, setReference] = useState<CatalogReferenceResponse | null>(null);
  const [verificationStatus, setVerificationStatus] = useState<string>('NOT_SUBMITTED');
  const [draft, setDraft] = useState<LocalPropertySetupDraft>(() =>
    createEmptyPropertySetupDraft(),
  );
  const [remoteUnits, setRemoteUnits] = useState<UnitResponse[]>([]);
  const [managedPhotos, setManagedPhotos] = useState<ManagedPhotoItem[]>([]);

  // Inline Room / Unit builder fields
  const [unitName, setUnitName] = useState('');
  const [unitMaxGuests, setUnitMaxGuests] = useState('2');
  const [unitQuantity, setUnitQuantity] = useState('1');
  const [unitPriceCedis, setUnitPriceCedis] = useState('');
  const [addingUnit, setAddingUnit] = useState(false);

  const [savingLater, setSavingLater] = useState(false);
  const [enablingPhotos, setEnablingPhotos] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [roadmapScrolling, setRoadmapScrolling] = useState(false);
  const roadmapScrollTimerRef = useRef<number | null>(null);
  const [activePicker, setActivePicker] = useState<'type' | 'bedrooms' | null>(null);
  const [closingPicker, setClosingPicker] = useState(false);
  const pickerTimerRef = useRef<number | null>(null);

  const openPickerModal = useCallback((kind: 'type' | 'bedrooms') => {
    if (pickerTimerRef.current !== null) {
      window.clearTimeout(pickerTimerRef.current);
      pickerTimerRef.current = null;
    }
    setClosingPicker(false);
    setActivePicker(kind);
  }, []);

  const closePickerModal = useCallback(() => {
    if (closingPicker) return;
    setClosingPicker(true);
    pickerTimerRef.current = window.setTimeout(() => {
      pickerTimerRef.current = null;
      setActivePicker(null);
      setClosingPicker(false);
    }, 180);
  }, [closingPicker]);

  useEffect(() => {
    if (!activePicker) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closePickerModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePicker, closePickerModal]);

  useEffect(() => {
    return () => {
      if (pickerTimerRef.current !== null) {
        window.clearTimeout(pickerTimerRef.current);
      }
    };
  }, []);

  const handleRoadmapScroll = useCallback(() => {
    setRoadmapScrolling(true);
    if (roadmapScrollTimerRef.current !== null) {
      window.clearTimeout(roadmapScrollTimerRef.current);
    }
    roadmapScrollTimerRef.current = window.setTimeout(() => {
      setRoadmapScrolling(false);
      roadmapScrollTimerRef.current = null;
    }, 1000);
  }, []);

  useEffect(() => {
    return () => {
      if (roadmapScrollTimerRef.current !== null) {
        window.clearTimeout(roadmapScrollTimerRef.current);
      }
    };
  }, []);

  const isOwnerVerified = verificationStatus === 'APPROVED';

  const invalidateWorkspaceCaches = useCallback(() => {
    invalidateCache('owner:listings:');
    invalidateCache('owner:workspace:');
    invalidateCache('owner:calendar:');
  }, []);

  // Hydrate: Local browser cache first; if absent, check remote for an ongoing DRAFT.
  useEffect(() => {
    let active = true;
    const hydrate = async () => {
      const token = session?.access_token;
      if (!token) {
        if (active) setLoading(false);
        return;
      }
      setLoading(true);
      setLoadError(null);
      try {
        const [refData, propsList, orgProfile] = await Promise.all([
          fetchCatalogReference(),
          fetchOwnerProperties(token),
          fetchOwnerOrganization(token).catch(() => null),
        ]);
        if (!active) return;

        setReference(refData);
        setVerificationStatus(orgProfile?.verificationStatus ?? 'NOT_SUBMITTED');

        const cached = readLocalPropertyDraft(userId);
        const remoteDraftSummary = propsList.find((p) => p.status === 'DRAFT') ?? null;

        if (cached) {
          const matchedRemoteId = cached.remotePropertyId ?? remoteDraftSummary?.id ?? null;
          let detail: PropertyDetailResponse | null = null;
          if (matchedRemoteId) {
            detail = await fetchOwnerPropertyDetail(token, matchedRemoteId).catch(() => null);
          }
          if (!active) return;
          setDraft({
            ...cached,
            accommodationTypeCode: cached.accommodationTypeCode || '',
            remotePropertyId: detail?.id ?? cached.remotePropertyId ?? null,
          });
          setRemoteUnits(detail?.units ?? []);
          setManagedPhotos(toManagedPhotos(detail?.photos ?? []));
        } else if (remoteDraftSummary) {
          const detail = await fetchOwnerPropertyDetail(token, remoteDraftSummary.id);
          if (!active) return;
          const resumed = toDraftFromRemoteDetail(detail);
          setDraft(resumed);
          setRemoteUnits(detail.units ?? []);
          setManagedPhotos(toManagedPhotos(detail.photos ?? []));
          writeLocalPropertyDraft(userId, resumed);
        } else {
          setDraft(createEmptyPropertySetupDraft(''));
          setRemoteUnits([]);
          setManagedPhotos([]);
        }
        setHydrated(true);
      } catch (err) {
        if (active) {
          setLoadError(
            err instanceof Error ? err.message : 'Unable to load property setup.',
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void hydrate();
    return () => {
      active = false;
    };
  }, [session?.access_token, userId]);

  // Auto-cache every edit locally so navigating via sidebar never loses work.
  useEffect(() => {
    if (!hydrated || loading) return;
    if (hasLocalDraftContent(draft)) {
      writeLocalPropertyDraft(userId, draft);
    }
  }, [draft, hydrated, loading, userId]);

  const updateDraft = (
    updater: (prev: LocalPropertySetupDraft) => LocalPropertySetupDraft,
  ) => {
    setSaveError(null);
    setDraft(updater);
  };

  /** Persists current draft state and any locally queued rooms to the API. */
  const persistRemoteDraft = useCallback(
    async (sourceDraft: LocalPropertySetupDraft): Promise<PropertyDetailResponse | null> => {
      const token = session?.access_token;
      if (!token || !canWrite) return null;

      let targetPropertyId = sourceDraft.remotePropertyId;
      if (!targetPropertyId) {
        const existingProps = await fetchOwnerProperties(token);
        const existingRemoteDraft = existingProps.find((p) => p.status === 'DRAFT');
        if (existingRemoteDraft) {
          targetPropertyId = existingRemoteDraft.id;
        } else {
          const created = await createOwnerProperty(token, {
            name: sourceDraft.name.trim(),
            accommodationTypeCode: sourceDraft.accommodationTypeCode || 'SUITE',
            town: sourceDraft.town.trim() || 'Takoradi',
            areaId: sourceDraft.areaId || null,
          });
          targetPropertyId = created.id;
        }
      }

      const compiledRules = buildCompiledHouseRules(sourceDraft);
      let updated = await updateOwnerProperty(token, targetPropertyId, {
        name: sourceDraft.name.trim(),
        accommodationTypeCode: sourceDraft.accommodationTypeCode || undefined,
        town: sourceDraft.town.trim() || 'Takoradi',
        areaId: sourceDraft.areaId || null,
        address: sourceDraft.address.trim() || undefined,
        description: sourceDraft.description.trim() || undefined,
        houseRules: compiledRules || undefined,
        amenityCodes: sourceDraft.amenityCodes,
      });

      if (sourceDraft.pendingUnits.length > 0) {
        for (const pending of sourceDraft.pendingUnits) {
          await addPropertyUnit(token, targetPropertyId, {
            name: pending.name,
            category: pending.category || undefined,
            maxGuests: pending.maxGuests,
            quantity: pending.quantity,
            nightlyRatePesewas: pending.nightlyRatePesewas,
          });
        }
        updated = await fetchOwnerPropertyDetail(token, targetPropertyId);
      }

      const syncedDraft: LocalPropertySetupDraft = {
        ...sourceDraft,
        remotePropertyId: updated.id,
        pendingUnits: [],
      };
      setDraft(syncedDraft);
      setRemoteUnits(updated.units ?? []);
      setManagedPhotos(toManagedPhotos(updated.photos ?? []));
      writeLocalPropertyDraft(userId, syncedDraft);
      invalidateWorkspaceCaches();
      return updated;
    },
    [canWrite, invalidateWorkspaceCaches, session?.access_token, userId],
  );

  const handleContinueLater = async () => {
    setSaveError(null);
    if (!draft.name.trim()) {
      if (hasLocalDraftContent(draft)) {
        writeLocalPropertyDraft(userId, draft);
      }
      showToast({
        variant: 'info',
        title: 'Progress saved in your browser',
        message: 'Add a property name when you return so we can sync it to your account.',
      });
      navigate('/owner/listings');
      return;
    }

    setSavingLater(true);
    try {
      await persistRemoteDraft(draft);
      showToast({
        variant: 'success',
        title: 'Progress saved',
        message: `"${draft.name.trim()}" is saved — continue anytime from My Properties.`,
      });
      navigate('/owner/listings');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save draft right now.');
    } finally {
      setSavingLater(false);
    }
  };

  const handleDiscardSetup = async () => {
    const token = session?.access_token;
    setDiscarding(true);
    setSaveError(null);
    try {
      const targetId = draft.remotePropertyId;
      if (targetId && token) {
        await deleteOwnerPropertyDraft(token, targetId);
      }
      clearLocalPropertyDraft(userId);
      invalidateWorkspaceCaches();
      showToast({
        variant: 'success',
        title: 'Setup discarded',
        message: 'You can add a property anytime from My Properties.',
      });
      navigate('/owner/listings');
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Unable to discard this property setup.',
      );
    } finally {
      setDiscarding(false);
    }
  };

  const handleAddUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnitError(null);
    const pesewas = parseCedisToPesewas(unitPriceCedis);
    const maxGuests = Number.parseInt(unitMaxGuests, 10);
    const quantity = Number.parseInt(unitQuantity, 10);

    if (!unitName.trim()) {
      setUnitError('Enter a room or unit name.');
      return;
    }
    if (!Number.isInteger(maxGuests) || maxGuests < 1) {
      setUnitError('Max guests must be at least 1.');
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 1) {
      setUnitError('Room count must be at least 1.');
      return;
    }
    if (pesewas === null) {
      setUnitError('Enter a valid positive nightly GH₵ rate (e.g. 450.00).');
      return;
    }

    if (draft.remotePropertyId && session?.access_token) {
      setAddingUnit(true);
      try {
        await addPropertyUnit(session.access_token, draft.remotePropertyId, {
          name: unitName.trim(),
          maxGuests,
          quantity,
          nightlyRatePesewas: pesewas,
        });
        const refreshed = await fetchOwnerPropertyDetail(
          session.access_token,
          draft.remotePropertyId,
        );
        setRemoteUnits(refreshed.units ?? []);
        invalidateWorkspaceCaches();
      } catch (err) {
        setUnitError(err instanceof Error ? err.message : 'Unable to add room.');
        setAddingUnit(false);
        return;
      } finally {
        setAddingUnit(false);
      }
    } else {
      const pending: LocalPendingUnit = {
        localId: `local-unit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: unitName.trim(),
        category: '',
        maxGuests,
        quantity,
        nightlyRatePesewas: pesewas,
      };
      updateDraft((prev) => ({
        ...prev,
        pendingUnits: [...prev.pendingUnits, pending],
      }));
    }

    setUnitName('');
    setUnitMaxGuests('2');
    setUnitQuantity('1');
    setUnitPriceCedis('');
  };

  const handleRemoveRemoteUnit = async (unit: UnitResponse) => {
    const token = session?.access_token;
    if (!token || !draft.remotePropertyId) return;
    try {
      await deletePropertyUnit(token, draft.remotePropertyId, unit.id);
      const refreshed = await fetchOwnerPropertyDetail(token, draft.remotePropertyId);
      setRemoteUnits(refreshed.units ?? []);
      invalidateWorkspaceCaches();
    } catch (err) {
      setUnitError(err instanceof Error ? err.message : 'Could not remove room.');
    }
  };

  const handleRemovePendingUnit = (localId: string) => {
    updateDraft((prev) => ({
      ...prev,
      pendingUnits: prev.pendingUnits.filter((u) => u.localId !== localId),
    }));
  };

  const handleEnablePhotos = async () => {
    if (!draft.name.trim()) {
      goToPage('name');
      return;
    }
    setEnablingPhotos(true);
    setSaveError(null);
    try {
      await persistRemoteDraft(draft);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Unable to prepare photo uploads right now.',
      );
    } finally {
      setEnablingPhotos(false);
    }
  };

  const handlePhotosChange = async (nextPhotos: ManagedPhotoItem[]) => {
    setManagedPhotos(nextPhotos);
    const token = session?.access_token;
    if (!token || !draft.remotePropertyId) return;
    const payload = nextPhotos
      .filter((p) => Boolean(p.documentId))
      .map((p, idx) => ({
        documentId: p.documentId as string,
        position: idx,
        isCover: p.isCover,
      }));
    try {
      await syncPropertyPhotos(token, draft.remotePropertyId, payload);
      const refreshed = await fetchOwnerPropertyDetail(token, draft.remotePropertyId);
      setManagedPhotos(toManagedPhotos(refreshed.photos ?? []));
      invalidateWorkspaceCaches();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Photo order could not be saved.');
    }
  };

  const handleCompleteJourney = async (submitLive: boolean) => {
    setSaveError(null);
    if (!draft.name.trim()) {
      setSaveError('Add a property name first before saving.');
      goToPage('name');
      return;
    }
    const token = session?.access_token;
    if (!token) return;

    setFinishing(true);
    try {
      const saved = await persistRemoteDraft(draft);
      if (!saved) {
        throw new Error('Unable to save property details.');
      }

      if (submitLive) {
        await submitOwnerProperty(token, saved.id);
        clearLocalPropertyDraft(userId);
        invalidateWorkspaceCaches();
        showToast({
          variant: 'success',
          title: 'Property submitted for review',
          message: `${saved.name} is now queued for admin approval.`,
        });
        navigate('/owner/listings');
        return;
      }

      const savedReady = evaluateSubmissionChecklist({
        description: saved.description,
        areaId: saved.areaId,
        address: saved.address,
        houseRules: saved.houseRules,
        units: saved.units,
        photos: saved.photos,
      }).every((item) => item.complete);

      if (savedReady && !isOwnerVerified) {
        clearLocalPropertyDraft(userId);
      }
      invalidateWorkspaceCaches();
      showToast({
        variant: 'success',
        title: savedReady ? 'Property setup complete' : 'Property draft saved',
        message:
          savedReady && !isOwnerVerified
            ? 'Verify your owner account next so your stay can go live.'
            : `${saved.name} has been saved.`,
      });
      navigate('/owner/listings');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to complete setup.');
    } finally {
      setFinishing(false);
    }
  };

  const page: StepPageId = ORDER[Math.min(ORDER.length - 1, Math.max(0, draft.currentStep))];
  const goToPage = (nextPage: StepPageId) => {
    const idx = ORDER.indexOf(nextPage);
    if (idx >= 0) {
      updateDraft((prev) => ({ ...prev, currentStep: idx }));
    }
  };

  const selectedType = useMemo(
    () =>
      reference?.accommodationTypes.find(
        (t) => t.code === draft.accommodationTypeCode,
      ) ?? null,
    [draft.accommodationTypeCode, reference?.accommodationTypes],
  );
  const selectedTypeName = selectedType?.name ?? draft.accommodationTypeCode;

  const selectedBedroom = useMemo(
    () => BEDROOM_OPTIONS.find((opt) => opt.value === draft.bedrooms) ?? null,
    [draft.bedrooms],
  );

  const selectedAreaName = useMemo(() => {
    const found = reference?.areas.find((a) => a.id === draft.areaId);
    return found?.name ?? '';
  }, [draft.areaId, reference?.areas]);

  const compiledRulesText = buildCompiledHouseRules(draft);

  const isDone: Record<StepPageId, boolean> = {
    name: Boolean(draft.name.trim()),
    accommodation: Boolean(draft.accommodationTypeCode && draft.bedrooms),
    location: Boolean(draft.town.trim() && draft.areaId && draft.address.trim()),
    settings: Boolean(draft.description.trim() && compiledRulesText),
    rooms: remoteUnits.length + draft.pendingUnits.length > 0,
    photos: managedPhotos.length > 0,
    review: false,
  };

  const allReadyForSubmission =
    isDone.name &&
    isDone.accommodation &&
    isDone.location &&
    isDone.settings &&
    isDone.rooms &&
    isDone.photos;

  if (allReadyForSubmission && isOwnerVerified) {
    isDone.review = false;
  }

  // Live entered values rendered inside each roadmap sub-item (matching prototype `summary()`)
  const roadmapValues: Record<StepPageId, { text: string[]; list: string[] }> = useMemo(() => {
    const hasSettingsContent =
      Boolean(draft.description.trim()) ||
      draft.rules.length > 0 ||
      Boolean(draft.houseRules.trim()) ||
      draft.amenityCodes.length > 0;
    const locLine = [draft.address.trim(), selectedAreaName, draft.town.trim()]
      .filter(Boolean)
      .join(', ');
    const roomList = [
      ...remoteUnits.map((u) => `${u.name} · ${formatGhsPesewas(u.nightlyRatePesewas)}`),
      ...draft.pendingUnits.map(
        (p) => `${p.name} · ${formatGhsPesewas(p.nightlyRatePesewas)}`,
      ),
    ];

    return {
      name: {
        text: draft.name.trim() ? [draft.name.trim()] : [],
        list: [],
      },
      accommodation: {
        text:
          selectedTypeName && selectedBedroom
            ? [`${selectedTypeName} · ${selectedBedroom.label}`]
            : selectedTypeName
              ? [selectedTypeName]
              : selectedBedroom
                ? [selectedBedroom.label]
                : [],
        list: [],
      },
      location: {
        text: locLine ? [locLine] : [],
        list: [],
      },
      settings: {
        text: hasSettingsContent
          ? [
              draft.description.trim(),
              `Check-in ${formatClock(draft.checkin || '14:00')} · Check-out ${formatClock(
                draft.checkout || '11:00',
              )}`,
            ].filter(Boolean)
          : [],
        list: draft.rules,
      },
      rooms: {
        text: [],
        list: roomList,
      },
      photos: {
        text:
          managedPhotos.length > 0
            ? [`${managedPhotos.length} photo${managedPhotos.length > 1 ? 's' : ''}`]
            : [],
        list: managedPhotos
          .slice(0, 3)
          .map((p) => p.storageKey || 'Property photo')
          .concat(
            managedPhotos.length > 3 ? [`+${managedPhotos.length - 3} more`] : [],
          ),
      },
      review: { text: [], list: [] },
    };
  }, [
    draft.address,
    draft.amenityCodes.length,
    draft.checkin,
    draft.checkout,
    draft.description,
    draft.houseRules,
    draft.name,
    draft.pendingUnits,
    draft.rules,
    draft.town,
    managedPhotos,
    remoteUnits,
    selectedAreaName,
    selectedBedroom,
    selectedTypeName,
  ]);

  const stepComplete = STEPS.map((s) => pagesOf(s).every((id) => isDone[id]));
  const currentMajorIdx = Math.max(
    0,
    STEPS.findIndex((s) => pagesOf(s).includes(page)),
  );
  const at = ORDER.indexOf(page);
  const last = at === ORDER.length - 1;
  const group = pagesOf(STEPS[currentMajorIdx]);
  const [title, subtitle] = COPY[page];

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        <SkeletonCard />
        <div className="mt-4">
          <SkeletonCard />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-8 sm:px-6 lg:px-8">
        <Link
          to="/owner/listings"
          className="inline-flex min-h-touch items-center gap-2 text-body-2 font-semibold text-olive hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to My Properties</span>
        </Link>
        <InlineError id="property-setup-load-error" message={loadError} />
      </div>
    );
  }

  return (
    <div className="grid min-h-screen w-full grid-cols-1 bg-canvas text-earth lg:grid-cols-2">
      {/* Left White Column: Back Link + Centered Single-Step Form + Scoped Footer Progress */}
      <div className="flex min-h-screen flex-col justify-between bg-canvas px-6 py-7 sm:px-10 sm:py-9 lg:px-14 lg:py-10">
        {/* Top Row: Quiet Back link + Mobile Action Controls */}
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/owner/listings"
            aria-label="Back to My Properties"
            className="inline-flex items-center gap-2.5 text-body-2 font-medium text-earth/65 transition-colors hover:text-earth"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>My Properties</span>
          </Link>

          <div className="flex items-center gap-2 lg:hidden">
            {confirmDiscard ? (
              <button
                type="button"
                disabled={discarding}
                onClick={() => void handleDiscardSetup()}
                className="inline-flex items-center rounded-xl border border-status-error-border bg-status-error-bg px-3 py-2 text-caption font-semibold text-status-error-fg shadow-sm"
              >
                {discarding ? 'Discarding…' : 'Confirm'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDiscard(true)}
                className="inline-flex items-center rounded-xl border border-border-subtle bg-surface-card px-3 py-2 text-caption font-medium text-earth/80 shadow-sm"
              >
                Discard setup
              </button>
            )}
            <button
              type="button"
              disabled={savingLater || finishing}
              onClick={() => void handleContinueLater()}
              className="inline-flex items-center rounded-xl bg-status-info-fg px-4 py-2 text-caption font-semibold text-on-brand shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {savingLater ? 'Saving…' : 'Continue later'}
            </button>
          </div>
        </div>

        {/* Centered Focused Form */}
        <main className="my-auto flex items-center py-8">
          <div key={page} className="fs-roadmap-body mx-auto w-full max-w-md space-y-6">
            <div>
              <h1 className="font-sans text-heading-4 font-semibold tracking-tight text-earth sm:text-heading-3">
                {title}
              </h1>
              {subtitle ? <p className="mt-3 text-body-2 text-earth/65">{subtitle}</p> : null}
            </div>

            {saveError ? <InlineError id="setup-save-error" message={saveError} /> : null}

            {page === 'name' ? (
              <input
                id={nameInputId}
                type="text"
                autoFocus
                aria-label="Property name"
                placeholder="e.g. Atlantic Breeze Residence"
                value={draft.name}
                onChange={(e) =>
                  updateDraft((prev) => ({ ...prev, name: e.target.value }))
                }
                className="min-h-touch w-full rounded-2xl border border-border-subtle bg-surface-card px-4 py-3 text-body-2 text-earth placeholder:text-earth/45 focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25"
              />
            ) : null}

            {page === 'accommodation' ? (
              <div className="space-y-7">
                {/* 1. Accommodation type tile + Change button */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-ui-title font-medium text-earth">
                      1. Choose the accommodation type
                    </span>
                    {selectedType ? (
                      <button
                        type="button"
                        onClick={() => openPickerModal('type')}
                        className="shrink-0 rounded-full border border-border-subtle bg-surface-card px-3.5 py-1.5 text-body-2 font-medium text-earth shadow-sm transition-colors hover:border-earth/45 hover:bg-surface-hover"
                      >
                        Change
                      </button>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    onClick={() => openPickerModal('type')}
                    className={`group relative flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition-all sm:p-5 ${
                      selectedType
                        ? 'border-border-subtle bg-surface-card text-earth shadow-sm hover:border-earth/30 hover:shadow-md'
                        : 'border-dashed border-earth/25 bg-surface-muted/45 text-earth hover:border-earth/45 hover:bg-surface-hover'
                    }`}
                  >
                    <div className={selectedType ? '' : 'opacity-60'}>
                      <AccommodationCardIllustration
                        code={selectedType?.code ?? 'SUITE'}
                        active={false}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="font-sans text-subtitle font-semibold text-earth">
                        {selectedType
                          ? selectedType.name
                          : 'Click here to select accommodation type'}
                      </p>
                      <p className="mt-1 text-body-2 leading-snug text-earth/70">
                        {selectedType
                          ? getAccommodationHint(selectedType.code)
                          : 'Choose from apartment, house, studio, suite, or private room'}
                      </p>
                    </div>

                    <span
                      aria-hidden="true"
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        selectedType
                          ? 'border-status-info-fg/25 bg-status-info-bg text-status-info-fg'
                          : 'border-border-subtle bg-surface-card'
                      }`}
                    >
                      {selectedType ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                    </span>
                  </button>
                </div>

                {/* 2. Bedroom count tile + Change button */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-ui-title font-medium text-earth">
                      2. Choose the number of bedrooms
                    </span>
                    {selectedBedroom ? (
                      <button
                        type="button"
                        onClick={() => openPickerModal('bedrooms')}
                        className="shrink-0 rounded-full border border-border-subtle bg-surface-card px-3.5 py-1.5 text-body-2 font-medium text-earth shadow-sm transition-colors hover:border-earth/45 hover:bg-surface-hover"
                      >
                        Change
                      </button>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    onClick={() => openPickerModal('bedrooms')}
                    className={`group relative flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition-all sm:p-5 ${
                      selectedBedroom
                        ? 'border-border-subtle bg-surface-card text-earth shadow-sm hover:border-earth/30 hover:shadow-md'
                        : 'border-dashed border-earth/25 bg-surface-muted/45 text-earth hover:border-earth/45 hover:bg-surface-hover'
                    }`}
                  >
                    <div className={selectedBedroom ? '' : 'opacity-60'}>
                      <BedroomIllustration active={false} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="font-sans text-subtitle font-semibold text-earth">
                        {selectedBedroom
                          ? selectedBedroom.label
                          : 'Click here to select number of bedrooms'}
                      </p>
                      <p className="mt-1 text-body-2 leading-snug text-earth/70">
                        {selectedBedroom
                          ? selectedBedroom.description
                          : 'Pick studio or the number of private bedrooms available to guests'}
                      </p>
                    </div>

                    <span
                      aria-hidden="true"
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        selectedBedroom
                          ? 'border-status-info-fg/25 bg-status-info-bg text-status-info-fg'
                          : 'border-border-subtle bg-surface-card'
                      }`}
                    >
                      {selectedBedroom ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                    </span>
                  </button>
                </div>
              </div>
            ) : null}

            {page === 'location' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor={townInputId} className="mb-1.5 block text-caption font-medium text-earth/75">
                      Town or city
                    </label>
                    <input
                      id={townInputId}
                      type="text"
                      value={draft.town}
                      onChange={(e) =>
                        updateDraft((prev) => ({ ...prev, town: e.target.value }))
                      }
                      placeholder="e.g. Takoradi"
                      className="min-h-touch w-full rounded-2xl border border-border-subtle bg-surface-card px-4 py-2.5 text-body-2 text-earth focus:border-status-info-border focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor={areaSelectId} className="mb-1.5 block text-caption font-medium text-earth/75">
                      Neighbourhood / Area
                    </label>
                    <select
                      id={areaSelectId}
                      value={draft.areaId}
                      onChange={(e) =>
                        updateDraft((prev) => ({ ...prev, areaId: e.target.value }))
                      }
                      className="min-h-touch w-full rounded-2xl border border-border-subtle bg-surface-card px-3.5 py-2.5 text-body-2 text-earth focus:border-status-info-border focus:outline-none"
                    >
                      <option value="">Select an area</option>
                      {(reference?.areas ?? []).map((area) => (
                        <option key={area.id} value={area.id}>
                          {area.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor={addressInputId} className="mb-1.5 block text-caption font-medium text-earth/75">
                    Street address or landmark
                  </label>
                  <input
                    id={addressInputId}
                    type="text"
                    value={draft.address}
                    onChange={(e) =>
                      updateDraft((prev) => ({ ...prev, address: e.target.value }))
                    }
                    placeholder="e.g. 12 Beach Road, near Atlantic Hotel"
                    className="min-h-touch w-full rounded-2xl border border-border-subtle bg-surface-card px-4 py-2.5 text-body-2 text-earth focus:border-status-info-border focus:outline-none"
                  />
                </div>
              </div>
            ) : null}

            {page === 'settings' ? (
              <div className="space-y-4">
                <div>
                  <label htmlFor={descInputId} className="mb-1.5 block text-caption font-medium text-earth/75">
                    Description
                  </label>
                  <textarea
                    id={descInputId}
                    rows={3}
                    value={draft.description}
                    onChange={(e) =>
                      updateDraft((prev) => ({ ...prev, description: e.target.value }))
                    }
                    placeholder="Tell guests what makes your place special"
                    className="w-full rounded-2xl border border-border-subtle bg-surface-card px-4 py-3 text-body-2 text-earth focus:border-status-info-border focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor={checkinId} className="mb-1.5 block text-caption font-medium text-earth/75">
                      Check-in
                    </label>
                    <input
                      id={checkinId}
                      type="time"
                      value={draft.checkin}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          checkin: e.target.value || prev.checkin,
                        }))
                      }
                      className="min-h-touch w-full rounded-2xl border border-border-subtle bg-surface-card px-3.5 py-2 text-body-2 text-earth focus:border-status-info-border focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor={checkoutId} className="mb-1.5 block text-caption font-medium text-earth/75">
                      Check-out
                    </label>
                    <input
                      id={checkoutId}
                      type="time"
                      value={draft.checkout}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          checkout: e.target.value || prev.checkout,
                        }))
                      }
                      className="min-h-touch w-full rounded-2xl border border-border-subtle bg-surface-card px-3.5 py-2 text-body-2 text-earth focus:border-status-info-border focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <span className="mb-2 block text-caption font-medium text-earth/75">
                    House rules
                  </span>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {QUICK_RULES.map((rule) => {
                      const isSelected = draft.rules.includes(rule);
                      return (
                        <button
                          key={rule}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              rules: prev.rules.includes(rule)
                                ? prev.rules.filter((r) => r !== rule)
                                : [...prev.rules, rule],
                            }))
                          }
                          className={`flex items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left text-caption font-medium transition-all ${
                            isSelected
                              ? 'border-status-info-border bg-status-info-border text-earth shadow-md'
                              : 'border-border-subtle bg-surface-card text-earth shadow-sm hover:border-status-info-border/80'
                          }`}
                        >
                          <span className="truncate">{rule}</span>
                          <span
                            aria-hidden="true"
                            className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                              isSelected
                                ? 'border-earth bg-earth text-on-brand'
                                : 'border-border-subtle bg-surface-card'
                            }`}
                          >
                            {isSelected ? <Check className="h-2.5 w-2.5" aria-hidden="true" /> : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label htmlFor={customRulesId} className="mb-1.5 block text-caption font-medium text-earth/75">
                    Additional notes (optional)
                  </label>
                  <input
                    id={customRulesId}
                    type="text"
                    value={draft.houseRules}
                    onChange={(e) =>
                      updateDraft((prev) => ({ ...prev, houseRules: e.target.value }))
                    }
                    placeholder="e.g. Gate closes at midnight"
                    className="min-h-touch w-full rounded-2xl border border-border-subtle bg-surface-card px-4 py-2 text-body-2 text-earth focus:border-status-info-border focus:outline-none"
                  />
                </div>
              </div>
            ) : null}

            {page === 'rooms' ? (
              <div className="space-y-4">
                <form onSubmit={(e) => void handleAddUnit(e)} noValidate className="space-y-3">
                  {unitError ? <InlineError id="setup-unit-error" message={unitError} /> : null}

                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                    <input
                      id={unitNameId}
                      type="text"
                      aria-label="Room name"
                      placeholder="Room name"
                      value={unitName}
                      onChange={(e) => setUnitName(e.target.value)}
                      className="min-h-touch w-full flex-1 rounded-2xl border border-border-subtle bg-surface-card px-3.5 py-2 text-body-2 text-earth"
                    />
                    <input
                      id={unitPriceId}
                      type="text"
                      inputMode="decimal"
                      aria-label="Nightly rate in GH₵"
                      placeholder="GH₵ / night"
                      value={unitPriceCedis}
                      onChange={(e) => setUnitPriceCedis(e.target.value)}
                      className="min-h-touch w-full rounded-2xl border border-border-subtle bg-surface-card px-3.5 py-2 text-body-2 text-earth sm:w-32"
                    />
                    <button
                      type="submit"
                      disabled={addingUnit}
                      className="inline-flex min-h-touch shrink-0 items-center justify-center gap-1 rounded-2xl bg-status-info-fg px-4 py-2 text-caption font-semibold text-on-brand shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>{addingUnit ? 'Adding…' : 'Add'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor={unitGuestsId} className="mb-1 block text-micro font-medium text-earth/65">
                        Max guests
                      </label>
                      <input
                        id={unitGuestsId}
                        type="number"
                        min={1}
                        value={unitMaxGuests}
                        onChange={(e) => setUnitMaxGuests(e.target.value)}
                        className="min-h-touch w-full rounded-xl border border-border-subtle bg-surface-card px-3 py-1.5 text-caption text-earth"
                      />
                    </div>
                    <div>
                      <label htmlFor={unitQtyId} className="mb-1 block text-micro font-medium text-earth/65">
                        Room count
                      </label>
                      <input
                        id={unitQtyId}
                        type="number"
                        min={1}
                        value={unitQuantity}
                        onChange={(e) => setUnitQuantity(e.target.value)}
                        className="min-h-touch w-full rounded-xl border border-border-subtle bg-surface-card px-3 py-1.5 text-caption text-earth"
                      />
                    </div>
                  </div>
                </form>

                {remoteUnits.length > 0 || draft.pendingUnits.length > 0 ? (
                  <ul className="space-y-2">
                    {remoteUnits.map((unit) => (
                      <li
                        key={unit.id}
                        className="flex items-center justify-between gap-3 rounded-2xl bg-ivory px-4 py-3 text-body-2"
                      >
                        <span className="flex min-w-0 items-center gap-2 truncate">
                          <span className="truncate font-medium text-earth">{unit.name}</span>
                          <span className="inline-flex shrink-0 items-center gap-1 text-micro text-earth/60">
                            <Users className="h-3 w-3" aria-hidden="true" />
                            {unit.maxGuests}
                          </span>
                          <span className="shrink-0 font-semibold text-olive">
                            {formatGhsPesewas(unit.nightlyRatePesewas)}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleRemoveRemoteUnit(unit)}
                          className="text-caption font-medium text-status-error-fg hover:underline"
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                    {draft.pendingUnits.map((pending) => (
                      <li
                        key={pending.localId}
                        className="flex items-center justify-between gap-3 rounded-2xl bg-ivory px-4 py-3 text-body-2"
                      >
                        <span className="flex min-w-0 items-center gap-2 truncate">
                          <span className="truncate font-medium text-earth">{pending.name}</span>
                          <span className="inline-flex shrink-0 items-center gap-1 text-micro text-earth/60">
                            <Users className="h-3 w-3" aria-hidden="true" />
                            {pending.maxGuests}
                          </span>
                          <span className="shrink-0 font-semibold text-olive">
                            {formatGhsPesewas(pending.nightlyRatePesewas)}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemovePendingUnit(pending.localId)}
                          className="text-caption font-medium text-status-error-fg hover:underline"
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}

            {page === 'photos' ? (
              !isDone.name ? (
                <div className="rounded-3xl border border-border-subtle bg-ivory p-5">
                  <p className="mb-3.5 text-body-2 text-earth/80">
                    Enter a property name in Step 1 before uploading property photos.
                  </p>
                  <button
                    type="button"
                    onClick={() => goToPage('name')}
                    className="inline-flex min-h-touch items-center gap-2 rounded-2xl bg-status-info-fg px-5 py-2.5 text-caption font-semibold text-on-brand shadow-sm transition-opacity hover:opacity-90"
                  >
                    <span>Go to property name</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ) : draft.remotePropertyId ? (
                <PhotoUploader
                  ownerId={draft.remotePropertyId}
                  photos={managedPhotos}
                  onChange={(next) => void handlePhotosChange(next)}
                />
              ) : (
                <div className="rounded-3xl border border-border-subtle bg-ivory p-5">
                  <p className="mb-3.5 text-body-2 text-earth/80">
                    Save your current draft first so uploaded photos attach directly to this property.
                  </p>
                  <button
                    type="button"
                    disabled={enablingPhotos}
                    onClick={() => void handleEnablePhotos()}
                    className="inline-flex min-h-touch items-center gap-2 rounded-2xl bg-status-info-fg px-5 py-2.5 text-caption font-semibold text-on-brand shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    <span>{enablingPhotos ? 'Preparing…' : 'Enable photo uploads'}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )
            ) : null}

            {page === 'review' ? (
              <div className="space-y-4">
                {!isOwnerVerified ? (
                  <div
                    role="status"
                    className="rounded-2xl border border-status-warning-border bg-status-warning-bg p-4 text-caption text-status-warning-fg"
                  >
                    Owner verification is required before publishing live. You can finish saving your property now and verify anytime under Team &amp; Org.
                  </div>
                ) : allReadyForSubmission ? (
                  <div className="rounded-2xl border border-status-success-border bg-status-success-bg p-4 text-caption font-medium text-status-success-fg">
                    Every section is complete and your owner account is verified. Submit when ready to queue for review.
                  </div>
                ) : (
                  <div className="rounded-2xl border border-border-subtle bg-ivory p-4 text-caption text-earth/80">
                    Review your roadmap entries on the right, or click any step to update details before finishing.
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </main>

        {/* Bottom Scoped Progress Bar + Continue CTA (matches prototype) */}
        <footer className="mx-auto flex w-full max-w-md items-center justify-between gap-4 pt-4">
          <div className="flex items-center gap-3">
            {/* One horizontal bar per sub-step inside the active major step */}
            {group.map((id, i) => (
              <span
                key={id}
                className={`h-1.5 w-12 rounded-full transition-colors duration-slow ${
                  i <= group.indexOf(page) ? 'bg-status-info-fg' : 'bg-roadmap-ring'
                }`}
              />
            ))}
            <button
              type="button"
              disabled={at === 0}
              onClick={() => goToPage(ORDER[at - 1])}
              className="text-body-2 font-medium text-earth/65 transition-colors hover:text-earth disabled:cursor-default disabled:opacity-40"
            >
              Back
            </button>
          </div>

          {!last ? (
            <button
              type="button"
              onClick={() => goToPage(ORDER[at + 1])}
              className="inline-flex min-h-touch items-center justify-center rounded-2xl bg-status-info-fg px-6 py-2.5 text-body-2 font-medium text-on-brand shadow-sm transition-all hover:opacity-90 active:scale-95"
            >
              Continue
            </button>
          ) : (
            <button
              type="button"
              disabled={finishing}
              aria-busy={finishing}
              onClick={() =>
                void handleCompleteJourney(
                  Boolean(isOwnerVerified && allReadyForSubmission && canSubmit),
                )
              }
              className="inline-flex min-h-touch items-center gap-2 rounded-2xl bg-status-info-fg px-6 py-2.5 text-body-2 font-medium text-on-brand shadow-sm transition-all hover:opacity-90 active:scale-95 disabled:opacity-50"
            >
              {isOwnerVerified && allReadyForSubmission && canSubmit ? (
                <>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>{finishing ? 'Submitting…' : 'Submit'}</span>
                </>
              ) : (
                <span>{finishing ? 'Saving…' : 'Finish setup'}</span>
              )}
            </button>
          )}
        </footer>
      </div>

      {/* Right Pastel-Blue Panel: Top-Right Discard + Continue Later & Curved Roadmap Card */}
      <aside
        aria-label="Property setup roadmap"
        className="fs-roadmap-panel relative flex min-h-screen flex-col items-center justify-center px-6 py-24 sm:px-10 lg:px-12"
      >
        <div className="hidden items-center gap-2.5 lg:absolute lg:right-9 lg:top-8 lg:flex">
          {confirmDiscard ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={discarding}
                aria-busy={discarding}
                onClick={() => void handleDiscardSetup()}
                className="inline-flex min-h-touch items-center gap-1.5 rounded-2xl border border-status-error-border bg-status-error-bg px-4 py-2 text-body-2 font-medium text-status-error-fg shadow-sm transition-colors hover:bg-surface-card disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{discarding ? 'Discarding…' : 'Confirm discard'}</span>
              </button>
              <button
                type="button"
                disabled={discarding}
                onClick={() => setConfirmDiscard(false)}
                className="inline-flex min-h-touch items-center rounded-2xl bg-surface-card px-4 py-2 text-body-2 font-medium text-earth shadow-sm hover:bg-surface-hover"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDiscard(true)}
              className="inline-flex min-h-touch items-center justify-center rounded-2xl bg-surface-card px-5 py-2 text-body-2 font-medium text-earth shadow-sm transition-colors hover:bg-status-error-bg hover:text-status-error-fg"
            >
              Discard setup
            </button>
          )}

          <button
            type="button"
            disabled={savingLater || finishing}
            aria-busy={savingLater}
            onClick={() => void handleContinueLater()}
            className="inline-flex min-h-touch items-center justify-center rounded-2xl bg-status-info-fg px-5 py-2 text-body-2 font-medium text-on-brand shadow-sm transition-all hover:opacity-90 active:scale-95 disabled:opacity-50"
          >
            {savingLater ? 'Saving…' : 'Continue later'}
          </button>
        </div>

        {/* Fixed-Height Curved-Hook Roadmap Card with Auto-Hiding Thin Scrollbar */}
        <div className="fs-roadmap-card w-full max-w-md bg-surface-card py-4 pl-2 pr-2 shadow-roadmap">
          <div
            onScroll={handleRoadmapScroll}
            className={`fs-roadmap-scroll px-5 py-4 sm:px-6 sm:py-5 ${
              roadmapScrolling ? 'is-scrolling' : ''
            }`}
          >
          {STEPS.map((step, i) => {
            const cur = i === currentMajorIdx;
            const doneCount = step.subs.filter((s) => isDone[s.id]).length;
            const tail = step.subs.length === 0 && i === STEPS.length - 1;

            return (
              <section
                key={step.id}
                className={`fs-rm-step ${cur ? 'is-current' : ''} ${
                  stepComplete[i] ? 'is-complete' : ''
                }`}
              >
                <div className="fs-rm-hd">
                  <svg
                    className={`fs-rm-hook ${tail ? 'is-tail' : ''}`}
                    viewBox={`0 0 64 ${tail ? 52 : 68}`}
                    aria-hidden="true"
                  >
                    <path
                      d={`${
                        i === 0 ? 'M32 16' : 'M32 0V16'
                      }H18Q8 16 8 26V42Q8 52 18 52H32${tail ? '' : 'V68'}`}
                    />
                  </svg>
                  <div className="fs-rm-hdtext">
                    <button
                      type="button"
                      onClick={() => goToPage(pagesOf(step)[0])}
                      className={`block cursor-pointer text-left text-subtitle font-semibold leading-8 transition-colors ${
                        cur || stepComplete[i] ? 'text-earth' : 'text-earth/60 hover:text-earth'
                      }`}
                    >
                      {step.title}
                    </button>
                    <p className="text-caption text-earth/55">
                      {step.subs.length > 0
                        ? `${doneCount} of ${step.subs.length} steps completed`
                        : step.text}
                    </p>
                  </div>
                </div>

                {step.subs.length > 0 ? (
                  <ul className="fs-rm-subs">
                    {step.subs.map((sub) => {
                      const val = roadmapValues[sub.id];
                      const hasValue = val.text.length > 0 || val.list.length > 0;
                      const subDone = isDone[sub.id];
                      const subCurrent = sub.id === page;

                      return (
                        <li key={sub.id} className={subDone ? 'is-done' : ''}>
                          <button
                            type="button"
                            onClick={() => goToPage(sub.id)}
                            className={`fs-rm-sub ${subDone ? 'is-done' : ''} ${
                              subCurrent ? 'is-current' : ''
                            }`}
                          >
                            <span
                              className={`fs-rm-dot ${
                                subCurrent && !subDone ? 'ring-4 ring-roadmap-ring' : ''
                              }`}
                            >
                              {subDone ? (
                                <Check
                                  className="h-3.5 w-3.5"
                                  weight="bold"
                                  aria-hidden="true"
                                />
                              ) : null}
                            </span>

                            <span className="fs-rm-row">
                              <span
                                className={`font-medium ${
                                  subDone || subCurrent ? 'text-earth' : 'text-earth/65'
                                }`}
                              >
                                {sub.label}
                              </span>
                              {!hasValue ? (
                                <span className="text-micro font-normal text-earth/45">
                                  {sub.hint}
                                </span>
                              ) : null}
                            </span>

                            {hasValue ? (
                              <span className="fs-rm-val text-caption font-normal leading-relaxed text-earth/75">
                                {val.text.map((line, lineIdx) => (
                                  <span key={lineIdx} className="block truncate">
                                    {line}
                                  </span>
                                ))}
                                {val.list.length > 0 ? (
                                  <ul className="mt-0.5 list-none p-0">
                                    {val.list.map((item, itemIdx) => (
                                      <li key={itemIdx} className="fs-rm-val-bullet">
                                        {item}
                                      </li>
                                    ))}
                                  </ul>
                                ) : null}
                              </span>
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </section>
            );
          })}
          </div>
        </div>
      </aside>

      {/* Accommodation Type / Bedroom Count Selection Popup Modal */}
      {activePicker ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="property-picker-dialog-title"
          onClick={() => closePickerModal()}
          className={`fs-modal-backdrop fixed inset-0 z-top flex items-center justify-center bg-earth/45 p-3 backdrop-blur sm:p-4 ${
            closingPicker ? 'is-closing' : ''
          }`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`fs-modal-panel relative flex max-h-full w-full max-w-sm flex-col overflow-hidden rounded-3xl border border-border-subtle bg-ivory p-4 text-earth shadow-2xl sm:max-w-2xl sm:p-6 ${
              closingPicker ? 'is-closing' : ''
            }`}
          >
            <button
              type="button"
              onClick={() => closePickerModal()}
              aria-label="Close selection dialog"
              className="absolute right-3.5 top-3.5 inline-flex h-7 w-7 items-center justify-center rounded-full border border-border-subtle bg-surface-card text-earth/75 transition-colors hover:border-earth hover:bg-surface-hover hover:text-earth"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <div className="px-6 pt-1 text-center">
              <h2
                id="property-picker-dialog-title"
                className="font-sans text-subtitle font-medium tracking-normal text-earth sm:text-heading-5"
              >
                {activePicker === 'type'
                  ? 'Select accommodation type'
                  : 'Select number of bedrooms'}
              </h2>
              <p className="mt-1 text-caption text-earth/65 sm:text-body-2">
                {activePicker === 'type'
                  ? 'Choose the type of stay that best matches your property.'
                  : 'Choose how many private bedrooms guests will have access to.'}
              </p>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
              {activePicker === 'type'
                ? (reference?.accommodationTypes ?? []).map((type) => {
                    const isSelected = draft.accommodationTypeCode === type.code;
                    return (
                      <button
                        key={type.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          updateDraft((prev) => ({
                            ...prev,
                            accommodationTypeCode: type.code,
                          }));
                          closePickerModal();
                        }}
                        className={`group relative flex items-center gap-3.5 rounded-2xl border p-4 text-left transition-all ${
                          isSelected
                            ? 'border-status-info-fg bg-status-info-bg text-earth shadow-sm'
                            : 'border-border-subtle bg-surface-card text-earth shadow-sm hover:border-earth/35 hover:shadow-md'
                        }`}
                      >
                        <AccommodationCardIllustration code={type.code} active={false} />

                        <div className="min-w-0 flex-1">
                          <p className="font-sans text-ui-title font-semibold text-earth">
                            {type.name}
                          </p>
                          <p className="mt-1 text-body-2 leading-snug text-earth/70">
                            {getAccommodationHint(type.code)}
                          </p>
                        </div>

                        <span
                          aria-hidden="true"
                          className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                            isSelected
                              ? 'border-status-info-fg bg-status-info-fg text-on-brand'
                              : 'border-border-subtle bg-surface-card'
                          }`}
                        >
                          {isSelected ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
                        </span>
                      </button>
                    );
                  })
                : BEDROOM_OPTIONS.map((opt) => {
                    const isSelected = draft.bedrooms === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          updateDraft((prev) => ({
                            ...prev,
                            bedrooms: opt.value,
                          }));
                          closePickerModal();
                        }}
                        className={`group relative flex items-center gap-3.5 rounded-2xl border p-4 text-left transition-all ${
                          isSelected
                            ? 'border-status-info-fg bg-status-info-bg text-earth shadow-sm'
                            : 'border-border-subtle bg-surface-card text-earth shadow-sm hover:border-earth/35 hover:shadow-md'
                        }`}
                      >
                        <BedroomIllustration active={false} />

                        <div className="min-w-0 flex-1">
                          <p className="font-sans text-ui-title font-semibold text-earth">
                            {opt.label}
                          </p>
                          <p className="mt-1 text-body-2 leading-snug text-earth/70">
                            {opt.description}
                          </p>
                        </div>

                        <span
                          aria-hidden="true"
                          className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                            isSelected
                              ? 'border-status-info-fg bg-status-info-fg text-on-brand'
                              : 'border-border-subtle bg-surface-card'
                          }`}
                        >
                          {isSelected ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
                        </span>
                      </button>
                    );
                  })}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

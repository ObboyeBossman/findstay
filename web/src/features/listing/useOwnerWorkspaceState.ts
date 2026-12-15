import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarDays,
  Home,
  ShieldCheck,
  type LucideIcon,
} from '../../components/icons';
import { invalidateCache, readCache, writeCache } from '../../lib/resourceCache';
import { useAuth } from '../identity';
import { fetchOwnerOrganization, type OrganizationProfile } from '../organization';
import {
  fetchOwnerVerificationStatus,
  type OwnerVerificationStatusResponse,
} from '../verification';
import { fetchOwnerProperties } from './api';
import {
  hasLocalDraftContent,
  useLocalPropertyDraft,
  type LocalPropertySetupDraft,
} from './propertySetupDraft';
import type { PropertyListItemResponse } from './types';

export interface OwnerSetupStep {
  label: string;
  description: string;
  icon: LucideIcon;
  done: boolean;
  to: string;
  cta: string;
}

export interface OwnerWorkspaceState {
  loading: boolean;
  error: string | null;
  org: OrganizationProfile | null;
  verificationStatus: string;
  isVerified: boolean;
  properties: PropertyListItemResponse[];
  draftProperty: PropertyListItemResponse | null;
  localDraft: LocalPropertySetupDraft | null;
  hasOngoingPropertySetup: boolean;
  activeCount: number;
  reviewCount: number;
  totalUnits: number;
  checklist: OwnerSetupStep[];
  completedSteps: number;
  totalSteps: number;
  hasIncompleteListingOrSetup: boolean;
  completeListingHref: string;
  refresh: () => void;
}

interface CachedOwnerWorkspace {
  org: OrganizationProfile | null;
  verification: OwnerVerificationStatusResponse | null;
  properties: PropertyListItemResponse[];
}

/**
 * Shared live Owner workspace & onboarding checklist state used by both `PortalShell`
 * (top-right `Complete your listing · X/4` vs `New listing` CTA) and `OwnerAreaPage`.
 */
export function useOwnerWorkspaceState(enabled = true): OwnerWorkspaceState {
  const { session, hasPermission } = useAuth();
  const accessToken = session?.access_token ?? '';
  const userId = session?.user.id ?? 'anon';
  const cacheKey = `owner:workspace:${userId}`;
  const localDraft = useLocalPropertyDraft(session?.user.id);

  const canManageOrg = hasPermission('org.staff.manage');
  const canVerify = hasPermission('verification.read');

  const initialCached = enabled ? readCache<CachedOwnerWorkspace>(cacheKey) : null;
  const [org, setOrg] = useState<OrganizationProfile | null>(() => initialCached?.org ?? null);
  const [verification, setVerification] = useState<OwnerVerificationStatusResponse | null>(
    () => initialCached?.verification ?? null,
  );
  const [properties, setProperties] = useState<PropertyListItemResponse[]>(
    () => initialCached?.properties ?? [],
  );
  const [loading, setLoading] = useState(Boolean(enabled && accessToken && !initialCached));
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const refresh = useCallback(() => {
    invalidateCache('owner:workspace:');
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!enabled || !accessToken) {
      setLoading(false);
      return;
    }

    const cached = readCache<CachedOwnerWorkspace>(cacheKey);
    if (cached && reloadTick === 0) {
      setOrg(cached.org);
      setVerification(cached.verification);
      setProperties(cached.properties);
      setError(null);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    Promise.allSettled([
      fetchOwnerOrganization(accessToken),
      canVerify ? fetchOwnerVerificationStatus(accessToken) : Promise.resolve(null),
      fetchOwnerProperties(accessToken),
    ])
      .then(([orgRes, verRes, propRes]) => {
        if (!active) return;
        const nextOrg = orgRes.status === 'fulfilled' ? orgRes.value : null;
        const nextVer = verRes.status === 'fulfilled' && verRes.value ? verRes.value : null;
        if (nextOrg) setOrg(nextOrg);
        if (nextVer) setVerification(nextVer);
        if (propRes.status === 'fulfilled') {
          setProperties(propRes.value);
          writeCache<CachedOwnerWorkspace>(cacheKey, {
            org: nextOrg,
            verification: nextVer,
            properties: propRes.value,
          });
        } else {
          setError('Unable to load your owner summary right now.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [accessToken, cacheKey, canVerify, enabled, reloadTick]);

  const activeCount = useMemo(
    () => properties.filter((p) => p.status === 'ACTIVE').length,
    [properties],
  );

  const reviewCount = useMemo(
    () =>
      properties.filter(
        (p) => p.status === 'PENDING_REVIEW' || p.status === 'CORRECTIONS_REQUESTED',
      ).length,
    [properties],
  );

  const totalUnits = useMemo(
    () => properties.reduce((sum, p) => sum + p.unitCount, 0),
    [properties],
  );

  const draftProperty = useMemo(
    () =>
      properties.find(
        (p) => p.status === 'DRAFT' || p.status === 'CORRECTIONS_REQUESTED',
      ) ?? null,
    [properties],
  );

  const verificationStatus =
    verification?.organizationVerificationStatus ?? org?.verificationStatus ?? 'NOT_SUBMITTED';
  const isVerified = verificationStatus === 'APPROVED';

  const checklist = useMemo<OwnerSetupStep[]>(() => {
    const steps: Array<OwnerSetupStep & { visible: boolean }> = [
      {
        label: 'Company Profile',
        description: 'Add your business name and owner profile.',
        icon: Building2,
        done: Boolean(org?.displayName),
        to: '/owner/org',
        visible: canManageOrg,
        cta: 'Company settings',
      },
      {
        label: 'Owner Verification',
        description: 'Submit Ghana Card, ownership proof & GTA check.',
        icon: ShieldCheck,
        done: isVerified,
        to: '/owner/org?tab=verification',
        visible: canVerify,
        cta:
          verificationStatus === 'PENDING'
            ? 'View status'
            : isVerified
              ? 'Verified'
              : 'Verify now',
      },
      {
        label: 'Add a Property',
        description: 'Add rooms, nightly GH₵ rates & photos.',
        icon: Home,
        done: properties.some((p) => p.status !== 'DRAFT' || p.readyToSubmit),
        to: '/owner/listings/setup',
        visible: true,
        cta:
          Boolean(draftProperty) || hasLocalDraftContent(localDraft)
            ? 'Complete setup'
            : properties.length > 0
              ? 'View stay'
              : 'Add property',
      },
      {
        label: 'Booking Calendar',
        description: 'Keep open dates and blocks up to date.',
        icon: CalendarDays,
        done: activeCount > 0,
        to: '/owner/calendar',
        visible: true,
        cta: 'Open calendar',
      },
    ];
    return steps.filter((s) => s.visible).map(({ visible: _v, ...rest }) => rest);
  }, [
    activeCount,
    canManageOrg,
    canVerify,
    draftProperty,
    isVerified,
    localDraft,
    org?.displayName,
    properties,
    verificationStatus,
  ]);

  const hasOngoingPropertySetup =
    Boolean(draftProperty) || hasLocalDraftContent(localDraft);

  const completedSteps = useMemo(
    () => checklist.filter((step) => step.done).length,
    [checklist],
  );
  const totalSteps = checklist.length;

  const completeListingHref = useMemo(() => {
    if (hasOngoingPropertySetup) return '/owner/listings/setup';
    const nextIncomplete = checklist.find((step) => !step.done);
    return nextIncomplete?.to ?? '/owner/listings';
  }, [checklist, hasOngoingPropertySetup]);

  const hasIncompleteListingOrSetup =
    hasOngoingPropertySetup || completedSteps < totalSteps || activeCount === 0;

  return {
    loading,
    error,
    org,
    verificationStatus,
    isVerified,
    properties,
    draftProperty,
    localDraft,
    hasOngoingPropertySetup,
    activeCount,
    reviewCount,
    totalUnits,
    checklist,
    completedSteps,
    totalSteps,
    hasIncompleteListingOrSetup,
    completeListingHref,
    refresh,
  };
}

import React, { useCallback, useEffect, useState } from 'react';
import {
  BadgeCheck,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Inbox,
  RefreshCw,
  Send,
  Suitcase,
  Trash2,
  UsersThree,
  X,
} from '../../components/icons';
import { useSearchParams } from 'react-router-dom';
import { OwnerOrgSkeleton } from '../../components/PortalShimmers';
import { usePortalSubnav, type PortalSubnavAttentionTone } from '../../components/portalSubnavStore';
import { useRouteLoadingGate } from '../../components/routeLoaderStore';
import { StatusBadge, type StatusBadgeVariant } from '../../components/StatusBadge';
import {
  FormField,
  InlineError,
  useToast,
} from '../../components/ui';
import { ApiClientError } from '../../lib/api';
import { invalidateCache, readCache, writeCache } from '../../lib/resourceCache';
import { PermissionGate, useAuth } from '../identity';
import { OwnerVerificationPage } from '../verification/OwnerVerificationPage';
import {
  createStaffInvitation,
  fetchOwnerInvitations,
  fetchOwnerMembers,
  fetchOwnerOrganization,
  formatAccraDateTime,
  parsePropertyIdList,
  revokeStaffInvitation,
  updateOwnerOrganization,
  updateStaffPermissions,
} from './api';
import type {
  CreatedStaffInvitation,
  InvitationStatus,
  OrganizationProfile,
  StaffInvitation,
  StaffMember,
  VerificationStatus,
} from './types';

const GHANA_E164 = /^\+233\d{9}$/;

function normalizeGhanaPhone(raw: string): string {
  const cleaned = raw.replace(/[\s\-()]/g, '').trim();
  if (!cleaned) return '';
  if (/^0\d{9}$/.test(cleaned)) {
    return `+233${cleaned.slice(1)}`;
  }
  if (/^233\d{9}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  return cleaned;
}

function formatGhanaPhoneDisplay(raw: string): string {
  const normalized = normalizeGhanaPhone(raw);
  if (GHANA_E164.test(normalized)) {
    const local = normalized.slice(4);
    return `+233 ${local.slice(0, 2)} ${local.slice(2, 5)} ${local.slice(5)}`;
  }
  return raw;
}

function verificationSubnavAttention(
  status: VerificationStatus | undefined,
): PortalSubnavAttentionTone | undefined {
  if (!status || status === 'APPROVED') return undefined;
  switch (status) {
    case 'NOT_SUBMITTED':
      return 'warning';
    case 'PARTIALLY_REJECTED':
    case 'REJECTED':
      return 'error';
    case 'PENDING':
      return 'info';
  }
}

function invitationBadge(status: InvitationStatus): {
  variant: StatusBadgeVariant;
  label: string;
} {
  switch (status) {
    case 'PENDING':
      return { variant: 'warning', label: 'Pending Acceptance' };
    case 'ACCEPTED':
      return { variant: 'success', label: 'Accepted' };
    case 'EXPIRED':
      return { variant: 'error', label: 'Expired' };
    case 'REVOKED':
      return { variant: 'info', label: 'Revoked' };
  }
}

function shortId(uuid: string): string {
  return `${uuid.slice(0, 8)}…`;
}

/**
 * SCR-08: Company & Staff Management (`/owner/org`) — S1-07-T6.
 * Implements Company Profile editing, Staff Invitations (with one-time shareable
 * acceptance link), Active Team Members, and per-property permission grant/revoke.
 */
interface CachedOwnerOrg {
  org: OrganizationProfile;
  members: StaffMember[];
  invitations: StaffInvitation[];
}

export const OwnerOrganizationPage: React.FC = () => {
  const { session, hasPermission } = useAuth();
  const { showToast } = useToast();
  const token = session?.access_token ?? '';
  const cacheKey = `owner:org:${session?.user.id ?? 'anon'}`;
  const initialCached = readCache<CachedOwnerOrg>(cacheKey);
  const canEditOrg = hasPermission('org.write');
  const canManageStaff = hasPermission('org.staff.manage');
  const canViewVerification = hasPermission('verification.read');
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const activeSection: 'business' | 'members' | 'verification' =
    requestedTab === 'verification' && canViewVerification
      ? 'verification'
      : requestedTab === 'members'
        ? 'members'
        : 'business';

  const [loading, setLoading] = useState(!initialCached && Boolean(token));
  const [loadError, setLoadError] = useState<string | null>(null);

  const [org, setOrg] = useState<OrganizationProfile | null>(() => initialCached?.org ?? null);
  const [members, setMembers] = useState<StaffMember[]>(() => initialCached?.members ?? []);
  const [invitations, setInvitations] = useState<StaffInvitation[]>(
    () => initialCached?.invitations ?? [],
  );

  const verificationAttention = verificationSubnavAttention(org?.verificationStatus);

  const subnavItems = [
    { id: 'business', label: 'Business', icon: Suitcase },
    { id: 'members', label: 'Team Members', icon: UsersThree },
    ...(canViewVerification
      ? [
          {
            id: 'verification',
            label: 'Verification',
            icon: BadgeCheck,
            attention: verificationAttention,
          },
        ]
      : []),
  ];

  usePortalSubnav({
    ariaLabel: 'Business, team members, and verification sections',
    items: subnavItems,
    activeId: activeSection,
    onSelect: (id) =>
      setSearchParams(
        id === 'business' ? {} : { tab: id },
        { replace: true },
      ),
  });

  // Company profile form
  const [name, setName] = useState(() => initialCached?.org.name ?? '');
  const [displayName, setDisplayName] = useState(() => initialCached?.org.displayName ?? '');
  const [contactEmail, setContactEmail] = useState(() => initialCached?.org.contactEmail ?? '');
  const [contactPhone, setContactPhone] = useState(() =>
    formatGhanaPhoneDisplay(initialCached?.org.contactPhone ?? ''),
  );
  const [orgFormError, setOrgFormError] = useState<string | null>(null);
  const [savingOrg, setSavingOrg] = useState(false);

  // Invite staff form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [sendingInvite, setSendingInvite] = useState(false);
  const [latestCreatedInvite, setLatestCreatedInvite] =
    useState<CreatedStaffInvitation | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Per-member permission editor
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [memberPropsInput, setMemberPropsInput] = useState('');
  const [memberEditError, setMemberEditError] = useState<string | null>(null);
  const [savingMember, setSavingMember] = useState(false);
  const [revokingInviteId, setRevokingInviteId] = useState<string | null>(null);

  useRouteLoadingGate(loading && activeSection !== 'verification');

  const loadAll = useCallback(
    async (force = false) => {
      if (!token) {
        setLoading(false);
        return;
      }
      if (!force) {
        const cached = readCache<CachedOwnerOrg>(cacheKey);
        if (cached) {
          setOrg(cached.org);
          setName(cached.org.name);
          setDisplayName(cached.org.displayName);
          setContactEmail(cached.org.contactEmail);
          setContactPhone(formatGhanaPhoneDisplay(cached.org.contactPhone ?? ''));
          setMembers(cached.members);
          setInvitations(cached.invitations);
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      setLoadError(null);
      try {
        const [orgData, memberList, inviteList] = await Promise.all([
          fetchOwnerOrganization(token),
          fetchOwnerMembers(token),
          canManageStaff ? fetchOwnerInvitations(token) : Promise.resolve([]),
        ]);
        setOrg(orgData);
        setName(orgData.name);
        setDisplayName(orgData.displayName);
        setContactEmail(orgData.contactEmail);
        setContactPhone(formatGhanaPhoneDisplay(orgData.contactPhone ?? ''));
        setMembers(memberList);
        setInvitations(inviteList);
        writeCache<CachedOwnerOrg>(cacheKey, {
          org: orgData,
          members: memberList,
          invitations: inviteList,
        });
      } catch (err) {
        const msg =
          err instanceof ApiClientError
            ? err.message
            : 'Unable to load your organisation details right now.';
        setLoadError(msg);
      } finally {
        setLoading(false);
      }
    },
    [cacheKey, token, canManageStaff],
  );

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !canEditOrg) return;
    setOrgFormError(null);

    if (!name.trim()) {
      setOrgFormError('Enter your legal or full name.');
      return;
    }
    if (!displayName.trim()) {
      setOrgFormError('Enter a public name shown to guests.');
      return;
    }
    if (!contactEmail.trim() || !contactEmail.includes('@')) {
      setOrgFormError('Enter a valid contact email.');
      return;
    }
    const normalizedPhone = normalizeGhanaPhone(contactPhone);
    if (normalizedPhone && !GHANA_E164.test(normalizedPhone)) {
      setOrgFormError('Enter a valid Ghana phone number (e.g. +233 24 123 4567).');
      return;
    }

    setSavingOrg(true);
    try {
      const updated = await updateOwnerOrganization(token, {
        name: name.trim(),
        displayName: displayName.trim(),
        contactEmail: contactEmail.trim(),
        contactPhone: normalizedPhone || undefined,
      });
      setOrg(updated);
      setContactPhone(formatGhanaPhoneDisplay(updated.contactPhone ?? ''));
      const cached = readCache<CachedOwnerOrg>(cacheKey);
      if (cached) writeCache(cacheKey, { ...cached, org: updated });
      invalidateCache('owner:workspace:');
      invalidateCache('owner:listings:');
      showToast({
        variant: 'success',
        title: 'Owner profile updated',
        message: 'Your owner profile details have been saved.',
      });
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? err.message : 'Could not update owner profile.';
      setOrgFormError(msg);
      showToast({ variant: 'error', title: 'Save failed', message: msg });
    } finally {
      setSavingOrg(false);
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !canManageStaff) return;
    setInviteError(null);

    const trimmedEmail = inviteEmail.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setInviteError('Enter a valid email address.');
      return;
    }

    setSendingInvite(true);
    try {
      const created = await createStaffInvitation(token, trimmedEmail, []);
      setLatestCreatedInvite(created);
      setCopiedLink(false);
      setInviteEmail('');
      const refreshed = await fetchOwnerInvitations(token);
      setInvitations(refreshed);
      invalidateCache('owner:org:');
      showToast({
        variant: 'success',
        title: `Invitation sent to ${created.email}`,
        message: `Valid until ${formatAccraDateTime(created.expiresAt)}.`,
      });
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : 'Unable to send invitation.';
      setInviteError(msg);
      showToast({ variant: 'error', title: 'Invitation failed', message: msg });
    } finally {
      setSendingInvite(false);
    }
  };

  const handleCopyInviteLink = async (acceptToken: string) => {
    const inviteUrl = `${window.location.origin}/owner/invitations/${acceptToken}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      showToast({
        variant: 'success',
        title: 'Invite link copied',
        message: 'Share this link securely with your invited team member.',
      });
    } catch {
      showToast({
        variant: 'info',
        title: 'Copy link manually',
        message: inviteUrl,
      });
    }
  };

  const handleRevokeInvite = async (invitation: StaffInvitation) => {
    if (!token || !canManageStaff) return;
    setRevokingInviteId(invitation.id);
    try {
      await revokeStaffInvitation(token, invitation.id);
      const refreshed = await fetchOwnerInvitations(token);
      setInvitations(refreshed);
      invalidateCache('owner:org:');
      showToast({
        variant: 'info',
        title: 'Invitation revoked',
        message: `${invitation.email} can no longer accept this link.`,
      });
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? err.message : 'Unable to revoke invitation.';
      showToast({ variant: 'error', title: 'Revoke failed', message: msg });
    } finally {
      setRevokingInviteId(null);
    }
  };

  const startEditingMember = (member: StaffMember) => {
    setEditingMemberId(member.userId);
    setMemberPropsInput(member.propertyIds.join(', '));
    setMemberEditError(null);
  };

  const handleSaveMemberPermissions = async (userId: string, propertyIds: string[]) => {
    if (!token || !canManageStaff) return;
    setSavingMember(true);
    setMemberEditError(null);
    try {
      const updated = await updateStaffPermissions(token, userId, propertyIds);
      setMembers((prev) =>
        prev.map((m) => (m.userId === updated.userId ? updated : m)),
      );
      invalidateCache('owner:org:');
      setEditingMemberId(null);
      showToast({
        variant: 'success',
        title:
          propertyIds.length === 0 ? 'All property access revoked' : 'Team member access updated',
        message:
          propertyIds.length === 0
            ? 'This team member no longer has access to any properties.'
            : `Assigned ${propertyIds.length} ${propertyIds.length === 1 ? 'property' : 'properties'}.`,
      });
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? err.message : 'Unable to update team member access.';
      setMemberEditError(msg);
      showToast({ variant: 'error', title: 'Update failed', message: msg });
    } finally {
      setSavingMember(false);
    }
  };

  const handleSubmitMemberEditor = (userId: string) => {
    const { ids, invalid } = parsePropertyIdList(memberPropsInput);
    if (invalid.length > 0) {
      setMemberEditError(`Invalid property UUID(s): ${invalid.join(', ')}`);
      return;
    }
    handleSaveMemberPermissions(userId, ids);
  };

  const prefillReinvite = (invitation: StaffInvitation) => {
    setInviteEmail(invitation.email);
    setInviteError(null);
    showToast({
      variant: 'info',
      title: 'Re-invite pre-filled',
      message: `Review the form and send a fresh invitation to ${invitation.email}.`,
    });
  };

  if (loading && activeSection !== 'verification') {
    return <OwnerOrgSkeleton />;
  }

  if (loadError) {
    return (
      <div className="space-y-4 rounded-3xl border border-status-error-border bg-surface-card p-6 shadow-md">
        <StatusBadge variant="error" label="Could not load owner profile" />
        <p className="text-body-2 text-earth/80">{loadError}</p>
        <button
          type="button"
          onClick={() => void loadAll(true)}
          className="inline-flex min-h-touch items-center gap-2 rounded-lg bg-olive px-4 py-2 text-caption font-semibold text-ivory hover:bg-olive-hover"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 space-y-5">
      {activeSection === 'verification' ? (
        <OwnerVerificationPage />
      ) : activeSection === 'business' ? (
        /* Section 1: Business Details Card */
        <section
          aria-labelledby="company-profile-heading"
          className="rounded-3xl border border-border-subtle bg-surface-card p-6 shadow-md sm:p-8"
        >
          <header className="border-b border-border-subtle/75 pb-4">
            <div className="flex items-center gap-2.5">
              <Suitcase className="h-5 w-5 text-olive" weight="duotone" aria-hidden="true" />
              <h2
                id="company-profile-heading"
                className="font-display text-heading-5 font-bold text-earth sm:text-heading-4"
              >
                Business Details
              </h2>
            </div>
          </header>

          <form onSubmit={handleSaveOrg} className="mt-2">
            <div className="divide-y divide-border-subtle/75">
              <div className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-12 sm:items-center sm:gap-6">
                <div className="sm:col-span-4">
                  <label
                    htmlFor="org-legal-name"
                    className="block text-body-2 font-semibold text-earth"
                  >
                    Legal or Full Name <span className="text-status-error-fg">*</span>
                  </label>
                </div>
                <div className="sm:col-span-8">
                  <input
                    id="org-legal-name"
                    type="text"
                    required
                    disabled={!canEditOrg || savingOrg}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full name or business name"
                    className="w-full rounded-xl border border-border-subtle bg-canvas px-4 py-3 text-body-2 text-earth placeholder:text-earth/45 focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25 disabled:opacity-60 sm:text-body-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-12 sm:items-center sm:gap-6">
                <div className="sm:col-span-4">
                  <label
                    htmlFor="org-display-name"
                    className="block text-body-2 font-semibold text-earth"
                  >
                    Public Name <span className="text-status-error-fg">*</span>
                  </label>
                </div>
                <div className="sm:col-span-8">
                  <input
                    id="org-display-name"
                    type="text"
                    required
                    disabled={!canEditOrg || savingOrg}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Shown to guests on listings"
                    className="w-full rounded-xl border border-border-subtle bg-canvas px-4 py-3 text-body-2 text-earth placeholder:text-earth/45 focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25 disabled:opacity-60 sm:text-body-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-12 sm:items-center sm:gap-6">
                <div className="sm:col-span-4">
                  <label
                    htmlFor="org-contact-email"
                    className="block text-body-2 font-semibold text-earth"
                  >
                    Email Address <span className="text-status-error-fg">*</span>
                  </label>
                </div>
                <div className="sm:col-span-8">
                  <input
                    id="org-contact-email"
                    type="email"
                    required
                    disabled={!canEditOrg || savingOrg}
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="bookings@yourstay.gh"
                    className="w-full rounded-xl border border-border-subtle bg-canvas px-4 py-3 text-body-2 text-earth placeholder:text-earth/45 focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25 disabled:opacity-60 sm:text-body-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-12 sm:items-center sm:gap-6">
                <div className="sm:col-span-4">
                  <label
                    htmlFor="org-contact-phone"
                    className="block text-body-2 font-semibold text-earth"
                  >
                    Phone Number
                  </label>
                </div>
                <div className="sm:col-span-8">
                  <input
                    id="org-contact-phone"
                    type="tel"
                    disabled={!canEditOrg || savingOrg}
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    onBlur={() => setContactPhone((prev) => formatGhanaPhoneDisplay(prev))}
                    placeholder="+233 24 123 4567"
                    className="w-full rounded-xl border border-border-subtle bg-canvas px-4 py-3 text-body-2 text-earth placeholder:text-earth/45 focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25 disabled:opacity-60 sm:text-body-1"
                  />
                </div>
              </div>
            </div>

            {orgFormError ? (
              <div className="pb-4">
                <InlineError id="org-profile-error" message={orgFormError} />
              </div>
            ) : null}

            <PermissionGate requiredPermissions={['org.write']}>
              <div className="flex items-center justify-end border-t border-border-subtle/75 pt-5">
                <button
                  type="submit"
                  disabled={savingOrg}
                  className="inline-flex items-center justify-center rounded-full bg-olive px-6 py-2.5 text-body-2 font-semibold text-ivory shadow-sm transition-colors hover:bg-olive-hover disabled:opacity-60"
                >
                  {savingOrg ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </PermissionGate>
          </form>
        </section>
      ) : (
        <div className="space-y-5">
          {/* Section 2: Invite a Team Member Card */}
          <PermissionGate requiredPermissions={['org.staff.manage']}>
            <section
              aria-labelledby="invite-staff-heading"
              className="rounded-3xl border border-border-subtle bg-surface-card p-6 shadow-md sm:p-8"
            >
              <header className="border-b border-border-subtle/75 pb-4">
                <div className="flex items-center gap-2.5">
                  <Send className="h-5 w-5 text-olive" weight="duotone" aria-hidden="true" />
                  <h2
                    id="invite-staff-heading"
                    className="font-display text-heading-5 font-bold text-earth sm:text-heading-4"
                  >
                    Invite a Team Member
                  </h2>
                </div>
              </header>

              <form onSubmit={handleSendInvite} className="mt-2">
                <div className="divide-y divide-border-subtle/75">
                  <div className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-12 sm:items-center sm:gap-6">
                    <div className="sm:col-span-4">
                      <label
                        htmlFor="invite-staff-email"
                        className="block text-body-2 font-semibold text-earth"
                      >
                        Email Address <span className="text-status-error-fg">*</span>
                      </label>
                    </div>
                    <div className="sm:col-span-8">
                      <input
                        id="invite-staff-email"
                        type="email"
                        required
                        disabled={sendingInvite}
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        placeholder="manager@example.com"
                        className="w-full rounded-xl border border-border-subtle bg-canvas px-4 py-3 text-body-2 text-earth placeholder:text-earth/45 focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25 disabled:opacity-60 sm:text-body-1"
                      />
                    </div>
                  </div>
                </div>

                {inviteError ? (
                  <div className="pb-4">
                    <InlineError id="invite-staff-error" message={inviteError} />
                  </div>
                ) : null}

                <div className="flex items-center justify-end border-t border-border-subtle/75 pt-5">
                  <button
                    type="submit"
                    disabled={sendingInvite}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-olive px-6 py-2.5 text-body-2 font-semibold text-ivory shadow-sm transition-colors hover:bg-olive-hover disabled:opacity-60"
                  >
                    <Send className="h-4 w-4" weight="duotone" aria-hidden="true" />
                    <span>{sendingInvite ? 'Sending…' : 'Send invite'}</span>
                  </button>
                </div>
              </form>

            {latestCreatedInvite ? (
              <div className="mt-5 rounded-2xl border border-status-success-border bg-status-success-bg/70 p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <CheckCircle2
                      className="mt-0.5 h-5 w-5 shrink-0 text-status-success-fg"
                      weight="duotone"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-body-2 font-semibold text-status-success-fg">
                        Invite link ready for {latestCreatedInvite.email}
                      </p>
                      <p className="mt-0.5 text-caption text-earth/70">
                        Single-use link · valid until{' '}
                        {formatAccraDateTime(latestCreatedInvite.expiresAt)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLatestCreatedInvite(null)}
                    aria-label="Dismiss invite link"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-earth/60 transition-colors hover:bg-surface-card hover:text-earth"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    readOnly
                    aria-label="Invite acceptance URL"
                    value={`${window.location.origin}/owner/invitations/${latestCreatedInvite.acceptToken}`}
                    onFocus={(e) => e.currentTarget.select()}
                    className="min-w-0 flex-1 rounded-xl border border-border-subtle bg-surface-card px-3.5 py-2 font-mono text-caption text-earth focus:border-status-info-border focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyInviteLink(latestCreatedInvite.acceptToken)}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-olive px-4 py-2 text-caption font-semibold text-ivory shadow-sm transition-colors hover:bg-olive-hover"
                  >
                    {copiedLink ? (
                      <Check className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>{copiedLink ? 'Copied' : 'Copy link'}</span>
                  </button>
                </div>
              </div>
            ) : null}
          </section>
        </PermissionGate>

      {/* Section 3: Team Members */}
      <section
        aria-labelledby="team-members-heading"
        className="rounded-3xl border border-border-subtle bg-surface-card p-6 shadow-md sm:p-8"
      >
        <div className="flex items-center gap-2.5">
          <UsersThree className="h-5 w-5 text-olive" weight="duotone" aria-hidden="true" />
          <h2
            id="team-members-heading"
            className="font-display text-heading-5 font-bold text-earth sm:text-heading-4"
          >
            Team Members ({members.length})
          </h2>
        </div>

        <div className="mt-4 space-y-3">
          {members.map((member) => {
            const isEditing = editingMemberId === member.userId;
            return (
              <div
                key={member.membershipId}
                className="rounded-2xl border border-border-subtle bg-canvas p-4"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-body-2 font-semibold text-earth">
                        {shortId(member.userId)}
                      </span>
                      {member.isPrimaryOwner || member.role === 'OWNER' ? (
                        <span
                          title={member.isPrimaryOwner ? 'Primary Owner' : 'Owner'}
                          className="inline-flex items-center gap-1 text-body-2 font-semibold text-earth"
                        >
                          <BadgeCheck
                            className="h-4 w-4 shrink-0 text-status-info-border"
                            weight="fill"
                            aria-hidden="true"
                          />
                          <span>Owner</span>
                        </span>
                      ) : (
                        <StatusBadge variant="info" label="Staff" />
                      )}
                      <span className="text-caption text-earth/60">
                        {member.role === 'OWNER'
                          ? 'All properties'
                          : `${member.propertyIds.length} ${member.propertyIds.length === 1 ? 'property' : 'properties'}`}
                      </span>
                    </div>
                    <p className="text-caption text-earth/60">
                      Joined {formatAccraDateTime(member.joinedAt)}
                    </p>
                    {member.role !== 'OWNER' && member.propertyIds.length > 0 ? (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {member.propertyIds.map((pid) => (
                          <span
                            key={pid}
                            className="rounded-full border border-border-subtle bg-surface-muted px-2 py-0.5 font-mono text-nano text-earth"
                          >
                            {shortId(pid)}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  {canManageStaff && member.role === 'STAFF' && !member.isPrimaryOwner ? (
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          isEditing ? setEditingMemberId(null) : startEditingMember(member)
                        }
                        className="inline-flex items-center rounded-full border border-border-subtle bg-surface-card px-3 py-1 text-micro font-semibold text-earth hover:bg-surface-hover"
                      >
                        {isEditing ? 'Cancel' : 'Edit'}
                      </button>
                      {member.propertyIds.length > 0 ? (
                        <button
                          type="button"
                          disabled={savingMember}
                          onClick={() => handleSaveMemberPermissions(member.userId, [])}
                          className="inline-flex items-center gap-1 rounded-full border border-status-error-border bg-status-error-bg px-3 py-1 text-micro font-semibold text-status-error-fg hover:opacity-90 disabled:opacity-60"
                        >
                          <Ban className="h-3 w-3" weight="duotone" aria-hidden="true" />
                          <span>Revoke</span>
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {isEditing ? (
                  <div className="mt-2.5 space-y-2 border-t border-border-subtle pt-2.5">
                    <FormField
                      id={`member-props-${member.userId}`}
                      label="Properties they can manage"
                      value={memberPropsInput}
                      onChange={(e) => setMemberPropsInput(e.target.value)}
                      placeholder="Leave blank for all properties"
                    />
                    {memberEditError ? (
                      <InlineError
                        id={`member-edit-error-${member.userId}`}
                        message={memberEditError}
                      />
                    ) : null}
                    <button
                      type="button"
                      disabled={savingMember}
                      onClick={() => handleSubmitMemberEditor(member.userId)}
                      className="inline-flex items-center rounded-full bg-olive px-3.5 py-1 text-micro font-semibold text-ivory hover:bg-olive-hover disabled:opacity-60"
                    >
                      {savingMember ? 'Saving…' : 'Save'}
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 4: Pending Invites */}
      <PermissionGate requiredPermissions={['org.staff.manage']}>
        <section
          aria-labelledby="invitations-heading"
          className="rounded-3xl border border-border-subtle bg-surface-card p-6 shadow-md sm:p-8"
        >
          <div className="flex items-center gap-2.5">
            <Inbox className="h-5 w-5 text-olive" weight="duotone" aria-hidden="true" />
            <h2
              id="invitations-heading"
              className="font-display text-heading-5 font-bold text-earth sm:text-heading-4"
            >
              Pending Invites ({invitations.length})
            </h2>
          </div>

          {invitations.length === 0 ? (
            <p className="mt-3 text-body-2 text-earth/60">No pending invites.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {invitations.map((inv) => {
                const badge = invitationBadge(inv.status);
                return (
                  <div
                    key={inv.id}
                    className="flex flex-col gap-2 rounded-2xl border border-border-subtle bg-canvas p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-body-2 font-semibold text-earth">
                          {inv.email}
                        </span>
                        <StatusBadge variant={badge.variant} label={badge.label} />
                      </div>
                      <p className="text-caption text-earth/65">
                        {inv.status === 'ACCEPTED' && inv.acceptedAt
                          ? `Accepted ${formatAccraDateTime(inv.acceptedAt)}`
                          : `Expires ${formatAccraDateTime(inv.expiresAt)}`}
                        {' · '}
                        {inv.propertyIds.length}{' '}
                        {inv.propertyIds.length === 1 ? 'property' : 'properties'}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {inv.status === 'PENDING' ? (
                        <button
                          type="button"
                          disabled={revokingInviteId === inv.id}
                          onClick={() => handleRevokeInvite(inv)}
                          className="inline-flex items-center gap-1 rounded-full border border-status-error-border bg-status-error-bg px-3 py-1 text-micro font-semibold text-status-error-fg hover:opacity-90 disabled:opacity-60"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>{revokingInviteId === inv.id ? 'Revoking…' : 'Revoke'}</span>
                        </button>
                      ) : inv.status === 'EXPIRED' || inv.status === 'REVOKED' ? (
                        <button
                          type="button"
                          onClick={() => prefillReinvite(inv)}
                          className="inline-flex items-center rounded-full border border-border-subtle bg-surface-card px-3 py-1 text-micro font-semibold text-earth hover:bg-surface-hover"
                        >
                          Re-invite
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </PermissionGate>
        </div>
      )}
    </div>
  );
};

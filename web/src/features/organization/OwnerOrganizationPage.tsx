import React, { useCallback, useEffect, useState } from 'react';
import {
  BadgeCheck,
  Ban,
  Check,
  Copy,
  Inbox,
  RefreshCw,
  Send,
  Suitcase,
  Trash2,
  UsersThree,
} from '../../components/icons';
import { useSearchParams } from 'react-router-dom';
import { OwnerOrgSkeleton } from '../../components/PortalShimmers';
import { usePortalSubnav } from '../../components/portalSubnavStore';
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

function verificationBadge(status: VerificationStatus): {
  variant: StatusBadgeVariant;
  label: string;
} {
  switch (status) {
    case 'APPROVED':
      return { variant: 'success', label: 'Verified Owner' };
    case 'PENDING':
      return { variant: 'warning', label: 'Verification pending' };
    case 'PARTIALLY_REJECTED':
      return { variant: 'error', label: 'Verification action needed' };
    case 'REJECTED':
      return { variant: 'error', label: 'Verification rejected' };
    default:
      return { variant: 'info', label: 'Verification not submitted' };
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

  const subnavItems = [
    { id: 'business', label: 'Business', icon: Suitcase },
    { id: 'members', label: 'Team Members', icon: UsersThree },
    ...(canViewVerification
      ? [{ id: 'verification', label: 'Verification', icon: BadgeCheck }]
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

  const [loading, setLoading] = useState(!initialCached && Boolean(token));
  const [loadError, setLoadError] = useState<string | null>(null);

  const [org, setOrg] = useState<OrganizationProfile | null>(() => initialCached?.org ?? null);
  const [members, setMembers] = useState<StaffMember[]>(() => initialCached?.members ?? []);
  const [invitations, setInvitations] = useState<StaffInvitation[]>(
    () => initialCached?.invitations ?? [],
  );

  // Company profile form
  const [name, setName] = useState(() => initialCached?.org.name ?? '');
  const [displayName, setDisplayName] = useState(() => initialCached?.org.displayName ?? '');
  const [contactEmail, setContactEmail] = useState(() => initialCached?.org.contactEmail ?? '');
  const [contactPhone, setContactPhone] = useState(() => initialCached?.org.contactPhone ?? '');
  const [orgFormError, setOrgFormError] = useState<string | null>(null);
  const [savingOrg, setSavingOrg] = useState(false);

  // Invite staff form
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePropsInput, setInvitePropsInput] = useState('');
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
          setContactPhone(cached.org.contactPhone ?? '');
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
        setContactPhone(orgData.contactPhone ?? '');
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
    if (contactPhone.trim() && !GHANA_E164.test(contactPhone.trim())) {
      setOrgFormError('Contact phone must use Ghana E.164 format (+233XXXXXXXXX).');
      return;
    }

    setSavingOrg(true);
    try {
      const updated = await updateOwnerOrganization(token, {
        name: name.trim(),
        displayName: displayName.trim(),
        contactEmail: contactEmail.trim(),
        contactPhone: contactPhone.trim() || undefined,
      });
      setOrg(updated);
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

    const { ids, invalid } = parsePropertyIdList(invitePropsInput);
    if (invalid.length > 0) {
      setInviteError(`Invalid property UUID(s): ${invalid.join(', ')}`);
      return;
    }

    setSendingInvite(true);
    try {
      const created = await createStaffInvitation(token, trimmedEmail, ids);
      setLatestCreatedInvite(created);
      setCopiedLink(false);
      setInviteEmail('');
      setInvitePropsInput('');
      const refreshed = await fetchOwnerInvitations(token);
      setInvitations(refreshed);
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
    setInvitePropsInput(invitation.propertyIds.join(', '));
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
      <div className="space-y-4 rounded-2xl border border-status-error-border bg-surface-card p-6">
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

  const vBadge = org ? verificationBadge(org.verificationStatus) : null;

  return (
    <div className="w-full min-w-0 space-y-3.5 sm:space-y-4">
      {vBadge && activeSection !== 'verification' ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusBadge variant={vBadge.variant} label={vBadge.label} />
          {canViewVerification ? (
            <button
              type="button"
              onClick={() => setSearchParams({ tab: 'verification' }, { replace: true })}
              className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-3 py-1 text-micro font-semibold text-earth shadow-sm hover:bg-surface-hover sm:px-3.5 sm:text-caption"
            >
              <BadgeCheck className="h-3.5 w-3.5 text-olive" weight="duotone" aria-hidden="true" />
              <span>
                {org?.verificationStatus === 'NOT_SUBMITTED'
                  ? 'Start verification'
                  : 'View verification'}
              </span>
            </button>
          ) : null}
        </div>
      ) : null}

      {activeSection === 'verification' ? (
        <OwnerVerificationPage />
      ) : activeSection === 'business' ? (
        /* Section 1: Business Details Card */
        <section
          aria-labelledby="company-profile-heading"
          className="max-w-3xl rounded-2xl border border-border-subtle bg-surface-card p-3.5 shadow-sm sm:p-5"
        >
          <div className="flex items-center gap-2">
            <Suitcase className="h-4 w-4 text-olive" weight="duotone" aria-hidden="true" />
            <h2
              id="company-profile-heading"
              className="font-display text-body-2 font-bold text-earth sm:text-body-1"
            >
              Business Details
            </h2>
          </div>

          <form onSubmit={handleSaveOrg} className="mt-3 space-y-2.5 sm:space-y-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <FormField
                id="org-legal-name"
                label="Legal or Full Name"
                required
                disabled={!canEditOrg || savingOrg}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name or business name"
              />
              <FormField
                id="org-display-name"
                label="Public Name"
                required
                disabled={!canEditOrg || savingOrg}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Shown to guests on listings"
              />
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <FormField
                id="org-contact-email"
                label="Email"
                type="email"
                required
                disabled={!canEditOrg || savingOrg}
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="bookings@yourstay.gh"
              />
              <FormField
                id="org-contact-phone"
                label="Phone"
                type="tel"
                disabled={!canEditOrg || savingOrg}
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+233241234567"
              />
            </div>

            {orgFormError ? (
              <InlineError id="org-profile-error" message={orgFormError} />
            ) : null}

            <PermissionGate requiredPermissions={['org.write']}>
              <button
                type="submit"
                disabled={savingOrg}
                className="inline-flex items-center justify-center rounded-full bg-olive px-3.5 py-1.5 text-micro font-semibold text-ivory transition-colors hover:bg-olive-hover disabled:opacity-60 sm:text-caption"
              >
                {savingOrg ? 'Saving…' : 'Save'}
              </button>
            </PermissionGate>
          </form>
        </section>
      ) : (
        <div className="space-y-3.5 sm:space-y-4">
          {/* Section 2: Invite a Team Member Card */}
          <PermissionGate requiredPermissions={['org.staff.manage']}>
            <section
              aria-labelledby="invite-staff-heading"
              className="rounded-2xl border border-border-subtle bg-surface-card p-3.5 shadow-sm sm:p-5"
            >
            <div className="flex items-center gap-2">
              <Send className="h-4 w-4 text-olive" weight="duotone" aria-hidden="true" />
              <h2
                id="invite-staff-heading"
                className="font-display text-body-2 font-bold text-earth sm:text-body-1"
              >
                Invite a Team Member
              </h2>
            </div>

            <p className="mt-1 text-nano text-earth/65 sm:text-micro">
              Creates a private invite link (expires in 7 days).
            </p>

            <form onSubmit={handleSendInvite} className="mt-2.5 space-y-2.5 sm:mt-3 sm:space-y-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <FormField
                  id="invite-staff-email"
                  label="Email Address"
                  type="email"
                  required
                  disabled={sendingInvite}
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="manager@example.com"
                />
                <FormField
                  id="invite-property-ids"
                  label="Properties they can manage"
                  disabled={sendingInvite}
                  value={invitePropsInput}
                  onChange={(e) => setInvitePropsInput(e.target.value)}
                  placeholder="Leave blank for all properties"
                />
              </div>

              {inviteError ? (
                <InlineError id="invite-staff-error" message={inviteError} />
              ) : null}

              <button
                type="submit"
                disabled={sendingInvite}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-olive px-3.5 py-1.5 text-micro font-semibold text-ivory transition-colors hover:bg-olive-hover disabled:opacity-60 sm:text-caption"
              >
                <Send className="h-3.5 w-3.5" weight="duotone" aria-hidden="true" />
                <span>{sendingInvite ? 'Sending…' : 'Invite'}</span>
              </button>
            </form>

            {latestCreatedInvite ? (
              <div className="mt-3 rounded-xl border border-status-success-border bg-status-success-bg p-3">
                <p className="text-micro font-semibold text-status-success-fg">
                  Link ready for {latestCreatedInvite.email}
                </p>
                <p className="mt-0.5 break-all font-mono text-nano text-earth">
                  {`${window.location.origin}/owner/invitations/${latestCreatedInvite.acceptToken}`}
                </p>
                <button
                  type="button"
                  onClick={() => handleCopyInviteLink(latestCreatedInvite.acceptToken)}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-earth px-3 py-1 text-micro font-semibold text-on-brand hover:bg-earth/90"
                >
                  {copiedLink ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            ) : null}
          </section>
        </PermissionGate>

      {/* Section 3: Team Members */}
      <section
        aria-labelledby="team-members-heading"
        className="rounded-2xl border border-border-subtle bg-surface-card p-3.5 shadow-sm sm:p-5"
      >
        <div className="flex items-center gap-2">
          <UsersThree className="h-4 w-4 text-olive" weight="duotone" aria-hidden="true" />
          <h2
            id="team-members-heading"
            className="font-display text-body-2 font-bold text-earth sm:text-body-1"
          >
            Team Members ({members.length})
          </h2>
        </div>

        <div className="mt-2.5 space-y-2">
          {members.map((member) => {
            const isEditing = editingMemberId === member.userId;
            return (
              <div
                key={member.membershipId}
                className="rounded-xl border border-border-subtle bg-canvas p-3"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-micro font-semibold text-earth">
                        {shortId(member.userId)}
                      </span>
                      {member.isPrimaryOwner || member.role === 'OWNER' ? (
                        <span
                          title={member.isPrimaryOwner ? 'Primary Owner' : 'Owner'}
                          className="inline-flex items-center gap-1 text-micro font-semibold text-earth"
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
                      <span className="text-nano text-earth/60">
                        {member.role === 'OWNER'
                          ? 'All properties'
                          : `${member.propertyIds.length} ${member.propertyIds.length === 1 ? 'property' : 'properties'}`}
                      </span>
                    </div>
                    <p className="text-nano text-earth/60">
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
          className="rounded-2xl border border-border-subtle bg-surface-card p-3.5 shadow-sm sm:p-5"
        >
          <div className="flex items-center gap-2">
            <Inbox className="h-4 w-4 text-olive" weight="duotone" aria-hidden="true" />
            <h2
              id="invitations-heading"
              className="font-display text-body-2 font-bold text-earth sm:text-body-1"
            >
              Pending Invites ({invitations.length})
            </h2>
          </div>

          {invitations.length === 0 ? (
            <p className="mt-2 text-micro text-earth/60">No pending invites.</p>
          ) : (
            <div className="mt-2.5 space-y-2">
              {invitations.map((inv) => {
                const badge = invitationBadge(inv.status);
                return (
                  <div
                    key={inv.id}
                    className="flex flex-col gap-2 rounded-xl border border-border-subtle bg-canvas p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-micro font-semibold text-earth sm:text-caption">
                          {inv.email}
                        </span>
                        <StatusBadge variant={badge.variant} label={badge.label} />
                      </div>
                      <p className="text-nano text-earth/65">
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

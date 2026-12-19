import { getSafeErrorMessage } from '../../lib/errorMessages';
import React, { useCallback, useEffect, useId, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
  ShieldBan,
  UserPlus,
  Users,
} from '../../components/icons';
import { AdminListSkeleton } from '../../components/PortalShimmers';
import { usePortalSubnav } from '../../components/portalSubnavStore';
import { useRouteLoadingGate } from '../../components/routeLoaderStore';
import { EmptyState, InlineError, useToast } from '../../components/ui';
import { formatAuditGhanaTime } from '../audit';
import { useAuth } from '../identity';
import { invalidateCache, readCache, writeCache } from '../../lib/resourceCache';
import {
  createAdminUser,
  fetchAdminUsers,
  restoreAdminUser,
  suspendAdminUser,
} from './api';
import type { AdminUserItem, AdminUserPageResponse } from './types';
import { validateSuspensionReason } from './validation';

const PAGE_SIZE = 20;

function formatGhanaPhone(raw: string | null | undefined): string {
  if (!raw) return '';
  const cleaned = raw.replace(/[\s\-()]/g, '').trim();
  const normalized = /^0\d{9}$/.test(cleaned)
    ? `+233${cleaned.slice(1)}`
    : /^233\d{9}$/.test(cleaned)
      ? `+${cleaned}`
      : cleaned;
  if (/^\+233\d{9}$/.test(normalized)) {
    const local = normalized.slice(4);
    return `+233 ${local.slice(0, 2)} ${local.slice(2, 5)} ${local.slice(5)}`;
  }
  return raw;
}

function formatRoleLabel(roleCode: string): string {
  switch (roleCode) {
    case 'OWNER':
      return 'Owner';
    case 'ADMIN':
      return 'Admin';
    case 'STAFF':
      return 'Team Member';
    case 'GUEST':
      return 'Guest';
    default:
      return roleCode;
  }
}

/**
 * Admin User Management (`SCR-21A`, `S1-16-T5`):
 * Searchable user list, Create User panel, Suspend User confirmation with mandatory >= 10 char
 * reason + immediate access revocation, Restore User confirmation, and self-protection guard.
 */
export const AdminUsersPage: React.FC = () => {
  const { session, hasPermission } = useAuth();
  const { showToast } = useToast();

  const searchId = useId();
  const newEmailId = useId();
  const newNameId = useId();
  const newPhoneId = useId();
  const newRoleId = useId();
  const suspendReasonId = useId();
  const restoreNoteId = useId();
  const listErrorId = useId();
  const modalErrorId = useId();

  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED'>('ALL');
  const [offset, setOffset] = useState(0);

  const usersCacheKey = `admin:users:${statusFilter}:${debouncedQuery}:${offset}`;
  const initialUsersCached = readCache<AdminUserPageResponse>(usersCacheKey);

  const [loading, setLoading] = useState(!initialUsersCached && Boolean(session?.access_token));
  const [listError, setListError] = useState<string | null>(null);
  const [page, setPage] = useState<AdminUserPageResponse | null>(initialUsersCached);

  useRouteLoadingGate(loading);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newRole, setNewRole] = useState<'GUEST' | 'OWNER' | 'ADMIN'>('GUEST');

  const [suspendTarget, setSuspendTarget] = useState<AdminUserItem | null>(null);
  const [suspendReason, setSuspendReason] = useState('');

  const [restoreTarget, setRestoreTarget] = useState<AdminUserItem | null>(null);
  const [restoreNote, setRestoreNote] = useState('');

  const [modalError, setModalError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const canManage = hasPermission('admin.user.manage');
  const currentUserId = session?.user.id ?? null;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setOffset(0);
      setDebouncedQuery(searchInput);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadUsers = useCallback(
    async (force = false) => {
      const token = session?.access_token;
      if (!token) {
        setLoading(false);
        return;
      }
      if (!force) {
        const cached = readCache<AdminUserPageResponse>(usersCacheKey);
        if (cached) {
          setPage(cached);
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      setListError(null);
      try {
        const data = await fetchAdminUsers(token, {
          q: debouncedQuery,
          status: statusFilter,
          limit: PAGE_SIZE,
          offset,
        });
        writeCache(usersCacheKey, data);
        setPage(data);
      } catch (err) {
        setListError(getSafeErrorMessage(err, 'Unable to load users.'));
      } finally {
        setLoading(false);
      }
    },
    [usersCacheKey, session?.access_token, debouncedQuery, statusFilter, offset],
  );

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = session?.access_token;
    if (!token || !canManage) return;
    setBusy(true);
    setModalError(null);
    try {
      const created = await createAdminUser(token, {
        email: newEmail.trim(),
        displayName: newName.trim(),
        phone: newPhone.trim() || undefined,
        role: newRole,
      });
      showToast({
        variant: 'success',
        title: 'User account created',
        message: `User account created for ${created.email}.`,
      });
      setNewEmail('');
      setNewName('');
      setNewPhone('');
      setNewRole('GUEST');
      setShowCreateForm(false);
      invalidateCache('admin:users:');
      invalidateCache('admin:dashboard:');
      invalidateCache('admin:audit:');
      await loadUsers(true);
    } catch (err) {
      setModalError(getSafeErrorMessage(err, 'Unable to create user.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSuspendUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = session?.access_token;
    if (!token || !suspendTarget || !canManage) return;

    const validationErr = validateSuspensionReason(suspendReason);
    if (validationErr) {
      setModalError(validationErr);
      return;
    }

    setBusy(true);
    setModalError(null);
    try {
      const updated = await suspendAdminUser(token, suspendTarget.id, suspendReason.trim());
      showToast({
        variant: 'success',
        title: 'Account suspended',
        message: `Account suspended for ${updated.email}. Active sessions are blocked immediately.`,
      });
      setSuspendTarget(null);
      setSuspendReason('');
      invalidateCache('admin:users:');
      invalidateCache('admin:dashboard:');
      invalidateCache('admin:audit:');
      await loadUsers(true);
    } catch (err) {
      setModalError(getSafeErrorMessage(err, 'Unable to suspend user.'));
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = session?.access_token;
    if (!token || !restoreTarget || !canManage) return;
    setBusy(true);
    setModalError(null);
    try {
      const updated = await restoreAdminUser(token, restoreTarget.id, restoreNote);
      showToast({
        variant: 'success',
        title: 'Account restored',
        message: `Account restored for ${updated.email}.`,
      });
      setRestoreTarget(null);
      setRestoreNote('');
      invalidateCache('admin:users:');
      invalidateCache('admin:dashboard:');
      invalidateCache('admin:audit:');
      await loadUsers(true);
    } catch (err) {
      setModalError(getSafeErrorMessage(err, 'Unable to restore user.'));
    } finally {
      setBusy(false);
    }
  };

  const items = page?.items ?? [];
  const total = page?.total ?? 0;

  usePortalSubnav({
    ariaLabel: 'Filter users by status',
    items: [
      { id: 'ALL', label: 'All Users' },
      { id: 'ACTIVE', label: 'Active' },
      { id: 'SUSPENDED', label: 'Suspended' },
    ],
    activeId: statusFilter,
    onSelect: (id) => {
      setOffset(0);
      setStatusFilter(id as 'ALL' | 'ACTIVE' | 'SUSPENDED');
    },
  });

  return (
    <div className="w-full min-w-0 space-y-5">
      {/* Search & Create Bar */}
      <div className="flex flex-col gap-3 rounded-3xl border border-border-subtle bg-surface-card p-4 shadow-md sm:flex-row sm:items-center sm:p-5">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-earth/55"
            aria-hidden="true"
          />
          <label htmlFor={searchId} className="sr-only">
            Search users by name or email
          </label>
          <input
            id={searchId}
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by name or email…"
            className="w-full rounded-xl border border-border-subtle bg-canvas py-3 pl-11 pr-4 text-body-2 text-earth placeholder:text-earth/45 focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25 sm:text-body-1"
          />
        </div>

        {canManage ? (
          <button
            type="button"
            onClick={() => {
              setModalError(null);
              setShowCreateForm((prev) => !prev);
            }}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-olive px-5 py-2.5 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-olive-hover"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            {showCreateForm ? 'Close' : 'Create User'}
          </button>
        ) : null}
      </div>

      {/* Create User Form */}
      {showCreateForm && canManage ? (
        <form
          onSubmit={(e) => void handleCreateUser(e)}
          className="rounded-3xl border border-border-subtle bg-surface-card p-6 shadow-md sm:p-8"
        >
          <header className="border-b border-border-subtle/75 pb-4">
            <h2 className="font-display text-heading-5 font-bold text-earth sm:text-heading-4">
              Create User
            </h2>
          </header>

          <div className="mt-2 divide-y divide-border-subtle/75">
            <div className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-12 sm:items-center sm:gap-6">
              <div className="sm:col-span-4">
                <label htmlFor={newEmailId} className="block text-body-2 font-semibold text-earth">
                  Email Address <span className="text-status-error-fg">*</span>
                </label>
              </div>
              <div className="sm:col-span-8">
                <input
                  id={newEmailId}
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-xl border border-border-subtle bg-canvas px-4 py-3 text-body-2 text-earth placeholder:text-earth/45 focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25 sm:text-body-1"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-12 sm:items-center sm:gap-6">
              <div className="sm:col-span-4">
                <label htmlFor={newNameId} className="block text-body-2 font-semibold text-earth">
                  Full Name <span className="text-status-error-fg">*</span>
                </label>
              </div>
              <div className="sm:col-span-8">
                <input
                  id={newNameId}
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Kofi Mensah"
                  className="w-full rounded-xl border border-border-subtle bg-canvas px-4 py-3 text-body-2 text-earth placeholder:text-earth/45 focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25 sm:text-body-1"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-12 sm:items-center sm:gap-6">
              <div className="sm:col-span-4">
                <label htmlFor={newPhoneId} className="block text-body-2 font-semibold text-earth">
                  Phone Number
                </label>
              </div>
              <div className="sm:col-span-8">
                <input
                  id={newPhoneId}
                  type="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="+233 24 400 0000"
                  className="w-full rounded-xl border border-border-subtle bg-canvas px-4 py-3 text-body-2 text-earth placeholder:text-earth/45 focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25 sm:text-body-1"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-12 sm:items-center sm:gap-6">
              <div className="sm:col-span-4">
                <label htmlFor={newRoleId} className="block text-body-2 font-semibold text-earth">
                  Role <span className="text-status-error-fg">*</span>
                </label>
              </div>
              <div className="sm:col-span-8">
                <select
                  id={newRoleId}
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as 'GUEST' | 'OWNER' | 'ADMIN')}
                  className="w-full rounded-xl border border-border-subtle bg-canvas px-4 py-3 text-body-2 text-earth focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25 sm:text-body-1"
                >
                  <option value="GUEST">Guest</option>
                  <option value="OWNER">Owner</option>
                  <option value="ADMIN">Admin</option>
                </select>
              </div>
            </div>
          </div>

          {modalError ? (
            <div className="pb-4">
              <InlineError id={modalErrorId} message={modalError} />
            </div>
          ) : null}

          <div className="flex justify-end gap-3 border-t border-border-subtle/75 pt-5">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="inline-flex items-center rounded-full border border-border-subtle bg-canvas px-5 py-2.5 text-body-2 font-medium text-earth hover:bg-surface-hover"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center rounded-full bg-olive px-6 py-2.5 text-body-2 font-semibold text-on-brand shadow-sm hover:bg-olive-hover disabled:opacity-50"
            >
              {busy ? 'Creating…' : 'Create Account'}
            </button>
          </div>
        </form>
      ) : null}

      {/* Suspend User Confirmation Panel */}
      {suspendTarget ? (
        <form
          onSubmit={(e) => void handleSuspendUser(e)}
          className="rounded-3xl border border-status-warning-border bg-status-warning-bg p-6 shadow-md"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-status-warning-fg"
              aria-hidden="true"
            />
            <div className="flex-1 space-y-4">
              <h2 className="font-display text-heading-5 font-bold text-status-warning-fg">
                Suspend {suspendTarget.displayName} ({suspendTarget.email})
              </h2>

              <div>
                <label
                  htmlFor={suspendReasonId}
                  className="block text-body-2 font-semibold text-earth"
                >
                  Reason for Suspension <span className="text-status-error-fg">*</span>
                </label>
                <textarea
                  id={suspendReasonId}
                  rows={2}
                  required
                  value={suspendReason}
                  onChange={(e) => setSuspendReason(e.target.value)}
                  placeholder="Minimum 10 characters"
                  className="mt-2 w-full rounded-xl border border-border-subtle bg-surface-card px-4 py-3 text-body-2 text-earth"
                />
              </div>

              {modalError ? <InlineError id={modalErrorId} message={modalError} /> : null}

              <div className="flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSuspendTarget(null);
                    setSuspendReason('');
                    setModalError(null);
                  }}
                  className="inline-flex items-center rounded-full border border-border-subtle bg-surface-card px-5 py-2.5 text-body-2 font-medium text-earth hover:bg-surface-hover"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-full bg-terracotta-dark px-6 py-2.5 text-body-2 font-semibold text-on-brand hover:bg-terracotta disabled:opacity-50"
                >
                  <ShieldBan className="h-4 w-4" aria-hidden="true" />
                  {busy ? 'Suspending…' : 'Confirm Suspension'}
                </button>
              </div>
            </div>
          </div>
        </form>
      ) : null}

      {/* Restore User Confirmation Panel */}
      {restoreTarget ? (
        <form
          onSubmit={(e) => void handleRestoreUser(e)}
          className="rounded-3xl border border-border-subtle bg-surface-card p-6 shadow-md"
        >
          <h2 className="font-display text-heading-5 font-bold text-earth">
            Restore {restoreTarget.displayName} ({restoreTarget.email})
          </h2>
          <div className="mt-4">
            <label htmlFor={restoreNoteId} className="block text-body-2 font-semibold text-earth">
              Restoration Note
            </label>
            <input
              id={restoreNoteId}
              type="text"
              value={restoreNote}
              onChange={(e) => setRestoreNote(e.target.value)}
              placeholder="Optional note"
              className="mt-2 w-full rounded-xl border border-border-subtle bg-canvas px-4 py-3 text-body-2 text-earth"
            />
          </div>
          {modalError ? (
            <div className="mt-3">
              <InlineError id={modalErrorId} message={modalError} />
            </div>
          ) : null}
          <div className="mt-5 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setRestoreTarget(null);
                setRestoreNote('');
                setModalError(null);
              }}
              className="inline-flex items-center rounded-full border border-border-subtle bg-canvas px-5 py-2.5 text-body-2 font-medium text-earth hover:bg-surface-hover"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-full bg-olive px-6 py-2.5 text-body-2 font-semibold text-on-brand hover:bg-olive-hover disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {busy ? 'Restoring…' : 'Restore Account'}
            </button>
          </div>
        </form>
      ) : null}

      {listError ? <InlineError id={listErrorId} message={listError} /> : null}

      {loading ? (
        <AdminListSkeleton rows={4} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No matching users found"
          description="Try a different name, email, or status filter."
        />
      ) : (
        <div className="space-y-4">
          <ul className="space-y-4">
            {items.map((user) => {
              const isSelf = currentUserId === user.id;
              const isSuspended = user.status === 'SUSPENDED';
              return (
                <li
                  key={user.id}
                  className="flex flex-col gap-3 rounded-3xl border border-border-subtle bg-surface-card p-5 shadow-md sm:flex-row sm:items-center sm:justify-between sm:p-6"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <p className="font-display text-heading-5 font-bold text-earth">
                        {user.displayName}
                      </p>
                      <span className="rounded-full bg-surface-muted px-3 py-0.5 text-caption font-semibold text-earth/80">
                        {formatRoleLabel(user.roleCode)}
                      </span>
                      <span
                        className={`rounded-full px-3 py-0.5 text-caption font-semibold ${
                          isSuspended
                            ? 'bg-status-error-bg text-status-error-fg'
                            : 'bg-status-success-bg text-status-success-fg'
                        }`}
                      >
                        {isSuspended ? 'Suspended' : 'Active'}
                      </span>
                    </div>
                    <p className="text-body-2 text-earth/80">
                      {user.email}
                      {user.phone ? ` · ${formatGhanaPhone(user.phone)}` : ''}
                    </p>
                    <p className="text-caption text-earth/60">
                      Joined {formatAuditGhanaTime(user.createdAt)}
                      {isSuspended && user.suspensionReason
                        ? ` · Reason: ${user.suspensionReason}`
                        : ''}
                    </p>
                  </div>

                  {canManage ? (
                    <div className="flex flex-col items-start gap-1.5 sm:items-end">
                      {isSuspended ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSuspendTarget(null);
                            setRestoreTarget(user);
                            setModalError(null);
                          }}
                          className="inline-flex items-center gap-2 rounded-full bg-olive px-5 py-2.5 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-olive-hover"
                        >
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          Restore User
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isSelf}
                          title={isSelf ? 'You cannot suspend your own admin account' : undefined}
                          onClick={() => {
                            setRestoreTarget(null);
                            setSuspendTarget(user);
                            setModalError(null);
                          }}
                          className="inline-flex items-center gap-2 rounded-full border border-status-error-border/50 bg-status-error-bg px-5 py-2.5 text-body-2 font-semibold text-status-error-fg transition-colors hover:bg-status-error-bg/80 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <ShieldBan className="h-4 w-4" aria-hidden="true" />
                          Suspend User
                        </button>
                      )}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>

          <div className="flex items-center justify-between pt-2">
            <span className="text-body-2 text-earth/70">
              Showing {offset + 1}–{offset + items.length} of {total}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
                className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-card px-4 py-2 text-body-2 font-semibold text-earth shadow-sm hover:bg-surface-hover disabled:opacity-50"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Previous
              </button>
              <button
                type="button"
                disabled={offset + items.length >= total}
                onClick={() => setOffset((o) => o + PAGE_SIZE)}
                className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-card px-4 py-2 text-body-2 font-semibold text-earth shadow-sm hover:bg-surface-hover disabled:opacity-50"
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

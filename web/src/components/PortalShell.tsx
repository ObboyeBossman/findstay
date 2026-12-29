import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  NavLink,
  useLocation,
  useNavigate,
  useOutlet,
  useSearchParams,
} from 'react-router-dom';
import {
  Building2,
  Compass,
  LogOut,
  MenuTwoLine,
  PanelRight,
  Plus,
  Search,
  Settings,
  X,
  type LucideIcon,
} from './icons';
import { useAuth } from '../features/identity/AuthContext';
import { filterNavItems } from '../features/identity/permissions';
import type { AccessRequirement } from '../features/identity/types';
import { useOwnerWorkspaceState } from '../features/listing/useOwnerWorkspaceState';
import {
  fetchNotifications,
  NOTIFICATIONS_CHANGED_EVENT,
} from '../features/notification/api';
import { BrandMark } from './BrandMark';
import { ScopedRouteLoader } from './FullScreenLoader';
import { usePortalRightPanel } from './portalPanelStore';
import {
  PortalExitingContext,
  usePortalSubnavValue,
  type PortalSubnavAttentionTone,
} from './portalSubnavStore';
import { useToast } from './ui';

function attentionTileClass(
  tone: PortalSubnavAttentionTone | undefined,
  active: boolean,
): string {
  if (!tone) {
    return active
      ? 'border-border-subtle/75 bg-surface-card font-semibold text-earth shadow-sm'
      : 'border-transparent font-medium text-earth/85 hover:bg-surface-card/80 hover:text-earth';
  }
  switch (tone) {
    case 'error':
      return active
        ? 'border-status-error-border/25 bg-status-error-bg/80 font-semibold text-earth shadow-sm'
        : 'border-transparent bg-status-error-bg/60 font-medium text-earth hover:bg-status-error-bg';
    case 'info':
    case 'warning':
      return active
        ? 'border-roadmap-ring/60 bg-status-info-bg font-semibold text-earth shadow-sm'
        : 'border-transparent bg-status-info-bg font-medium text-earth hover:bg-roadmap-surface/70';
  }
}

function attentionIconClass(
  tone: PortalSubnavAttentionTone | undefined,
  active: boolean,
): string {
  if (!tone) {
    return active ? 'text-status-info-fg' : 'text-earth/75';
  }
  switch (tone) {
    case 'error':
      return 'text-status-error-fg/80';
    case 'info':
    case 'warning':
      return 'text-status-info-fg/80';
  }
}

export interface PortalNavItem extends AccessRequirement {
  to: string;
  label: string;
  shortLabel?: string;
  mobileLabel?: string;
  icon: LucideIcon;
  end?: boolean;
  badgeCount?: number;
  /** Optional auth visibility filter: show only when signed in or signed out. */
  authState?: 'authenticated' | 'anonymous' | 'any';
}

export interface PortalShellProps {
  portalName: string;
  portalBadge: string;
  badgeClassName?: string;
  contextLabel?: string;
  primarySectionLabel?: string;
  secondarySectionLabel?: string;
  navItems: PortalNavItem[];
  secondaryItems: PortalNavItem[];
  /** Optional override for the header page title when on nested routes. */
  pageTitle?: string;
  children?: React.ReactNode;
}

/**
 * Unified FindStay Owner / Admin Portal Shell:
 * - Seamless warm canvas (`fs-warm-section`) with borderless sticky topbar
 *   (`fs-navbar-sheet is-warm`) so scrolled content glides smoothly underneath.
 * - Full-height sticky left navigation sidebar (`fs-sidebar-panel`) matching
 *   `MarketplaceSidebar`, keeping Notifications and Settings inside the current
 *   portal so clicking them never bounces the user back to the guest portal.
 * - Bottom-pinned `Switch to guest` / `Browse stays` pill and `Log out` action.
 */
export const PortalShell: React.FC<PortalShellProps> = ({
  portalName,
  portalBadge,
  contextLabel,
  primarySectionLabel,
  secondarySectionLabel,
  navItems,
  secondaryItems,
  pageTitle,
  children,
}) => {
  const { showToast } = useToast();
  const { session, sessionContext, hasPermission, signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const isOwnerPortal = portalName === 'Owner Portal' || portalName === 'Staff Portal';
  const ownerWorkspace = useOwnerWorkspaceState(isOwnerPortal && Boolean(session));
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const canReadNotifications = Boolean(session?.access_token) && hasPermission('notification.read');

  useEffect(() => {
    const token = session?.access_token ?? '';
    if (!canReadNotifications || !token) {
      setUnreadNotifications(0);
      return;
    }

    let cancelled = false;
    const refresh = () => {
      fetchNotifications(token, 1, 0)
        .then((res) => {
          if (!cancelled) setUnreadNotifications(res.unreadCount);
        })
        .catch(() => {
          // Keep last known count on transient errors
        });
    };

    refresh();

    const handleChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ unreadCount?: number }>).detail;
      if (typeof detail?.unreadCount === 'number') {
        setUnreadNotifications(detail.unreadCount);
      } else {
        refresh();
      }
    };

    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, handleChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, handleChanged);
    };
  }, [canReadNotifications, session?.access_token]);

  const getSidebarItemAttention = (item: PortalNavItem): {
    attention?: PortalSubnavAttentionTone;
    count?: number;
  } => {
    if (item.to === '/owner/notifications' || item.to === '/admin/notifications') {
      return unreadNotifications > 0
        ? { attention: 'warning', count: unreadNotifications }
        : {};
    }
    if (isOwnerPortal && item.to === '/owner/org' && !ownerWorkspace.loading) {
      if (ownerWorkspace.verificationStatus === 'NOT_SUBMITTED') {
        return { attention: 'warning' };
      }
      if (
        ownerWorkspace.verificationStatus === 'PARTIALLY_REJECTED' ||
        ownerWorkspace.verificationStatus === 'REJECTED'
      ) {
        return { attention: 'error' };
      }
    }
    if (typeof item.badgeCount === 'number' && item.badgeCount > 0) {
      return { attention: 'warning', count: item.badgeCount };
    }
    return {};
  };

  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') ?? '');
  const { rightPanelOpen, toggleRightPanel } = usePortalRightPanel();
  const subnavState = usePortalSubnavValue();

  const normalizedPath = pathname.replace(/\/+$/, '') || '/';
  const isFocusedSetupRoute =
    isOwnerPortal &&
    (normalizedPath === '/owner/listings/setup' ||
      normalizedPath === '/owner/listings/new' ||
      (normalizedPath.startsWith('/owner/listings/') && normalizedPath.endsWith('/edit')));
  const showHeaderSearch = !isFocusedSetupRoute;
  const activeSubnav =
    subnavState && subnavState.path === normalizedPath && subnavState.items.length > 0
      ? subnavState
      : null;
  const hasRightPanel =
    isOwnerPortal &&
    (normalizedPath === '/owner' ||
      normalizedPath === '/owner/listings' ||
      normalizedPath === '/owner/calendar' ||
      (normalizedPath.startsWith('/owner/listings/') && normalizedPath.endsWith('/calendar')));

  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setMenuOpen(false);
    setSearchOpen(false);
    if (normalizedPath === '/owner/listings') {
      setSearchQuery(searchParams.get('q') ?? '');
    } else if (isOwnerPortal) {
      setSearchQuery('');
    }
  }, [isOwnerPortal, normalizedPath, pathname, searchParams]);

  const handleTopSearchChange = (nextVal: string) => {
    setSearchQuery(nextVal);
    if (isOwnerPortal && normalizedPath === '/owner/listings') {
      const next = new URLSearchParams(searchParams);
      if (nextVal.trim()) next.set('q', nextVal);
      else next.delete('q');
      setSearchParams(next, { replace: true });
    }
  };

  useEffect(() => {
    if (!menuOpen && !searchOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuOpen && menuRef.current && !menuRef.current.contains(target)) {
        setMenuOpen(false);
      }
      if (searchOpen && searchRef.current && !searchRef.current.contains(target)) {
        setSearchOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen, searchOpen]);

  const filterByAuthAndPermissions = (items: readonly PortalNavItem[]): PortalNavItem[] =>
    filterNavItems(items, sessionContext).filter((item) => {
      if (item.authState === 'authenticated') return Boolean(session);
      if (item.authState === 'anonymous') return !session;
      return true;
    });

  const visibleNavItems = useMemo(
    () => filterByAuthAndPermissions(navItems),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [navItems, session, sessionContext],
  );
  const portalSecondaryItems = useMemo(
    () =>
      filterByAuthAndPermissions(secondaryItems).filter(
        (item) => item.to !== '/' && item.to !== '/wishlists',
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [secondaryItems, session, sessionContext],
  );

  const switchLabel = isOwnerPortal ? 'Switch to guest' : 'Browse stays';
  const settingsRoute = isOwnerPortal ? '/owner/settings' : '/admin/account';

  const activePageTitle = useMemo(() => {
    if (pageTitle) return pageTitle;
    const allItems = [...visibleNavItems, ...portalSecondaryItems];
    const exact = allItems.find(
      (item) => (item.to.replace(/\/+$/, '') || '/') === normalizedPath,
    );
    if (exact) return exact.label;
    if (normalizedPath === settingsRoute) return 'Settings';
    if (
      normalizedPath === '/owner/listings/setup' ||
      normalizedPath === '/owner/listings/new'
    ) {
      return 'Add Property';
    }
    if (normalizedPath.startsWith('/owner/listings/') && normalizedPath.endsWith('/edit')) {
      return 'Property Editor';
    }
    if (normalizedPath.startsWith('/owner/listings/') && normalizedPath.endsWith('/calendar')) {
      return 'Calendar';
    }
    if (
      normalizedPath.startsWith('/owner/listings/') &&
      normalizedPath !== '/owner/listings/setup' &&
      normalizedPath !== '/owner/listings/new'
    ) {
      return 'Property Details';
    }
    const prefix = allItems
      .filter((item) => !item.end)
      .find((item) => normalizedPath.startsWith(`${item.to.replace(/\/+$/, '')}/`));
    return prefix?.label ?? portalName;
  }, [
    normalizedPath,
    pageTitle,
    portalName,
    portalSecondaryItems,
    settingsRoute,
    visibleNavItems,
  ]);

  const currentOutlet = useOutlet(isOwnerPortal ? ownerWorkspace : undefined);
  const liveContent = children ?? currentOutlet;

  const [displayPath, setDisplayPath] = useState(normalizedPath);
  const [exitingLayer, setExitingLayer] = useState<{
    key: string;
    node: React.ReactNode;
  } | null>(null);
  const transitionSeqRef = useRef(0);
  const lastRenderedRef = useRef<{ path: string; node: React.ReactNode }>({
    path: normalizedPath,
    node: liveContent,
  });

  // Capture outgoing view synchronously before paint to cross-dissolve without a 1-frame route flash
  useLayoutEffect(() => {
    if (normalizedPath === displayPath) {
      lastRenderedRef.current = { path: normalizedPath, node: liveContent };
      return;
    }

    const wasFocused =
      displayPath === '/owner/listings/setup' || displayPath === '/owner/listings/new';
    const isNowFocused =
      normalizedPath === '/owner/listings/setup' || normalizedPath === '/owner/listings/new';

    if (wasFocused || isNowFocused) {
      setExitingLayer(null);
      setDisplayPath(normalizedPath);
      lastRenderedRef.current = { path: normalizedPath, node: liveContent };
      return;
    }

    const outgoing = lastRenderedRef.current;
    transitionSeqRef.current += 1;
    setExitingLayer({
      key: `${outgoing.path}-${transitionSeqRef.current}`,
      node: outgoing.node,
    });
    setDisplayPath(normalizedPath);
    lastRenderedRef.current = { path: normalizedPath, node: liveContent };
  }, [displayPath, liveContent, normalizedPath]);

  useEffect(() => {
    if (!exitingLayer) return;
    const timer = window.setTimeout(() => {
      setExitingLayer(null);
    }, 240);
    return () => window.clearTimeout(timer);
  }, [exitingLayer]);
  const canCreateListing = isOwnerPortal && hasPermission('listing.write');
  const showNewListingButton =
    isOwnerPortal &&
    !ownerWorkspace.loading &&
    !ownerWorkspace.hasIncompleteListingOrSetup &&
    canCreateListing;

  const fullName =
    sessionContext?.profile.fullName ||
    session?.user.email?.split('@')[0] ||
    'Account';
  const shortName = fullName.trim().split(/\s+/)[0] || 'Account';
  const avatarInitial = fullName.trim().charAt(0).toUpperCase() || 'A';
  const [cachedAvatar, setCachedAvatar] = useState<string>(
    () => (typeof window !== 'undefined' ? window.localStorage.getItem('findstay_profile_avatar') || '' : ''),
  );
  useEffect(() => {
    const syncAvatar = () => {
      setCachedAvatar(
        window.localStorage.getItem('findstay_profile_avatar') ||
          sessionContext?.profile.avatarUrl ||
          '',
      );
    };
    window.addEventListener('findstay-avatar-changed', syncAvatar);
    return () => window.removeEventListener('findstay-avatar-changed', syncAvatar);
  }, [sessionContext]);
  const avatarSrc = cachedAvatar || sessionContext?.profile.avatarUrl || '';

  const searchableItems = useMemo(() => {
    const items: Array<{ to: string; label: string; group: string; icon: LucideIcon }> = [
      ...visibleNavItems.map((item) => ({
        to: item.to,
        label: item.label,
        group: portalBadge,
        icon: item.icon,
      })),
      ...portalSecondaryItems.map((item) => ({
        to: item.to,
        label: item.label,
        group: 'Workspace',
        icon: item.icon,
      })),
      { to: settingsRoute, label: 'Settings', group: 'Account', icon: Settings },
      { to: '/', label: switchLabel, group: 'Marketplace', icon: Compass },
    ];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.group.toLowerCase().includes(q),
    );
  }, [
    portalBadge,
    portalSecondaryItems,
    searchQuery,
    settingsRoute,
    switchLabel,
    visibleNavItems,
  ]);

  const matchingProperties = useMemo(() => {
    if (!isOwnerPortal) return [];
    const q = searchQuery.trim().toLowerCase();
    const list = ownerWorkspace.properties;
    if (!q) return list.slice(0, 4);
    return list
      .filter((prop) =>
        [prop.name, prop.areaName, prop.town, prop.accommodationTypeName]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q),
      )
      .slice(0, 6);
  }, [isOwnerPortal, ownerWorkspace.properties, searchQuery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isOwnerPortal && searchQuery.trim() && matchingProperties.length > 0) {
      navigate(`/owner/listings?q=${encodeURIComponent(searchQuery.trim())}`);
      setSearchOpen(false);
      return;
    }
    const firstMatch = searchableItems[0];
    if (firstMatch) {
      navigate(firstMatch.to);
      setSearchOpen(false);
    }
  };

  const handleSignOut = async () => {
    setMenuOpen(false);
    await signOut();
    showToast({ variant: 'info', title: 'Signed out' });
    navigate('/auth/sign-in');
  };

  const mobileBottomItems = visibleNavItems.slice(0, 4);

  return (
    <div className="relative flex min-h-screen w-full overflow-x-clip bg-canvas text-earth">
      {/* Full-Height Sticky Left Sidebar Rail (`md+`), keeping FindStay warm surface */}
      <aside
        aria-label={`${portalName} sidebar`}
        className="fs-warm-section fs-portal-rail sticky top-0 z-raised hidden w-52 shrink-0 flex-col md:flex"
      >
        {/* Top Brand Slot aligned beside the Workspace Header */}
        <div className="flex h-navbar shrink-0 items-center px-4">
          <BrandMark />
        </div>

        <nav aria-label={`${portalName} navigation`} className="flex min-h-0 flex-1 flex-col px-3 pb-5 pt-3">
          <div className="min-h-0 overflow-y-auto pr-1">
            <div className="space-y-1">
              {primarySectionLabel ? (
                <p className="px-3.5 pb-1 text-nano font-bold uppercase tracking-wider text-earth/45">
                  {primarySectionLabel}
                </p>
              ) : null}
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const { attention, count } = getSidebarItemAttention(item);
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `flex w-full items-center gap-3 rounded-full border px-3.5 py-2 text-left text-body-2 transition-colors ${attentionTileClass(
                        attention,
                        isActive,
                      )}`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          className={`h-5 w-5 shrink-0 transition-colors ${attentionIconClass(
                            attention,
                            isActive,
                          )}`}
                          weight="bold"
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.label}</span>
                        {typeof count === 'number' && count > 0 ? (
                          <span className="ml-auto rounded-full bg-terracotta-dark px-1.5 py-0.5 text-nano font-bold text-on-brand">
                            {count > 99 ? '99+' : count}
                          </span>
                        ) : null}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>

            {portalSecondaryItems.length > 0 || session ? (
              <div className="mt-4 space-y-1 pt-1">
                {secondarySectionLabel ? (
                  <p className="px-3.5 pb-1 text-nano font-bold uppercase tracking-wider text-earth/45">
                    {secondarySectionLabel}
                  </p>
                ) : null}
                {portalSecondaryItems.map((item) => {
                  const Icon = item.icon;
                  const { attention, count } = getSidebarItemAttention(item);
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      className={({ isActive }) =>
                        `flex w-full items-center gap-3 rounded-full border px-3.5 py-2 text-left text-body-2 transition-colors ${attentionTileClass(
                          attention,
                          isActive,
                        )}`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon
                            className={`h-5 w-5 shrink-0 transition-colors ${attentionIconClass(
                              attention,
                              isActive,
                            )}`}
                            weight="bold"
                            aria-hidden="true"
                          />
                          <span className="truncate">{item.label}</span>
                          {typeof count === 'number' && count > 0 ? (
                            <span className="ml-auto rounded-full bg-terracotta-dark px-1.5 py-0.5 text-nano font-bold text-on-brand">
                              {count > 99 ? '99+' : count}
                            </span>
                          ) : null}
                        </>
                      )}
                    </NavLink>
                  );
                })}

                {session ? (
                  <NavLink
                    to={settingsRoute}
                    className={({ isActive }) =>
                      `flex w-full items-center gap-3 rounded-full px-3.5 py-2 text-left text-body-2 transition-colors ${
                        isActive
                          ? 'bg-surface-card font-semibold text-earth shadow-sm'
                          : 'font-medium text-earth/90 hover:bg-surface-card/80 hover:text-earth'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Settings
                          className={`h-5 w-5 shrink-0 transition-colors ${
                            isActive ? 'text-status-info-fg' : 'text-earth/80'
                          }`}
                          weight="bold"
                          aria-hidden="true"
                        />
                        <span className="truncate">Settings</span>
                      </>
                    )}
                  </NavLink>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Spacer separating primary navigation from bottom switch & session actions */}
          <div className="min-h-4 flex-1" aria-hidden="true" />

          {/* Bottom-pinned Switch to guest CTA & Log out */}
          <div className="shrink-0 space-y-2 pt-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex w-full items-center gap-3 rounded-full bg-status-info-fg px-3.5 py-2 text-left text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-status-info-fg/90"
            >
              <Compass className="h-5 w-5 shrink-0" weight="bold" aria-hidden="true" />
              <span className="truncate">{switchLabel}</span>
            </button>

            {session ? (
              <div>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="flex w-full items-center gap-3 rounded-full px-3.5 py-2 text-left text-body-2 font-semibold text-status-error-fg transition-colors hover:bg-status-error-bg/60"
                >
                  <LogOut className="h-5 w-5 shrink-0" weight="bold" aria-hidden="true" />
                  <span>Log out</span>
                </button>
              </div>
            ) : null}
          </div>
        </nav>
      </aside>

      {/* Right Workspace Column: Focused Setup OR Sticky Topbar + Optional Second Sidebar + Content */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        {isFocusedSetupRoute ? (
          <main className="fs-wizard-slide-in relative flex min-h-0 min-w-0 flex-1 flex-col bg-surface-card">
            <ScopedRouteLoader />
            {liveContent}
          </main>
        ) : (
          <>
        <header
          className={`sticky top-0 z-sticky flex h-topbar w-full shrink-0 items-center justify-between gap-2 bg-surface-card px-3 sm:gap-5 sm:px-6 md:h-navbar lg:px-8 ${
            searchOpen ? 'shadow-sheet' : ''
          }`}
        >
              {/* Left Slot: Brand on mobile, Active Page Title on md+ */}
              <div className="flex min-w-0 items-center gap-2 md:w-44 md:shrink-0 lg:w-48">
                <div className="flex min-w-0 items-center gap-2 md:hidden">
              <BrandMark />
              <span className="hidden truncate font-ui text-caption font-semibold text-earth/75 sm:inline">
                {activePageTitle}
              </span>
            </div>
            <h1 className="hidden truncate font-ui text-ui-title font-semibold text-earth md:block">
              {activePageTitle}
            </h1>
          </div>

          {/* Center Slot: Quick jump search (hidden on focused property setup/edit forms) */}
          {showHeaderSearch ? (
          <div ref={searchRef} className="sm:relative sm:flex sm:min-w-0 sm:flex-1 sm:justify-center">
            <form
              onSubmit={handleSearchSubmit}
              role="search"
              aria-label={`Search ${portalName}`}
              className={`hidden h-9 w-full max-w-md items-center gap-2.5 rounded-full border pl-3.5 pr-3 transition-all sm:flex lg:max-w-lg ${
                searchOpen
                  ? 'border-border-subtle bg-surface-card text-earth shadow-md'
                  : 'border-border-subtle bg-canvas/80 text-earth shadow-sm hover:border-border-subtle hover:bg-surface-card'
              }`}
            >
              <Search className="h-4 w-4 shrink-0 text-earth/75" aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="text"
                inputMode="search"
                value={searchQuery}
                onFocus={() => {
                  setMenuOpen(false);
                  setSearchOpen(true);
                }}
                onClick={() => {
                  setMenuOpen(false);
                  setSearchOpen(true);
                }}
                onChange={(e) => {
                  handleTopSearchChange(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder={
                  isOwnerPortal
                    ? 'Search properties or owner section...'
                    : `Jump to ${portalBadge.toLowerCase()} section...`
                }
                aria-label={
                  isOwnerPortal
                    ? 'Search properties or owner section'
                    : `Jump to ${portalBadge.toLowerCase()} section`
                }
                aria-expanded={searchOpen}
                className="w-full min-w-0 bg-transparent text-body-2 font-medium text-earth placeholder:text-earth/65 focus:outline-none"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    handleTopSearchChange('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search text"
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-earth/60 hover:bg-surface-hover hover:text-earth"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </form>

            {searchOpen ? (
              <div
                role="region"
                aria-label={`${portalName} quick navigation`}
                className="fs-popover-in absolute inset-x-3 top-full z-top mt-2 max-w-lg overflow-hidden rounded-2xl border border-border-subtle bg-surface-card p-3 text-earth shadow-2xl sm:inset-x-0 sm:mx-auto sm:mt-2.5 sm:w-full sm:rounded-3xl"
              >
                {/* Mobile inline input inside popover (< sm) */}
                <form
                  onSubmit={handleSearchSubmit}
                  className="mb-2 flex h-9 items-center gap-2 rounded-full border border-border-subtle bg-canvas px-3 sm:hidden"
                >
                  <Search className="h-3.5 w-3.5 shrink-0 text-earth/65" aria-hidden="true" />
                  <input
                    type="text"
                    inputMode="search"
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => handleTopSearchChange(e.target.value)}
                    placeholder={
                      isOwnerPortal
                        ? 'Search properties or owner section...'
                        : `Jump to ${portalBadge.toLowerCase()} section...`
                    }
                    aria-label={
                      isOwnerPortal
                        ? 'Search properties or owner section'
                        : `Jump to ${portalBadge.toLowerCase()} section`
                    }
                    className="w-full min-w-0 bg-transparent text-caption font-medium text-earth placeholder:text-earth/60 focus:outline-none"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => handleTopSearchChange('')}
                      aria-label="Clear search text"
                      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-earth/60 hover:text-earth"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </form>

                {matchingProperties.length > 0 ? (
                  <div className="mb-2 border-b border-border-subtle pb-2">
                    <div className="mb-1 flex items-center justify-between gap-2 px-3 py-0.5">
                      <span className="font-display text-nano font-bold uppercase tracking-wider text-earth/60">
                        My Properties
                      </span>
                      {searchQuery.trim() ? (
                        <button
                          type="button"
                          onClick={() => {
                            navigate(`/owner/listings?q=${encodeURIComponent(searchQuery.trim())}`);
                            setSearchOpen(false);
                          }}
                          className="text-nano font-semibold text-status-info-fg hover:underline"
                        >
                          Filter list
                        </button>
                      ) : null}
                    </div>
                    <div className="space-y-0.5">
                      {matchingProperties.map((prop) => (
                        <button
                          key={prop.id}
                          type="button"
                          onClick={() => {
                            navigate(`/owner/listings/${prop.id}`);
                            setSearchOpen(false);
                          }}
                          className="flex w-full items-center justify-between gap-3 rounded-full px-3.5 py-2 text-left text-caption font-medium text-earth transition-colors hover:bg-surface-hover sm:text-body-2"
                        >
                          <span className="flex min-w-0 items-center gap-2.5 truncate">
                            <Building2
                              className="h-4 w-4 shrink-0 text-earth/75"
                              weight="duotone"
                              aria-hidden="true"
                            />
                            <span className="truncate">{prop.name}</span>
                          </span>
                          <span className="shrink-0 text-micro text-earth/55">
                            {prop.areaName || prop.town}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="mb-1 flex items-center justify-between gap-2 px-3 py-0.5">
                  <span className="shrink-0 whitespace-nowrap font-display text-nano font-bold uppercase tracking-wider text-earth/60">
                    Go to
                  </span>
                  {contextLabel ? (
                    <span className="min-w-0 truncate text-nano font-medium text-earth/55">
                      {contextLabel}
                    </span>
                  ) : null}
                </div>
                {searchableItems.length === 0 ? (
                  <p className="px-3 py-4 text-center text-caption text-earth/65">
                    No matching workspace sections.
                  </p>
                ) : (
                  <div className="space-y-0.5">
                    {searchableItems.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={`${item.to}-${item.label}`}
                          type="button"
                          onClick={() => {
                            navigate(item.to);
                            setSearchOpen(false);
                          }}
                          className="flex w-full items-center justify-between gap-3 rounded-full px-3.5 py-2 text-left text-caption font-medium text-earth transition-colors hover:bg-surface-hover sm:text-body-2"
                        >
                          <span className="flex items-center gap-2.5 truncate">
                            <Icon className="h-4 w-4 shrink-0 text-earth/75" weight="duotone" aria-hidden="true" />
                            <span className="truncate">{item.label}</span>
                          </span>
                          <span className="shrink-0 text-micro text-earth/55">{item.group}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : null}
          </div>
          ) : null}

          {/* Right Slot: Mobile Search trigger + New listing + Profile + Right-panel toggle + Mobile Menu */}
          <div className="flex shrink-0 items-center justify-end gap-1.5 sm:gap-2 md:w-44 lg:w-56">
            {showHeaderSearch ? (
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={() => {
                  setMenuOpen(false);
                  setSearchOpen((prev) => !prev);
                }}
                aria-label={`Search ${portalName}`}
                aria-expanded={searchOpen}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle bg-surface-card text-earth shadow-sm transition-colors hover:border-border-subtle hover:bg-surface-hover sm:hidden"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
            {showNewListingButton ? (
              <button
                type="button"
                onClick={() => navigate('/owner/listings/setup')}
                className="hidden h-9 items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-3.5 text-caption font-semibold text-earth shadow-sm transition-colors hover:border-border-subtle hover:bg-surface-hover sm:inline-flex"
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden lg:inline">Add property</span>
              </button>
            ) : null}

            {session ? (
              <div className="flex items-center">
                <button
                  type="button"
                  onClick={() => navigate(settingsRoute)}
                  aria-label={`Account settings (${fullName})`}
                  className="hidden h-9 items-center gap-2 rounded-full border border-border-subtle bg-surface-card pl-1 pr-3 text-caption font-semibold text-earth shadow-sm transition-all duration-base hover:border-border-subtle hover:bg-surface-hover active:scale-95 md:inline-flex"
                >
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-olive text-nano font-bold text-on-brand">
                    {avatarSrc ? (
                      <img src={avatarSrc} alt={fullName} className="h-full w-full object-cover" />
                    ) : (
                      avatarInitial
                    )}
                  </span>
                  <span className="max-w-28 truncate">{shortName}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleRightPanel}
                  disabled={!hasRightPanel}
                  tabIndex={hasRightPanel ? 0 : -1}
                  aria-hidden={!hasRightPanel}
                  aria-pressed={rightPanelOpen}
                  aria-label={rightPanelOpen ? 'Close side panel' : 'Open side panel'}
                  title={rightPanelOpen ? 'Close side panel' : 'Open side panel'}
                  className={`fs-right-panel-shell hidden h-10 shrink-0 items-center justify-center overflow-hidden rounded-xl active:scale-95 lg:inline-flex ${
                    hasRightPanel
                      ? rightPanelOpen
                        ? 'ml-2 w-10 border border-border-subtle bg-surface-card text-earth opacity-100 shadow-sm hover:bg-surface-hover'
                        : 'ml-2 w-10 border border-border-subtle bg-surface-card text-earth opacity-100 shadow-sm hover:bg-surface-hover'
                      : 'pointer-events-none ml-0 w-0 border-0 opacity-0'
                  }`}
                >
                  <PanelRight
                    className="h-5 w-5 shrink-0"
                    weight={rightPanelOpen ? 'duotone' : 'regular'}
                    aria-hidden="true"
                  />
                </button>
              </div>
            ) : null}

            {/* Mobile Hamburger Menu Button (< md where sidebar is hidden) */}
            {session ? (
              <div ref={menuRef} className="relative md:hidden">
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    setMenuOpen((prev) => !prev);
                  }}
                  aria-label={`${portalName} menu`}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle bg-surface-card text-earth shadow-sm transition-colors hover:border-border-subtle hover:bg-surface-hover sm:h-9 sm:w-9"
                >
                  <MenuTwoLine className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
                </button>

                {menuOpen ? (
                  <div
                    role="menu"
                    aria-label={`${portalName} menu options`}
                    className="fs-popover-in absolute right-0 top-full z-top mt-2.5 max-h-96 w-60 overflow-y-auto rounded-2xl border border-border-subtle bg-surface-card py-2 text-earth shadow-xl sm:w-64"
                  >
                    <div className="space-y-0.5 px-1.5">
                      {primarySectionLabel ? (
                        <p className="px-3 pb-1 pt-0.5 text-nano font-bold uppercase tracking-wider text-earth/45">
                          {primarySectionLabel}
                        </p>
                      ) : null}
                      {visibleNavItems.map((item) => {
                        const Icon = item.icon;
                        return (
                          <NavLink
                            key={item.to}
                            to={item.to}
                            end={item.end}
                            role="menuitem"
                            onClick={() => setMenuOpen(false)}
                            className={({ isActive }) =>
                              `flex items-center gap-3 rounded-xl px-3 py-2 text-caption transition-colors ${
                                isActive
                                  ? 'bg-ivory font-bold text-earth'
                                  : 'font-semibold text-earth hover:bg-surface-hover'
                              }`
                            }
                          >
                            <Icon className="h-4 w-4 shrink-0 text-earth/75" weight="duotone" aria-hidden="true" />
                            <span className="truncate">{item.label}</span>
                          </NavLink>
                        );
                      })}
                    </div>

                    <div className="mt-2 space-y-0.5 px-1.5">
                      {secondarySectionLabel ? (
                        <p className="px-3 pb-1 pt-0.5 text-nano font-bold uppercase tracking-wider text-earth/45">
                          {secondarySectionLabel}
                        </p>
                      ) : null}
                      {portalSecondaryItems.map((item) => {
                        const Icon = item.icon;
                        return (
                          <NavLink
                            key={item.to}
                            to={item.to}
                            end={item.end}
                            role="menuitem"
                            onClick={() => setMenuOpen(false)}
                            className={({ isActive }) =>
                              `flex items-center gap-3 rounded-xl px-3 py-2 text-caption transition-colors ${
                                isActive
                                  ? 'bg-ivory font-bold text-earth'
                                  : 'font-semibold text-earth hover:bg-surface-hover'
                              }`
                            }
                          >
                            <Icon className="h-4 w-4 shrink-0 text-earth/75" weight="duotone" aria-hidden="true" />
                            <span className="truncate">{item.label}</span>
                          </NavLink>
                        );
                      })}
                      <NavLink
                        to={settingsRoute}
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 rounded-xl px-3 py-2 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                      >
                        <Settings className="h-4 w-4 shrink-0 text-earth/75" weight="duotone" aria-hidden="true" />
                        <span>Settings</span>
                      </NavLink>
                    </div>

                    <div className="mt-2 space-y-1.5 px-2 pt-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          navigate('/');
                        }}
                        className="flex w-full items-center gap-3 rounded-full bg-status-info-fg px-3.5 py-2 text-left text-caption font-semibold text-on-brand shadow-sm transition-colors hover:bg-status-info-fg/90"
                      >
                        <Compass className="h-4 w-4 shrink-0" weight="duotone" aria-hidden="true" />
                        <span>{switchLabel}</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleSignOut()}
                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-caption font-semibold text-status-error-fg transition-colors hover:bg-status-error-bg/40"
                      >
                        <LogOut className="h-4 w-4 shrink-0" weight="duotone" aria-hidden="true" />
                        <span>Log out</span>
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </header>

        {/* Workspace Split Body: Optional Second Sidebar + Main Content */}
        <div className="flex min-h-0 flex-1 items-stretch">
          {activeSubnav ? (
            <aside
              aria-label={activeSubnav.ariaLabel}
              className="fs-sidebar-panel sticky top-navbar z-raised hidden w-48 shrink-0 flex-col bg-ivory/45 px-3 py-5 md:flex lg:w-52"
            >
              <nav aria-label={activeSubnav.ariaLabel} className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-0 space-y-1 overflow-y-auto pr-0.5">
                  {activeSubnav.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeSubnav.activeId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-current={active ? 'page' : undefined}
                        onClick={() => activeSubnav.onSelect(item.id)}
                        className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-body-2 transition-all ${attentionTileClass(
                          item.attention,
                          active,
                        )}`}
                      >
                        {Icon ? (
                          <Icon
                            className={`h-5 w-5 shrink-0 transition-colors ${attentionIconClass(
                              item.attention,
                              active,
                            )}`}
                            weight="bold"
                            aria-hidden="true"
                          />
                        ) : null}
                        <span className="truncate">{item.label}</span>
                        {item.badge !== undefined ? (
                          <span
                            className={`ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-nano font-bold ${
                              item.badgeTone === 'warning'
                                ? 'bg-status-warning-bg text-status-warning-fg'
                                : item.badgeTone === 'error'
                                  ? 'bg-status-error-bg text-status-error-fg'
                                  : item.badgeTone === 'info'
                                    ? 'bg-status-info-bg text-status-info-fg'
                                    : item.badgeTone === 'success'
                                      ? 'bg-status-success-bg text-status-success-fg'
                                      : active
                                        ? 'bg-ivory text-earth'
                                        : 'bg-surface-muted text-earth/70'
                            }`}
                          >
                            {item.badgeTone === 'warning' || item.badgeTone === 'error' ? (
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  item.badgeTone === 'error'
                                    ? 'bg-status-error-fg'
                                    : 'bg-status-warning-fg'
                                }`}
                                aria-hidden="true"
                              />
                            ) : null}
                            <span>{item.badge}</span>
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                {activeSubnav.footerAction ? (
                  <div className="mt-auto shrink-0 pt-3">
                    <button
                      type="button"
                      disabled={activeSubnav.footerAction.disabled}
                      onClick={activeSubnav.footerAction.onClick}
                      className="flex w-full items-center justify-center rounded-xl border border-border-subtle bg-surface-card px-3 py-2 text-caption font-semibold text-earth shadow-sm transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {activeSubnav.footerAction.label}
                    </button>
                  </div>
                ) : null}
              </nav>
            </aside>
          ) : null}

          <main className="relative min-w-0 flex-1 px-3 py-3.5 pb-24 sm:px-6 sm:py-6 sm:pb-10 lg:px-8">
            <ScopedRouteLoader />
            {activeSubnav ? (
              <div
                aria-label={activeSubnav.ariaLabel}
                className="fs-no-scrollbar mb-3.5 flex items-center gap-1.5 overflow-x-auto pb-0.5 md:hidden"
              >
                {activeSubnav.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeSubnav.activeId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => activeSubnav.onSelect(item.id)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-micro font-semibold transition-colors sm:px-3.5 sm:py-1.5 sm:text-caption ${
                        item.attention
                          ? attentionTileClass(item.attention, active)
                          : active
                            ? 'border-border-subtle bg-earth text-on-brand'
                            : 'border-border-subtle bg-surface-card text-earth hover:bg-surface-hover'
                      }`}
                    >
                      {Icon ? <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
                      <span>{item.label}</span>
                      {item.badge !== undefined ? (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-nano font-bold ${
                            item.badgeTone === 'warning'
                              ? 'bg-status-warning-bg text-status-warning-fg'
                              : item.badgeTone === 'error'
                                ? 'bg-status-error-bg text-status-error-fg'
                                : item.badgeTone === 'info'
                                  ? 'bg-status-info-bg text-status-info-fg'
                                  : item.badgeTone === 'success'
                                    ? 'bg-status-success-bg text-status-success-fg'
                                    : 'bg-ivory/25'
                          }`}
                        >
                          {item.badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
                {activeSubnav.footerAction ? (
                  <button
                    type="button"
                    disabled={activeSubnav.footerAction.disabled}
                    onClick={activeSubnav.footerAction.onClick}
                    className="ml-auto inline-flex shrink-0 items-center rounded-full border border-border-subtle bg-surface-card px-3 py-1 text-micro font-semibold text-earth shadow-sm transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50 sm:px-3.5 sm:py-1.5 sm:text-caption"
                  >
                    {activeSubnav.footerAction.label}
                  </button>
                ) : null}
              </div>
            ) : null}

            <div className="relative min-w-0">
              {exitingLayer ? (
                <div
                  key={exitingLayer.key}
                  aria-hidden="true"
                  className="fs-route-fade-out pointer-events-none absolute inset-x-0 top-0"
                >
                  <PortalExitingContext.Provider value={true}>
                    {exitingLayer.node}
                  </PortalExitingContext.Provider>
                </div>
              ) : null}
              <div
                key={normalizedPath}
                className={`fs-route-fade-in relative z-raised ${exitingLayer ? 'has-exit' : ''}`}
              >
                {liveContent}
              </div>
            </div>
          </main>
        </div>
          </>
        )}
      </div>

      {/* Floating Raised Mobile Bottom Navigation Pill (< sm) */}
      {!isFocusedSetupRoute && mobileBottomItems.length > 0 ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-3 z-sticky flex justify-center px-4 sm:hidden">
          <nav
            aria-label={`${portalName} mobile navigation`}
            className="pointer-events-auto inline-flex h-11 items-center gap-0.5 rounded-full border border-border-subtle bg-surface-card/95 px-2 shadow-md backdrop-blur"
          >
            {mobileBottomItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `relative flex flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-full px-3 py-1 text-nano transition-colors ${
                      isActive
                        ? 'bg-status-info-bg font-semibold text-earth'
                        : 'font-medium text-earth/65 hover:text-earth'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        className={`h-4 w-4 shrink-0 transition-colors ${
                          isActive ? 'text-status-info-fg' : 'text-earth/65'
                        }`}
                        weight="bold"
                        aria-hidden="true"
                      />
                      <span>{item.mobileLabel ?? item.shortLabel ?? item.label}</span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>
      ) : null}
    </div>
  );
};

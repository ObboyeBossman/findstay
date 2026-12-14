import React, { useEffect, useRef, useState } from 'react';
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import {
  HelpCircle,
  Home,
  LogOut,
  Menu,
  Settings,
  UserCircle,
  type LucideIcon,
} from 'lucide-react';
import { filterNavItems, useAuth, type AccessRequirement } from '../features/identity';
import { BrandMark } from './BrandMark';
import { useToast } from './ui';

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

function getFirstInitial(nameOrEmail: string): string {
  const trimmed = nameOrEmail.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() : 'A';
}

/**
 * Calm, FindStay-native Hosting / Admin Portal Shell:
 * - Left: FindStay BrandMark + subtle portal pill (`Host` / `Admin`).
 * - Center (`md+`): Clean, breathable horizontal text tabs with a warm
 *   terracotta bottom underline (`Overview`, `Listings`, `Calendar`,
 *   `Verification`, `Team`).
 * - Right: `Browse stays`, soft circular initial avatar (`A`), and circular
 *   `☰` button opening the grouped account & workspace dropdown.
 * - Mobile (`< sm`): Compact raised floating bottom navigation pill.
 */
export const PortalShell: React.FC<PortalShellProps> = ({
  portalName,
  navItems,
  secondaryItems,
  children,
}) => {
  const { showToast } = useToast();
  const { session, sessionContext, signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const [cachedAvatar, setCachedAvatar] = useState<string>(() => {
    return localStorage.getItem('findstay_profile_avatar') || '';
  });

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handleAvatarChange = () => {
      setCachedAvatar(
        localStorage.getItem('findstay_profile_avatar') ||
          sessionContext?.profile.avatarUrl ||
          '',
      );
    };
    window.addEventListener('findstay-avatar-changed', handleAvatarChange);
    return () =>
      window.removeEventListener('findstay-avatar-changed', handleAvatarChange);
  }, [sessionContext]);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const filterByAuthAndPermissions = (items: readonly PortalNavItem[]): PortalNavItem[] =>
    filterNavItems(items, sessionContext).filter((item) => {
      if (item.authState === 'authenticated') return Boolean(session);
      if (item.authState === 'anonymous') return !session;
      return true;
    });

  const visibleNavItems = filterByAuthAndPermissions(navItems);
  const visibleSecondaryItems = filterByAuthAndPermissions(secondaryItems);

  const displayName =
    sessionContext?.profile.fullName ||
    session?.user.email?.split('@')[0] ||
    'Account';
  const avatarSrc = cachedAvatar || sessionContext?.profile.avatarUrl || '';
  const initial = getFirstInitial(displayName);

  const handleSignOut = async () => {
    setMenuOpen(false);
    await signOut();
    showToast({ variant: 'info', title: 'Signed out' });
    navigate('/auth/sign-in');
  };

  const mobileBottomItems = visibleNavItems.slice(0, 4);

  return (
    <div className="flex min-h-screen w-full flex-col overflow-x-clip bg-canvas text-earth">
      {/* Calm Centered-Tab Hosting Top Navigation Bar */}
      <header className="sticky top-0 z-sticky border-b border-border-subtle bg-surface-card/95 backdrop-blur">
        <div className="mx-auto flex h-12 w-full max-w-7xl items-center justify-between gap-2 px-3 sm:h-16 sm:gap-3 sm:px-6">
          {/* Left: FindStay Brand */}
          <div className="shrink-0">
            <BrandMark />
          </div>

          {/* Center: Clean Horizontal Navigation Tabs (md+) */}
          <nav
            aria-label={`${portalName} navigation`}
            className="hidden h-full items-center gap-6 md:flex lg:gap-8"
          >
            {visibleNavItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `relative inline-flex h-full items-center border-b-2 px-1 text-caption transition-colors ${
                    isActive
                      ? 'border-terracotta-dark font-bold text-earth'
                      : 'border-transparent font-medium text-earth/60 hover:text-earth'
                  }`
                }
              >
                <span className="whitespace-nowrap">{item.shortLabel ?? item.label}</span>
                {typeof item.badgeCount === 'number' && item.badgeCount > 0 ? (
                  <span className="ml-1.5 rounded-full bg-terracotta-dark px-1.5 py-0.5 text-nano font-bold text-on-brand">
                    {item.badgeCount > 99 ? '99+' : item.badgeCount}
                  </span>
                ) : null}
              </NavLink>
            ))}
          </nav>

          {/* Right: Browse Stays + Circular Avatar + Circular Menu Dropdown */}
          {session ? (
            <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
              <Link
                to="/"
                className="hidden rounded-full px-3.5 py-2 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover sm:inline-flex"
              >
                Browse stays
              </Link>

              <Link
                to="/profile"
                aria-label={`Open profile (${displayName})`}
                className="hidden h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-status-success-bg font-display text-caption font-bold text-status-success-fg transition-opacity hover:opacity-90 sm:inline-flex"
              >
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt={displayName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  initial
                )}
              </Link>

              <div ref={menuRef} className="relative">
                {/* Mobile (< sm): Combined Single Account & Menu Pill */}
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-label={`${portalName} menu (${displayName})`}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card py-1 pl-2.5 pr-1 text-earth shadow-sm transition-colors hover:bg-surface-hover sm:hidden"
                >
                  <Menu className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="inline-flex h-6 w-6 items-center justify-center overflow-hidden rounded-full bg-status-success-bg font-display text-nano font-bold text-status-success-fg">
                    {avatarSrc ? (
                      <img
                        src={avatarSrc}
                        alt={displayName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      initial
                    )}
                  </span>
                </button>

                {/* Desktop (sm+): Circular Menu Button */}
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-label={`${portalName} menu`}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  className="hidden h-9 w-9 items-center justify-center rounded-full border border-border-subtle bg-surface-muted text-earth transition-colors hover:bg-surface-hover sm:inline-flex"
                >
                  <Menu className="h-4 w-4" aria-hidden="true" />
                </button>

                {menuOpen ? (
                  <div
                    role="menu"
                    aria-label={`${portalName} menu options`}
                    className="absolute right-0 top-full z-top mt-2.5 max-h-96 w-64 overflow-y-auto rounded-2xl border border-border-subtle bg-surface-card py-2 shadow-xl"
                  >
                    {/* Group 1: Portal Primary Routes */}
                    <div className="space-y-0.5 px-1.5">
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
                              `flex items-center gap-3 rounded-xl px-3 py-2.5 text-caption transition-colors ${
                                isActive
                                  ? 'bg-ivory font-bold text-earth'
                                  : 'font-semibold text-earth hover:bg-surface-hover'
                              }`
                            }
                          >
                            <Icon className="h-4 w-4 shrink-0 text-earth/75" aria-hidden="true" />
                            <span className="truncate">{item.label}</span>
                          </NavLink>
                        );
                      })}
                    </div>

                    {/* Group 2: Marketplace & Alerts */}
                    {visibleSecondaryItems.length > 0 ? (
                      <>
                        <div className="my-1.5 border-t border-border-subtle" />
                        <div className="space-y-0.5 px-1.5">
                          {visibleSecondaryItems.map((item) => {
                            const Icon = item.icon;
                            return (
                              <NavLink
                                key={item.to}
                                to={item.to}
                                end={item.end}
                                role="menuitem"
                                onClick={() => setMenuOpen(false)}
                                className={({ isActive }) =>
                                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-caption transition-colors ${
                                    isActive
                                      ? 'bg-ivory font-bold text-earth'
                                      : 'font-semibold text-earth hover:bg-surface-hover'
                                  }`
                                }
                              >
                                <Icon
                                  className="h-4 w-4 shrink-0 text-earth/75"
                                  aria-hidden="true"
                                />
                                <span className="truncate">{item.label}</span>
                              </NavLink>
                            );
                          })}
                        </div>
                      </>
                    ) : null}

                    {/* Group 3: Account & Settings */}
                    <div className="my-1.5 border-t border-border-subtle" />
                    <div className="space-y-0.5 px-1.5">
                      <Link
                        to="/profile"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                      >
                        <UserCircle className="h-4 w-4 shrink-0 text-earth/75" aria-hidden="true" />
                        <span>Profile</span>
                      </Link>
                      <Link
                        to="/profile"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                      >
                        <Settings className="h-4 w-4 shrink-0 text-earth/75" aria-hidden="true" />
                        <span>Account settings</span>
                      </Link>
                      <Link
                        to="/privacy"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                      >
                        <HelpCircle className="h-4 w-4 shrink-0 text-earth/75" aria-hidden="true" />
                        <span>Privacy &amp; Help</span>
                      </Link>
                    </div>

                    {/* Group 4: Browse Stays Promo Card */}
                    <div className="my-1.5 border-t border-border-subtle" />
                    <div className="px-1.5">
                      <Link
                        to="/"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-surface-hover"
                      >
                        <div className="min-w-0">
                          <p className="text-caption font-bold text-earth">Browse stays</p>
                          <p className="text-nano text-earth/65">
                            Explore verified stays across Ghana.
                          </p>
                        </div>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-ivory text-terracotta-dark">
                          <Home className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        </span>
                      </Link>
                    </div>

                    {/* Group 5: Log Out */}
                    <div className="my-1.5 border-t border-border-subtle" />
                    <div className="px-1.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleSignOut()}
                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-caption font-semibold text-status-error-fg transition-colors hover:bg-status-error-bg/40"
                      >
                        <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Log out</span>
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </header>

      {/* Full-Width Portal Content */}
      <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 px-3 py-3.5 pb-20 sm:px-6 sm:py-7 sm:pb-10">
        {children ?? <Outlet />}
      </main>

      {/* Floating Raised Mobile Bottom Navigation Pill (< sm) */}
      {mobileBottomItems.length > 0 ? (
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
                    `relative flex flex-col items-center justify-center gap-0.5 whitespace-nowrap px-2 py-1 text-nano font-medium transition-colors ${
                      isActive ? 'font-semibold text-terracotta-dark' : 'text-earth/65 hover:text-earth'
                    }`
                  }
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{item.mobileLabel ?? item.shortLabel ?? item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>
      ) : null}
    </div>
  );
};

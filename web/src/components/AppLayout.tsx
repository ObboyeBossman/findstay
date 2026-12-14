import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Building2,
  Heart,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  UserCircle,
} from 'lucide-react';
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { useAuth } from '../features/identity';
import { BrandMark } from './BrandMark';
import { useToast } from './ui';

function getFirstInitial(nameOrEmail: string): string {
  const trimmed = nameOrEmail.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() : 'A';
}

/**
 * Marketplace Layout:
 * - Clean minimal top bar (`FindStay` on the left; auth links when signed out,
 *   or Airbnb-style `Switch to hosting` + `A` avatar + circular `☰` dropdown menu
 *   when signed in — no left sidebar cluttering the marketplace).
 * - Mobile (`< sm`): compact raised floating bottom navigation pill.
 */
export const AppLayout: React.FC = () => {
  const {
    session,
    sessionContext,
    canAccessOwnerPortal,
    canAccessAdminPortal,
    hasPermission,
    signOut,
  } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [cachedAvatar, setCachedAvatar] = useState<string>(() => {
    return localStorage.getItem('findstay_profile_avatar') || '';
  });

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
    setMenuOpen(false);
  }, [pathname]);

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

  const isSavedView = pathname === '/wishlists';
  const isExploreView = pathname === '/';

  const displayName =
    sessionContext?.profile.fullName ||
    session?.user.email?.split('@')[0] ||
    'Account';
  const avatarSrc = cachedAvatar || sessionContext?.profile.avatarUrl || '';
  const initial = getFirstInitial(displayName);
  const canViewNotifications = hasPermission('notification.read');

  const portalSwitch = canAccessOwnerPortal
    ? { to: '/owner', label: 'Switch to hosting', mobileLabel: 'Hosting' }
    : canAccessAdminPortal
      ? { to: '/admin', label: 'Admin Portal', mobileLabel: 'Admin' }
      : null;

  const handleSignOut = async () => {
    setMenuOpen(false);
    await signOut();
    showToast({ variant: 'info', title: 'Signed out' });
    navigate('/auth/sign-in');
  };

  return (
    <div className="flex min-h-screen w-full flex-col overflow-x-clip bg-canvas text-earth">
      {/* Clean Minimal Top Bar */}
      <header className="sticky top-0 z-sticky border-b border-border-subtle bg-surface-card/95 backdrop-blur">
        <div className="mx-auto flex h-11 w-full max-w-7xl items-center justify-between gap-2 px-4 sm:h-14 sm:gap-4 sm:px-6">
          {/* Left: Brand */}
          <div className="shrink-0">
            <BrandMark />
          </div>

          {/* Right: Role-based Portal Switch + Avatar + Circular Menu Dropdown (signed in) OR Auth Links */}
          {session ? (
            <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
              {portalSwitch ? (
                <Link
                  to={portalSwitch.to}
                  className="hidden rounded-full px-3.5 py-2 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover sm:inline-flex"
                >
                  {portalSwitch.label}
                </Link>
              ) : null}

              <Link
                to="/profile"
                aria-label={`Open profile (${displayName})`}
                className="hidden h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-status-success-bg font-display text-caption font-bold text-status-success-fg transition-opacity hover:opacity-90 sm:inline-flex"
              >
                {avatarSrc ? (
                  <img src={avatarSrc} alt={displayName} className="h-full w-full object-cover" />
                ) : (
                  initial
                )}
              </Link>

              <div ref={menuRef} className="relative">
                {/* Mobile (< sm): Combined Single Account & Menu Pill */}
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-label={`Account menu (${displayName})`}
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
                  aria-label="Main menu"
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  className="hidden h-9 w-9 items-center justify-center rounded-full border border-border-subtle bg-surface-muted text-earth transition-colors hover:bg-surface-hover sm:inline-flex"
                >
                  <Menu className="h-4 w-4" aria-hidden="true" />
                </button>

                {menuOpen ? (
                  <div
                    role="menu"
                    aria-label="Account menu"
                    className="absolute right-0 top-full z-top mt-2.5 w-64 overflow-hidden rounded-2xl border border-border-subtle bg-surface-card py-2 shadow-xl"
                  >
                    {/* Group 1: Core Guest Links */}
                    <div className="space-y-0.5 px-1.5">
                      <Link
                        to="/wishlists"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                      >
                        <Heart className="h-4 w-4 shrink-0 text-earth/75" aria-hidden="true" />
                        <span>Wishlists</span>
                      </Link>

                      <Link
                        to="/profile"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                      >
                        <UserCircle className="h-4 w-4 shrink-0 text-earth/75" aria-hidden="true" />
                        <span>Profile</span>
                      </Link>
                    </div>

                    <div className="my-1.5 border-t border-border-subtle" />

                    {/* Group 2: Notifications, Settings & Help */}
                    <div className="space-y-0.5 px-1.5">
                      {canViewNotifications ? (
                        <Link
                          to="/notifications"
                          role="menuitem"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                        >
                          <Bell className="h-4 w-4 shrink-0 text-earth/75" aria-hidden="true" />
                          <span>Notifications</span>
                        </Link>
                      ) : null}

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

                    {/* Group 3: Portal Switcher (only shown for registered Owners/Staff or Admins) */}
                    {canAccessOwnerPortal || canAccessAdminPortal ? (
                      <>
                        <div className="my-1.5 border-t border-border-subtle" />
                        <div className="space-y-0.5 px-1.5">
                          {canAccessOwnerPortal ? (
                            <>
                              <Link
                                to="/owner"
                                role="menuitem"
                                onClick={() => setMenuOpen(false)}
                                className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-surface-hover"
                              >
                                <div className="min-w-0">
                                  <p className="text-caption font-bold text-earth">
                                    Switch to hosting
                                  </p>
                                  <p className="text-nano text-earth/65">
                                    Manage listings, rates &amp; calendar.
                                  </p>
                                </div>
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-ivory text-terracotta-dark">
                                  <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                                </span>
                              </Link>
                              <Link
                                to="/owner/listings"
                                role="menuitem"
                                onClick={() => setMenuOpen(false)}
                                className="flex items-center gap-3 rounded-xl px-3 py-2 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                              >
                                <Building2
                                  className="h-4 w-4 shrink-0 text-earth/75"
                                  aria-hidden="true"
                                />
                                <span>My Listings</span>
                              </Link>
                            </>
                          ) : (
                            <Link
                              to="/admin"
                              role="menuitem"
                              onClick={() => setMenuOpen(false)}
                              className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-surface-hover"
                            >
                              <div className="min-w-0">
                                <p className="text-caption font-bold text-earth">Admin Portal</p>
                                <p className="text-nano text-earth/65">
                                  Review queue, users &amp; settings.
                                </p>
                              </div>
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-ivory text-terracotta-dark">
                                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                              </span>
                            </Link>
                          )}
                        </div>
                      </>
                    ) : null}

                    <div className="my-1.5 border-t border-border-subtle" />

                    {/* Group 4: Sign Out */}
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
          ) : (
            <nav aria-label="Primary navigation" className="hidden items-center gap-1.5 sm:flex">
              <NavLink
                to="/wishlists"
                className="inline-flex min-h-touch items-center rounded-full px-3 py-2 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
              >
                <span>Wishlists</span>
              </NavLink>
              <NavLink
                to="/auth/sign-up?role=owner"
                className="inline-flex min-h-touch items-center rounded-full px-3 py-2 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
              >
                <span>List Your Property</span>
              </NavLink>
              <Link
                to="/auth/sign-in"
                className="inline-flex min-h-touch items-center rounded-full px-3 py-2 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
              >
                Log In
              </Link>
              <Link
                to="/auth/sign-up"
                className="inline-flex min-h-touch items-center rounded-full px-3 py-2 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
              >
                Sign Up
              </Link>
            </nav>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-4 pb-24 sm:px-6 sm:py-6 sm:pb-8">
        <Outlet />
      </main>

      {/* Floating Raised Mobile Bottom Navigation Pill (< sm) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-3 z-sticky flex justify-center px-4 sm:hidden">
        <nav
          aria-label="Mobile navigation"
          className="pointer-events-auto inline-flex h-11 items-center gap-0.5 rounded-full border border-border-subtle bg-surface-card/95 px-2 shadow-md backdrop-blur"
        >
          <button
            type="button"
            onClick={() => navigate('/')}
            className={`flex flex-col items-center justify-center gap-0.5 whitespace-nowrap px-2 py-1 text-nano font-medium transition-colors ${
              isExploreView ? 'text-terracotta-dark' : 'text-earth/65 hover:text-earth'
            }`}
          >
            <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Explore</span>
          </button>

          <NavLink
            to="/wishlists"
            className={`flex flex-col items-center justify-center gap-0.5 whitespace-nowrap px-2 py-1 text-nano font-medium transition-colors ${
              isSavedView ? 'text-terracotta-dark' : 'text-earth/65 hover:text-earth'
            }`}
          >
            <Heart className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Saved</span>
          </NavLink>

          {!session || portalSwitch ? (
            <NavLink
              to={portalSwitch ? portalSwitch.to : '/auth/sign-up?role=owner'}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 whitespace-nowrap px-2 py-1 text-nano font-medium transition-colors ${
                  isActive ? 'text-terracotta-dark' : 'text-earth/65 hover:text-earth'
                }`
              }
            >
              <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{portalSwitch ? portalSwitch.mobileLabel : 'Host'}</span>
            </NavLink>
          ) : null}

          <NavLink
            to={session ? '/profile' : '/auth/sign-in'}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 whitespace-nowrap px-2 py-1 text-nano font-medium transition-colors ${
                isActive ? 'text-terracotta-dark' : 'text-earth/65 hover:text-earth'
              }`
            }
          >
            <UserCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{session ? 'Profile' : 'Log in'}</span>
          </NavLink>
        </nav>
      </div>
    </div>
  );
};

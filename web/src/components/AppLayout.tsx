import React from 'react';
import {
  Building2,
  Heart,
  LogOut,
  Search,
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
import { NotificationBell } from '../features/notification';
import { BrandMark } from './BrandMark';
import { useToast } from './ui';

/**
 * Marketplace guest layout:
 * - Desktop (sm+): clean top bar with BrandMark on the left and Wishlists,
 *   List Your Property, Log In, and Sign Up on the right.
 * - Phone (< sm): clean top header with BrandMark only, and an Airbnb-style
 *   bottom navigation bar (Explore, Wishlists, Log in / Profile) locked at the bottom.
 */
export const AppLayout: React.FC = () => {
  const { showToast } = useToast();
  const {
    session,
    sessionContext,
    canAccessOwnerPortal,
    canAccessAdminPortal,
    signOut,
  } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const isSavedView = pathname === '/wishlists';
  const isExploreView = pathname === '/';

  const [cachedAvatar, setCachedAvatar] = React.useState<string>(() => {
    return localStorage.getItem('findstay_profile_avatar') || '';
  });

  React.useEffect(() => {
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

  const handleSignOut = async () => {
    await signOut();
    showToast({ variant: 'info', title: 'Signed out' });
    navigate('/');
  };

  const displayName =
    sessionContext?.profile.fullName ||
    session?.user.email?.split('@')[0] ||
    'Account';

  return (
    <div className="flex min-h-screen w-full flex-col overflow-x-clip bg-canvas text-earth">
      {/* Clean Minimal Marketplace Top Bar */}
      <header className="sticky top-0 z-sticky border-b border-border-subtle bg-surface-card/95 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6">
          {/* Brand */}
          <div className="shrink-0">
            <BrandMark />
          </div>

          {/* Mobile-only compact notification bell if signed in */}
          {session ? (
            <div className="flex items-center gap-1 sm:hidden">
              <NotificationBell />
            </div>
          ) : null}

          {/* Desktop Right Navigation & Account Links (moved to bottom bar on phone) */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-2 sm:flex"
          >
            <NavLink
              to="/wishlists"
              className="inline-flex min-h-touch items-center gap-1.5 rounded-full px-3 py-2 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
            >
              <span>Wishlists</span>
            </NavLink>

            <NavLink
              to={
                canAccessOwnerPortal
                  ? '/owner'
                  : session
                    ? '/profile?tab=organisation'
                    : '/auth/sign-up?role=owner'
              }
              className="inline-flex min-h-touch items-center gap-1.5 rounded-full px-3 py-2 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
            >
              <span>
                {canAccessOwnerPortal ? 'Owner Portal' : 'List Your Property'}
              </span>
            </NavLink>

            {canAccessAdminPortal ? (
              <NavLink
                to="/admin"
                className="inline-flex min-h-touch items-center gap-1.5 rounded-full bg-ivory px-3 py-2 text-caption font-semibold text-earth transition-colors hover:bg-surface-muted"
              >
                <ShieldCheck className="h-4 w-4 text-terracotta-dark" aria-hidden="true" />
                <span>Admin</span>
              </NavLink>
            ) : null}

            {!session ? (
              <div className="flex items-center gap-2">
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
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <NotificationBell />
                <Link
                  to="/profile"
                  className="inline-flex min-h-touch items-center gap-2 rounded-full border border-border-subtle bg-surface-card py-1 pl-1.5 pr-3 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                >
                  <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-olive text-micro font-bold text-on-brand">
                    {cachedAvatar ? (
                      <img
                        src={cachedAvatar}
                        alt={displayName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      displayName.charAt(0).toUpperCase()
                    )}
                  </span>
                  <span className="hidden max-w-28 truncate md:inline">
                    {displayName}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  aria-label="Sign out"
                  className="inline-flex min-h-touch min-w-touch items-center justify-center rounded-full text-earth/75 transition-colors hover:bg-surface-hover hover:text-earth"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-4 pb-24 sm:px-6 sm:py-6 sm:pb-8">
        <Outlet />
      </main>

      {/* Mobile Bottom Navigation Bar (< sm): compact Explore, Wishlists, Host, Log in / Profile */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-sticky flex h-bottomnav items-center justify-around border-t border-border-subtle bg-surface-card px-2 sm:hidden"
      >
        <button
          type="button"
          onClick={() => navigate('/')}
          className={`flex min-h-touch min-w-touch flex-col items-center justify-center gap-0.5 px-2 py-1 text-nano font-medium transition-colors ${
            isExploreView ? 'text-terracotta-dark' : 'text-earth/65 hover:text-earth'
          }`}
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          <span>Explore</span>
        </button>

        <NavLink
          to="/wishlists"
          className={`flex min-h-touch min-w-touch flex-col items-center justify-center gap-0.5 px-2 py-1 text-nano font-medium transition-colors ${
            isSavedView ? 'text-terracotta-dark' : 'text-earth/65 hover:text-earth'
          }`}
        >
          <Heart className="h-4 w-4" aria-hidden="true" />
          <span>Wishlists</span>
        </NavLink>

        {!canAccessAdminPortal ? (
          <NavLink
            to={
              canAccessOwnerPortal
                ? '/owner'
                : session
                  ? '/profile?tab=organisation'
                  : '/auth/sign-up?role=owner'
            }
            className={({ isActive }) =>
              `flex min-h-touch min-w-touch flex-col items-center justify-center gap-0.5 px-2 py-1 text-nano font-medium transition-colors ${
                isActive ? 'text-terracotta-dark' : 'text-earth/65 hover:text-earth'
              }`
            }
          >
            <Building2 className="h-4 w-4" aria-hidden="true" />
            <span>{canAccessOwnerPortal ? 'Host' : 'List Stay'}</span>
          </NavLink>
        ) : null}

        <NavLink
          to={session ? '/profile' : '/auth/sign-in'}
          className={({ isActive }) =>
            `flex min-h-touch min-w-touch flex-col items-center justify-center gap-0.5 px-2 py-1 text-nano font-medium transition-colors ${
              isActive ? 'text-terracotta-dark' : 'text-earth/65 hover:text-earth'
            }`
          }
        >
          <UserCircle className="h-4 w-4" aria-hidden="true" />
          <span>{session ? 'Profile' : 'Log in'}</span>
        </NavLink>
      </nav>
    </div>
  );
};
